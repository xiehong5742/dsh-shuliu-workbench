import { randomUUID, createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { digest, sampleDataset } from './datasets.mjs';
import { execute, operationInfo, programSchema } from './operations.mjs';

const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const engine = await readFile(new URL('./operations.mjs', import.meta.url));
const datasets = await readFile(new URL('./datasets.mjs', import.meta.url));
const storeCode = await readFile(new URL(import.meta.url));
export const release = { version: manifest.version, engineHash: createHash('sha256').update(engine).update(datasets).update(storeCode).digest('hex'), format: 1 };
export const newId = () => randomUUID();
export const now = () => new Date().toISOString();
const idPattern = /^[a-f0-9-]{36}$/;
const hashPattern = /^[a-f0-9]{64}$/;
const maxNodes = 60;
const words = (max, min = 0) => z.string().trim().min(min).max(max);
const kindSchema = z.enum(Object.keys(operationInfo));
const idSchema = z.string().regex(idPattern);
const positionSchema = z.object({ x: z.number(), y: z.number() });
const definition = z.strictObject({ title: words(70, 1), requirement: words(2500, 1), description: words(2500), kind: kindSchema, program: programSchema.nullable(), origin: words(120, 1) }).superRefine((data, ctx) => {
  if (data.program && data.program.op !== data.kind) ctx.addIssue({ code: 'custom', path: ['program'], message: '实现代码的 op 必须与节点类型一致' });
  if (data.kind === 'source' && !data.program) ctx.addIssue({ code: 'custom', path: ['program'], message: '数据源需要关联一份数据' });
});

const edgeSchema = z.object({ source: idSchema, target: idSchema, port: z.number().int().min(0).max(1) });
const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('add'), position: positionSchema, definition, connectFrom: idSchema.optional() }),
  z.object({ type: z.literal('edit'), id: idSchema, definition }),
  z.object({ type: z.literal('move'), id: idSchema, position: positionSchema }),
  z.object({ type: z.literal('connect'), edge: edgeSchema }),
  z.object({ type: z.literal('disconnect'), edge: edgeSchema }),
  z.object({ type: z.literal('remove'), id: idSchema }),
  z.object({ type: z.literal('restore'), version: z.number().int().positive() }),
  z.object({ type: z.literal('restoreStep'), id: idSchema, version: z.number().int().positive() }),
  z.object({ type: z.literal('new'), title: words(70, 1), goal: words(4000) }),
  z.object({ type: z.literal('details'), title: words(70, 1), goal: words(4000) }),
  z.object({ type: z.literal('applyPlan'), title: words(70, 1), goal: words(4000, 1), origin: words(120, 1), steps: z.array(z.object({ id: words(60, 1), sourceId: idSchema.nullable(), inputs: z.array(words(60, 1)).max(2), kind: kindSchema, title: words(70, 1), requirement: words(2500, 1), description: words(2500), program: programSchema.nullable() })).min(1).max(maxNodes) }),
]);

export class Conflict extends Error {}
export class Missing extends Error {}

async function read(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}

async function atomicWrite(path, value) {
  const temporary = `${path}.${newId()}.tmp`;
  await writeFile(temporary, JSON.stringify(value), { mode: 0o600 });
  await rename(temporary, path);
}

const sameEdge = (a, b) => a.source === b.source && a.target === b.target && a.port === b.port;
const activeVersion = (state, node) => state.steps[node.id]?.versions[node.version - 1];
const latest = state => state.revisions.at(-1);
const executionKey = graph => digest({
  nodes: graph.nodes.map(({ id, version }) => `${id}:${version}`).sort(),
  edges: graph.edges.map(({ source, target, port }) => `${source}:${target}:${port}`).sort(),
});

function createStep(state, id, def, position) {
  state.steps[id] = { originalRequirement: def.requirement, versions: [{ ...def, version: 1, at: now(), release }] };
  return { id, version: 1, position };
}

