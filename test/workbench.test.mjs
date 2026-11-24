import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { parseDataset, digest, toCsv } from '../lib/datasets.mjs';
import { execute } from '../lib/operations.mjs';
import { Conflict, Store } from '../lib/store.mjs';
import { startWorkbench } from '../lib/server.mjs';
import { apply as mountPlugin } from '../plugin.mjs';

async function folder(t) {
  const directory = await mkdtemp(join(tmpdir(), 'shuliu-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

const def = (title, kind, program = null) => ({ title, kind, program, requirement: `处理${title}`, description: `对${title}应用业务规则`, origin: '测试' });

test('CSV、TSV、JSON 保留字段和值，CSV 导出处理引号和公式文本', async () => {
  const csv = await parseDataset('订单.csv', Buffer.from('\ufeff地区,价格,备注\r\n华东,100,"含逗号,及\n换行"\r\n华南,0,"带""引号"\r\n'));
  assert.deepEqual(csv.data.rows, [{ 地区: '华东', 价格: '100', 备注: '含逗号,及\n换行' }, { 地区: '华南', 价格: '0', 备注: '带"引号' }]);
  const tsv = await parseDataset('订单.tsv', Buffer.from('地区\t价格\n华北\t0'));
  assert.equal(tsv.data.rows[0].价格, '0');
  const json = await parseDataset('订单.json', Buffer.from('{"data":[{"a":1},{"b":null,"__proto__":"文本"}]}'));
  assert.deepEqual(json.data.columns, ['a', 'b', '__proto__']);
  assert.equal(json.data.rows[1].__proto__, '文本');
  assert.match(toCsv({ columns: ['值'], rows: [{ 值: '=1+1' }] }), /'=1\+1/);
  await assert.rejects(parseDataset('bad.csv', Buffer.from('a,a\n1,2')), /重复列名/);
  await assert.rejects(parseDataset('bad.csv', Buffer.from('a\n"x')), /未闭合/);
});

test('清洗、日期和计算列、筛选、分组与双输入连接按计划执行', async () => {
  const initial = (await parseDataset('a.csv', Buffer.from('编号,区域,金额,日期\n1,X ,10,2026-11-24\n1,X ,10,2026-11-24\n2,Y,,2026-11-25\n3,X,12,2026-12-01'))).data;
  const cleaned = await execute({ op: 'clean', deduplicate: ['编号'], numbers: ['金额'], dropEmpty: ['金额'] }, [initial]);
  assert.deepEqual(cleaned.rows.map(row => row.金额), [10, 12]);
  const dated = await execute({ op: 'derive', as: '月份', expression: { type: 'month', column: '日期' } }, [cleaned]);
  assert.deepEqual(dated.rows.map(row => row.月份), ['2026-11', '2026-12']);
  const calculated = await execute({ op: 'derive', as: '折后金额', expression: { type: 'arithmetic', left: { column: '金额' }, operator: '*', right: { number: 0.5 } } }, [dated]);
  const filtered = await execute({ op: 'filter', conditions: [{ column: '折后金额', compare: 'gt', value: 4 }] }, [calculated]);
  const aggregated = await execute({ op: 'aggregate', groupBy: ['区域'], metrics: [{ method: 'sum', column: '折后金额', as: '销售额' }] }, [filtered]);
  assert.deepEqual(aggregated.rows, [{ 区域: 'X', 销售额: 11 }]);
  const mapping = (await parseDataset('b.json', Buffer.from('[{"区域":"X","名称":"一区"}]'))).data;
  const joined = await execute({ op: 'join', left: '区域', right: '区域' }, [aggregated, mapping]);
  assert.deepEqual(joined.rows, [{ 区域: 'X', 销售额: 11, 名称: '一区' }]);
  const selected = await execute({ op: 'select', columns: ['名称', '销售额'], rename: [{ column: '名称', as: '区域名称' }] }, [joined]);
  const sorted = await execute({ op: 'sort', column: '销售额', order: 'desc', limit: 1 }, [selected]);
  assert.deepEqual(sorted.columns, ['区域名称', '销售额']);
  assert.deepEqual((await execute({ op: 'chart', kind: 'line', x: '区域名称', y: '销售额' }, [sorted])).chart, { op: 'chart', kind: 'line', x: '区域名称', y: '销售额' });
});

test('节点可先插入并移动，图形拒绝环路，历史恢复保持代码与原结果对应', async t => {
  const directory = await folder(t);
  const store = await new Store(directory).initialize();
  const seed = store.view();
  assert.equal(seed.graph.nodes.length, 5);
  const sample = seed.graph.nodes.find(node => node.kind === 'source');
  const initialResult = await store.result(seed.runs[0].id, sample.id);
  assert.equal(initialResult.meta.hash, digest({ columns: initialResult.columns, rows: initialResult.rows, chart: null }));
  assert.equal(initialResult.rows.length, 50);
  await store.act({ type: 'new', title: '测试工作流', goal: '' }, 1);
  const step = await store.act({ type: 'add', position: { x: -300, y: 50 }, definition: def('清洗节点', 'clean') }, 2);
  assert.equal(store.view().graph.nodes[0].program, null);
  const input = await store.addDataset(await parseDataset('测试.csv', Buffer.from('地区,金额\n华东,9\n华南,12')), 3, { x: -550, y: -120 });
  await store.act({ type: 'connect', edge: { source: input, target: step, port: 0 } }, 4);
  await assert.rejects(store.act({ type: 'connect', edge: { source: step, target: input, port: 0 } }, 5), /输入端口/);
  const failed = await store.run(5, step);
  assert.match(store.view().runs.find(run => run.id === failed).results[step].message, /没有实现代码/);
  await store.act({ type: 'edit', id: step, definition: { ...def('清洗节点', 'clean', { op: 'clean', numbers: ['金额'] }), requirement: '将金额转为数字' } }, 5);
  const run = await store.run(6, step);
  const result = await store.result(run, step);
  assert.equal(result.meta.stepVersion, 2);
  assert.equal(result.meta.workflowVersion, 6);
  assert.equal(result.meta.inputRefs[0].nodeId, input);
  assert.deepEqual(result.rows.map(row => row.金额), [9, 12]);
  await store.act({ type: 'move', id: input, position: { x: -1750, y: 2500 } }, 6);
  assert.equal(store.view().runs[0].workflowVersion, 6);
  assert.equal(store.view().graph.nodes.find(node => node.id === input).position.x, -1750);
  await assert.rejects(store.act({ type: 'move', id: input, position: { x: 0, y: 0 } }, 6), Conflict);
  await store.act({ type: 'restoreStep', id: step, version: 1 }, 7);
  const restored = store.view().graph.nodes.find(node => node.id === step);
  assert.equal(restored.version, 3);
  assert.equal(restored.restoredFrom, 1);
  assert.equal(restored.originalRequirement, '处理清洗节点');
  await store.act({ type: 'restore', version: 6 }, 8);
  assert.deepEqual(store.view().graph.nodes.find(node => node.id === step).history.map(version => version.version), [1, 2, 3]);
  const duplicate = await store.act({ type: 'add', position: { x: 110, y: 100 }, definition: def('下一步', 'clean') }, 9);
  await store.act({ type: 'connect', edge: { source: step, target: duplicate, port: 0 } }, 10);
  await store.act({ type: 'disconnect', edge: { source: input, target: step, port: 0 } }, 11);
  await assert.rejects(store.act({ type: 'connect', edge: { source: duplicate, target: step, port: 0 } }, 12), /循环/);
  const reopened = await new Store(directory).initialize();
  assert.deepEqual((await reopened.result(run, step)).rows, result.rows);
  const persisted = await readFile(join(directory, 'project.json'), 'utf8');
  assert.match(persisted, /"restoredFrom":6/);
});

test('实际 HTTP 接口生成和应用 AI 草稿、保存运行及导出 CSV', async t => {
  const directory = await folder(t);
  const generated = { title: '按区域汇总', steps: [
    { id: 's1', source: 'd1', inputs: [], title: '销售订单', requirement: '读取订单', description: '读取画布上的销售表。', program: null },
    { id: 's2', source: null, inputs: ['s1'], title: '统计区域订单', requirement: '统计每区订单数', description: '按区域分组，统计订单数。', program: { op: 'aggregate', groupBy: ['区域'], metrics: [{ method: 'count', as: '订单数' }] } },
  ] };
  const provider = { name: 'DeepSeek 测试替身', async complete(details) {
    assert.match(details.prompt, /分区订单数/);
    assert.match(details.prompt, /销售额/);
    assert.doesNotMatch(details.prompt, /SO-1001/);
    return JSON.stringify(generated);
  } };
  const app = await startWorkbench({ directory, port: 0, provider });
  t.after(() => app.close());
  const post = (path, json, headers = {}) => fetch(`${app.url}/api${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(json) });
  assert.equal((await post('/plan', { goal: '分区订单数' }, { origin: 'http://external.test' })).status, 403);
  const draftResponse = await post('/plan', { goal: '分区订单数' });
  assert.equal(draftResponse.status, 200);
  const draft = await draftResponse.json();
  assert.equal(draft.steps[1].description, '按区域分组，统计订单数。');
  assert.equal(app.store.view().head, 1);
  const applied = await post('/action', draft);
  assert.equal(applied.status, 200);
  const { project } = await applied.json();
  assert.equal(project.graph.nodes.length, 2);
  const node = project.graph.nodes[1];
  assert.equal(node.origin, 'DeepSeek 测试替身');
  const runtime = await post('/run', { base: project.head });
  assert.equal(runtime.status, 200);
  const { id } = await runtime.json();
  const csv = await fetch(`${app.url}/api/runs/${id}/nodes/${node.id}/csv`);
  assert.equal(csv.status, 200);
  assert.match(await csv.text(), /"区域","订单数"/);
});

test('Harness 工具注册，支持 text block 终止及凭证错误', async t => {
  const directory = await folder(t);
  let tool;
  let command;
  let route;
  let dispose;
  let authorized = true;
  const modelDraft = JSON.stringify({ title: '区域统计', steps: [
    { id: 's1', source: 'd1', inputs: [], title: '销售订单', requirement: '读取订单', description: '读取订单数据。', program: null },
    { id: 's2', source: null, inputs: ['s1'], title: '分区', requirement: '统计区域', description: '计算各区域订单总数。', program: { op: 'aggregate', groupBy: ['区域'], metrics: [{ method: 'count', as: '订单数' }] } },
  ] });
  mountPlugin({
    tools: { register(definition) { tool = definition; } },
    on(event, callback) { if (event === 'dispose') dispose = callback; },
    inject([service], callback) {
      if (service === 'commands') callback({ commands: { register(definition) { command = definition; } } });
      if (service === 'webServer') callback({ effect: fn => fn(), webServer: { register(definition) { route = definition; } } });
    },
    llm: { async *stream(options) {
      assert.equal(options.reasoningEffort, 'off');
      if (!authorized) {
        yield { type: 'finish', reason: { kind: 'error', failure: { code: 'MISSING_CREDENTIAL' } } };
        return;
      }
      yield { type: 'text-delta', index: 0, text: modelDraft.slice(0, 12) };
      yield { type: 'block-end', index: 0, block: { type: 'text', text: modelDraft } };
      yield { type: 'finish', reason: { kind: 'stop' } };
    } },
  }, { port: 0, directory });
  t.after(dispose);
  assert.equal(tool.name, 'shuliu_workbench');
  assert.equal(command.name, 'shuliu');
  assert.equal(route.path, '/api/shuliu-workbench');
  const opened = await command.handler();
  assert.equal(opened.kind, 'success');
  assert.match(opened.text, /http:\/\/127\.0\.0\.1:\d+/);
  const link = await tool.execute({ goal: '按区域统计订单数' });
  assert.match(link, /计算各区域订单总数/);
  assert.match(link, /#draft=[a-f0-9-]+/);
  authorized = false;
  await assert.rejects(tool.execute({ goal: '按区域统计订单数' }), /MISSING_CREDENTIAL/);
});