function reviseStep(state, node, def, restoredFrom) {
  const versions = state.steps[node.id].versions;
  const fields = ['title', 'requirement', 'description', 'kind', 'program', 'origin'];
  const previous = activeVersion(state, node);
  if (restoredFrom === undefined && fields.every(name => JSON.stringify(previous[name]) === JSON.stringify(def[name]))) return;
  const version = { ...Object.fromEntries(fields.map(name => [name, def[name]])), version: versions.length + 1, at: now(), release };
  if (restoredFrom !== undefined) version.restoredFrom = restoredFrom;
  versions.push(version);
  node.version = version.version;
}

function orderGraph(nodes, edges) {
  const done = new Set();
  const pending = new Set();
  const order = [];
  const visit = id => {
    if (done.has(id)) return;
    if (pending.has(id)) throw new Error('连接会形成循环，请调整数据流向');
    pending.add(id);
    for (const edge of edges) if (edge.target === id) visit(edge.source);
    pending.delete(id);
    done.add(id);
    order.push(id);
  };
  nodes.forEach(node => visit(node.id));
  return order;
}

function validateGraph(state, graph) {
  const nodes = new Map(graph.nodes.map(node => [node.id, activeVersion(state, node)]));
  if (nodes.size > maxNodes) throw new Error(`画布最多包含 ${maxNodes} 个节点`);
  const occupied = new Set();
  for (const { source, target, port } of graph.edges) {
    if (!nodes.has(source) || !nodes.has(target)) throw new Error('连线中的节点不存在');
    if (operationInfo[nodes.get(target).kind].input <= port) throw new Error('目标节点没有该输入端口');
    if (occupied.has(`${target}:${port}`)) throw new Error('该输入端口已有连线');
    occupied.add(`${target}:${port}`);
  }
  orderGraph(graph.nodes, graph.edges);
}

function addRevision(state, graph, reason, restoredFrom) {
  validateGraph(state, graph);
  const base = latest(state);
  const revision = { ...graph, version: (base?.version ?? 0) + 1, at: now(), reason, release };
  if (restoredFrom !== undefined) revision.restoredFrom = restoredFrom;
  state.revisions.push(revision);
  return revision;
}

function sample(state, datasetId) {
  const definitions = [
    { title: '销售订单', kind: 'source', requirement: '读取季度销售订单明细。', description: '导入季度订单，包含订单日期、区域、销售额和订单状态。', program: { op: 'source', datasetId } },
    { title: '清洗销售明细', kind: 'clean', requirement: '清理销售额缺失和重复的订单。', description: '统一文本格式，移除销售额缺失的记录，按订单编号保留第一条记录。', program: { op: 'clean', trim: true, dropEmpty: ['销售额'], deduplicate: ['订单编号'], numbers: ['销售额'], fill: [] } },
    { title: '保留已完成订单', kind: 'filter', requirement: '只统计已完成的订单。', description: '从清洗后的销售明细中选出已完成的订单。', program: { op: 'filter', conditions: [{ column: '订单状态', compare: 'eq', value: '已完成' }], mode: 'all' } },
    { title: '按区域汇总', kind: 'aggregate', requirement: '按区域计算销售总额和订单数。', description: '按订单区域分组，计算各区域销售总额和已完成订单数。', program: { op: 'aggregate', groupBy: ['区域'], metrics: [{ method: 'sum', column: '销售额', as: '销售总额' }, { method: 'count', as: '订单数' }] } },
    { title: '销售额对比图', kind: 'chart', requirement: '用柱状图对比各区域销售额。', description: '以区域作为横轴、销售总额作为纵轴，查看区域间的销售差异。', program: { op: 'chart', kind: 'bar', x: '区域', y: '销售总额' } },
  ];
  const positions = [{ x: 22, y: 38 }, { x: 253, y: 38 }, { x: 484, y: 38 }, { x: 253, y: 170 }, { x: 484, y: 170 }];
  const nodes = definitions.map((def, index) => createStep(state, newId(), { ...def, origin: '内置示例' }, positions[index]));
  return { title: '区域销售分析', goal: '清洗季度销售订单，保留已完成的记录，按区域汇总销售额并制作柱状图。', nodes, edges: nodes.slice(1).map((node, index) => ({ source: nodes[index].id, target: node.id, port: 0 })) };
}

export class Store {
  #tail = Promise.resolve();
  #state;

  constructor(directory) { this.directory = directory; }

  async initialize() {
    await mkdir(join(this.directory, 'data'), { recursive: true });
    await mkdir(join(this.directory, 'results'), { recursive: true });
    try { this.#state = await read(join(this.directory, 'project.json')); }
    catch (err) {
      if (err.code !== 'ENOENT') throw err;
      const state = { format: release.format, id: newId(), steps: {}, datasets: {}, revisions: [], runs: [] };
      const dataset = await this.#storeData(state, sampleDataset());
      const revision = addRevision(state, sample(state, dataset.id), '创建区域销售分析示例');
      await this.#performRun(state, revision, null);
      await this.#commit(state);
    }
    if (this.#state.format !== release.format) throw new Error('本地项目格式与当前应用版本不兼容');
    return this;
  }

  async #commit(state) {
    await atomicWrite(join(this.directory, 'project.json'), state);
    this.#state = state;
  }

  #transaction(requested, change) {
    const task = this.#tail.then(async () => {
      const state = structuredClone(this.#state);
      const head = latest(state);
      if (requested != null && requested !== head.version) throw new Conflict('画布已在其他页面修改，请刷新后重试');
      const result = await change(state, head);
      await this.#commit(state);
      return result;
    });
    this.#tail = task.catch(() => {});
    return task;
  }

  async #storeData(state, input) {
    const contentHash = digest(input.data);
    const id = digest({ contentHash, label: input.label, kind: input.kind, origin: input.origin ?? null });
    if (!state.datasets[id]) {
      await atomicWrite(join(this.directory, 'data', `${id}.json`), input.data);
      state.datasets[id] = { id, contentHash, label: input.label, kind: input.kind, origin: input.origin ?? null, columns: input.data.columns, rows: input.data.rows.length, at: now() };
    }
    return state.datasets[id];
  }

  loadDataset = async id => {
    if (!hashPattern.test(id) || !this.#state.datasets[id]) throw new Missing('数据源不存在');
    const data = await read(join(this.directory, 'data', `${id}.json`));
    if (digest(data) !== this.#state.datasets[id].contentHash) throw new Error('数据源快照校验失败');
    return data;
  };

  addDataset = (input, requested, position, replace) => this.#transaction(requested, async (state, head) => {
    const item = await this.#storeData(state, input);
    const origin = typeof item.origin === 'string' && item.origin.length <= 120 ? item.origin : item.origin ? 'HTTPS 导入' : '文件导入';
    const def = { title: item.label.slice(0, 70), requirement: `读取 ${item.label.slice(0, 600)}。`, description: `读取 ${item.kind} 数据，包含 ${item.rows} 条记录和 ${item.columns.length} 个字段。`, kind: 'source', program: { op: 'source', datasetId: item.id }, origin };
    const graph = this.#graph(head);
    const id = replace || newId();
    if (replace) {
      const node = graph.nodes.find(n => n.id === replace);
      if (!node || activeVersion(state, node).kind !== 'source') throw new Missing('找不到要替换的数据源节点');
      if (activeVersion(state, node).program.datasetId === item.id) return id;
      reviseStep(state, node, def);
    } else graph.nodes.push(createStep(state, id, def, positionSchema.parse(position)));
    addRevision(state, graph, replace ? '替换数据源' : '添加数据源');
    return id;
  });

  #graph(revision) {
    const { title, goal, nodes, edges } = revision;
    return structuredClone({ title, goal, nodes, edges });
  }

  view(version) {
    const state = this.#state;
    const head = latest(state);
    const picked = version ? state.revisions[version - 1] : head;
    if (!picked) throw new Missing('找不到工作流版本');
    const { nodes, ...graph } = picked;
    const key = executionKey(picked);
    const equivalent = new Set(state.revisions.filter(item => item.version <= picked.version && executionKey(item) === key).map(item => item.version));
    return {
      projectId: state.id, release, head: head.version,
      graph: { ...graph, nodes: nodes.map(node => ({ ...node, ...activeVersion(state, node), originalRequirement: state.steps[node.id].originalRequirement, history: state.steps[node.id].versions.filter(item => picked === head || item.version <= node.version) })) },
      history: state.revisions.map(({ version, at, reason, restoredFrom, release, title }) => ({ version, at, reason, restoredFrom, release, title })).reverse(),
      datasets: Object.values(state.datasets),
      runs: state.runs.filter(run => equivalent.has(run.workflowVersion)).map(run => ({ ...run, results: Object.fromEntries(Object.entries(run.results).map(([id, { file, ...rest }]) => [id, rest])) })).reverse(),
    };
  }

  act = (body, requested) => this.#transaction(requested, (state, head) => {
    const action = actionSchema.parse(body);
    let graph = this.#graph(head);
    const node = graph.nodes.find(n => n.id === action.id);
    if (['edit', 'move', 'remove', 'restoreStep'].includes(action.type) && !node) throw new Missing('找不到节点');
    if (action.definition?.kind === 'source' && !state.datasets[action.definition.program.datasetId]) throw new Error('所选数据不存在');
    let reason;
    let selection;
    switch (action.type) {
      case 'add': {
        selection = newId();
        const created = createStep(state, selection, action.definition, action.position);
        graph.nodes.push(created);
        if (action.connectFrom) graph.edges.push({ source: action.connectFrom, target: created.id, port: 0 });
        reason = `添加「${action.definition.title}」`;
        break;
      }
      case 'edit': {
        const old = activeVersion(state, node);
        if ((old.kind === 'source') !== (action.definition.kind === 'source')) throw new Error('数据源和业务步骤不能互换');
        reviseStep(state, node, action.definition);
        if (node.version === old.version) return node.id;
        reason = `修改「${action.definition.title}」`;
        selection = node.id;
        break;
      }
      case 'move':
        if (node.position.x === action.position.x && node.position.y === action.position.y) return null;
        node.position = action.position; reason = `移动「${activeVersion(state, node).title}」`; break;
      case 'connect': graph.edges.push(action.edge); reason = '新增节点连线'; break;
      case 'disconnect':
        if (!graph.edges.some(edge => sameEdge(edge, action.edge))) return null;
        graph.edges = graph.edges.filter(edge => !sameEdge(edge, action.edge)); reason = '移除节点连线'; break;
      case 'remove':
        graph.nodes = graph.nodes.filter(n => n.id !== node.id);
        graph.edges = graph.edges.filter(edge => edge.source !== node.id && edge.target !== node.id);
        reason = `删除「${activeVersion(state, node).title}」`;
        break;
      case 'restore': {
        const target = state.revisions[action.version - 1];
        if (!target) throw new Missing('找不到工作流版本');
        graph = this.#graph(target);
        reason = `从工作流 v${action.version} 恢复`;
        break;
      }
      case 'restoreStep': {
        const target = state.steps[node.id].versions[action.version - 1];
        if (!target) throw new Missing('找不到步骤版本');
        reviseStep(state, node, target, target.version);
        reason = `从步骤 v${target.version} 恢复「${target.title}」`;
        selection = node.id;
        break;
      }
      case 'new': graph = { title: action.title, goal: action.goal, nodes: [], edges: [] }; reason = '新建空白工作流'; break;
      case 'details':
        if (graph.title === action.title && graph.goal === action.goal) return null;
        graph.title = action.title; graph.goal = action.goal; reason = '修改工作流目标'; break;
      case 'applyPlan': {
        graph = { title: action.title, goal: action.goal, nodes: [], edges: [] };
        const aliases = new Map();
        for (const [index, step] of action.steps.entries()) {
          if (aliases.has(step.id) || step.inputs.length !== operationInfo[step.kind].input) throw new Error('草稿节点编号或输入数量有误');
          let graphNode;
          const position = { x: 25 + (index % 4) * 235, y: 35 + Math.floor(index / 4) * 145 };
          if (step.kind === 'source') {
            const previous = head.nodes.find(n => n.id === step.sourceId && activeVersion(state, n).kind === 'source');
            if (!previous) throw new Error('草稿引用了当前画布之外的数据源');
            if (graph.nodes.some(n => n.id === previous.id)) throw new Error('同一数据源节点只能引用一次');
            graphNode = { ...previous, position };
          } else {
            const { id, sourceId, inputs, ...def } = step;
            graphNode = createStep(state, newId(), definition.parse({ ...def, origin: action.origin }), position);
          }
          aliases.set(step.id, graphNode.id);
          graph.nodes.push(graphNode);
        }
        for (const step of action.steps) step.inputs.forEach((from, port) => graph.edges.push({ source: aliases.get(from), target: aliases.get(step.id), port }));
        reason = '应用目标编排草稿';
        break;
      }
    }
    addRevision(state, graph, reason, action.type === 'restore' ? action.version : undefined);
    return selection ?? null;
  });

  async #performRun(state, revision, target) {
    const output = {};
    const computed = new Map();
    const nodes = new Map(revision.nodes.map(node => [node.id, node]));
    const id = newId();
    const at = now();
    const upstream = node => revision.edges.filter(edge => edge.target === node).sort((a, b) => a.port - b.port);
    const items = new Set();
    const include = id => {
      if (items.has(id)) return;
      items.add(id);
      upstream(id).forEach(edge => include(edge.source));
    };
    if (target && !nodes.has(target)) throw new Missing('找不到要执行的节点');
    if (target) include(target);
    if (!nodes.size) throw new Error('请先添加数据源和业务步骤');
    const remaining = new Map();
    for (const edge of revision.edges) {
      if (!target || items.has(edge.target)) remaining.set(edge.source, (remaining.get(edge.source) ?? 0) + 1);
    }
    for (const nodeId of orderGraph(revision.nodes, revision.edges)) {
      if (target && !items.has(nodeId)) continue;
      const node = nodes.get(nodeId);
      const step = activeVersion(state, node);
      const edges = upstream(nodeId);
      const inputRefs = edges.map(edge => ({ nodeId: edge.source, port: edge.port, stepVersion: nodes.get(edge.source).version, hash: output[edge.source]?.hash ?? null }));
      const start = performance.now();
      const meta = { stepVersion: node.version, programHash: digest(step.program), inputRefs };
      try {
        if (edges.length !== operationInfo[step.kind].input) throw new Error(`请连接 ${operationInfo[step.kind].input} 个上游输入`);
        if (!step.program) throw new Error('步骤还没有实现代码');
        if (edges.some(edge => output[edge.source]?.status !== 'ok')) {
          output[nodeId] = { ...meta, status: 'skipped', message: '上游步骤未成功' };
          continue;
        }
        const data = await execute(step.program, edges.map(edge => computed.get(edge.source)), async datasetId => {
          const loaded = await read(join(this.directory, 'data', `${datasetId}.json`));
          const hash = digest(loaded);
          if (hash !== state.datasets[datasetId]?.contentHash) throw new Error('数据源快照校验失败');
          meta.dataset = { id: datasetId, hash };
          return loaded;
        });
        const hash = digest(data);
        const file = `${hash}.json`;
        await atomicWrite(join(this.directory, 'results', file), data);
        if (remaining.get(nodeId)) computed.set(nodeId, data);
        output[nodeId] = { ...meta, status: 'ok', ms: Math.round(performance.now() - start), columns: data.columns, rowCount: data.rows.length, chart: data.chart, hash, file };
      } catch (error) {
        output[nodeId] = { ...meta, status: 'error', message: error.message };
      } finally {
        for (const edge of edges) {
          const pending = remaining.get(edge.source) - 1;
          if (pending === 0) computed.delete(edge.source);
          remaining.set(edge.source, pending);
        }
      }
    }
    const summary = { id, at, workflowVersion: revision.version, release, target, results: output };
    state.runs.push(summary);
    return summary;
  }

  run = (requested, target) => this.#transaction(requested, async (state, head) => (await this.#performRun(state, head, target)).id);

  async result(runId, nodeId) {
    const run = this.#state.runs.find(item => item.id === runId);
    const meta = run?.results[nodeId];
    if (!meta || meta.status !== 'ok') throw new Missing('找不到该次运行的节点结果');
    const data = await read(join(this.directory, 'results', meta.file));
    if (digest(data) !== meta.hash) throw new Error('节点结果校验失败');
    const { file, ...metadata } = meta;
    return { ...data, meta: { ...metadata, runId, workflowVersion: run.workflowVersion, release: run.release, at: run.at } };
  }
}
