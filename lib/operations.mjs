import { z } from 'zod';

const column = z.string().trim().min(1).max(120);
const value = z.union([z.string().max(1000), z.number(), z.boolean(), z.null()]);
const uniqueColumns = z.array(column).max(100).refine(list => new Set(list).size === list.length, '列名不能重复');
const operand = z.union([z.strictObject({ column }), z.strictObject({ number: z.number() })]);
const programs = [
  z.strictObject({ op: z.literal('source'), datasetId: z.string().regex(/^[a-f0-9]{64}$/) }),
  z.strictObject({ op: z.literal('clean'), trim: z.boolean().default(true), dropEmpty: uniqueColumns.default([]), deduplicate: uniqueColumns.default([]), numbers: uniqueColumns.default([]), fill: z.array(z.strictObject({ column, value })).max(100).default([]) }),
  z.strictObject({ op: z.literal('filter'), conditions: z.array(z.strictObject({ column, compare: z.enum(['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'contains', 'missing']), value: value.optional() })).min(1).max(30), mode: z.enum(['all', 'any']).default('all') }),
  z.strictObject({ op: z.literal('select'), columns: uniqueColumns.refine(list => list.length > 0, '至少保留一列'), rename: z.array(z.strictObject({ column, as: column })).max(100).default([]) }),
  z.strictObject({ op: z.literal('derive'), as: column, expression: z.discriminatedUnion('type', [z.strictObject({ type: z.literal('month'), column }), z.strictObject({ type: z.literal('arithmetic'), left: operand, operator: z.enum(['+', '-', '*', '/']), right: operand })]) }),
  z.strictObject({ op: z.literal('aggregate'), groupBy: uniqueColumns.default([]), metrics: z.array(z.strictObject({ method: z.enum(['count', 'sum', 'average', 'min', 'max']), column: column.optional(), as: column })).min(1).max(30) }),
  z.strictObject({ op: z.literal('join'), left: column, right: column, how: z.enum(['inner', 'left']).default('left') }),
  z.strictObject({ op: z.literal('sort'), column, order: z.enum(['asc', 'desc']).default('asc'), limit: z.number().int().min(1).max(50000).optional() }),
  z.strictObject({ op: z.literal('chart'), kind: z.enum(['bar', 'line', 'scatter']), x: column, y: column }),
];

export const programSchema = z.discriminatedUnion('op', programs);
export const operationInfo = {
  source: { label: '数据源', input: 0, description: '读取已导入的数据表。' },
  clean: { label: '数据清洗', input: 1, description: '清理空格、填补缺失、转换数字或去重。' },
  filter: { label: '筛选行', input: 1, description: '按业务规则保留符合条件的记录。' },
  select: { label: '选择与重命名列', input: 1, description: '保留所需字段并调整列名。' },
  derive: { label: '计算新列', input: 1, description: '计算数值或从日期提取月份。' },
  aggregate: { label: '分组汇总', input: 1, description: '按字段分组，计算数量、合计或均值。' },
  join: { label: '关联数据', input: 2, description: '用共同字段连接两张数据表。' },
  sort: { label: '排序与截取', input: 1, description: '按指定字段排列并截取所需记录。' },
  chart: { label: '生成图表', input: 1, description: '将两个字段绘制成柱状图、折线图或散点图。' },
};

export const maxRows = 50000;
const missing = v => v === null || v === undefined || (typeof v === 'string' && v.trim() === '');
const numeric = v => !missing(v) && (typeof v === 'number' || typeof v === 'string') && Number.isFinite(Number(v)) ? Number(v) : null;
const key = (row, columns) => JSON.stringify(columns.map(name => row[name] ?? null));
const collator = new Intl.Collator('zh-Hans-CN', { numeric: true });
const compare = (a, b) => {
  const left = numeric(a);
  const right = numeric(b);
  if (left !== null && right !== null) return left - right;
  return collator.compare(String(a ?? ''), String(b ?? ''));
};

function table(columns, rows, chart = null) {
  if (rows.length > maxRows) throw new Error(`数据超过 ${maxRows} 行`);
  if (columns.length > 200) throw new Error('数据超过 200 列');
  return { columns, rows, chart };
}

function requireColumns(data, fields) {
  const invalid = [...new Set(fields)].filter(field => !data.columns.includes(field));
  if (invalid.length) throw new Error(`找不到列：${invalid.join('、')}`);
}

function keepDistinct(rows, columns) {
  const seen = new Set();
  return rows.filter(row => {
    const id = key(row, columns);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

function clean(input, p) {
  requireColumns(input, [...p.dropEmpty, ...p.deduplicate, ...p.numbers, ...p.fill.map(item => item.column)]);
  const rows = input.rows.map(row => {
    const cleaned = Object.fromEntries(Object.entries(row).map(([name, v]) => [name, p.trim && typeof v === 'string' ? v.trim() : v]));
    for (const fill of p.fill) if (missing(cleaned[fill.column])) cleaned[fill.column] = fill.value;
    for (const name of p.numbers) cleaned[name] = numeric(cleaned[name]);
    return cleaned;
  }).filter(row => p.dropEmpty.every(name => !missing(row[name])));
  return table(input.columns, p.deduplicate.length ? keepDistinct(rows, p.deduplicate) : rows);
}

function match(a, condition) {
  const b = condition.value;
  if (condition.compare === 'missing') return missing(a);
  const ordering = compare(a, b);
  const equal = a === b || (numeric(a) !== null && numeric(b) !== null && ordering === 0);
  switch (condition.compare) {
    case 'eq': return equal;
    case 'ne': return !equal;
    case 'gt': return !missing(a) && !missing(b) && ordering > 0;
    case 'gte': return !missing(a) && !missing(b) && ordering >= 0;
    case 'lt': return !missing(a) && !missing(b) && ordering < 0;
    case 'lte': return !missing(a) && !missing(b) && ordering <= 0;
    case 'contains': return !missing(a) && !missing(b) && String(a).includes(String(b));
  }
}

function select(input, p) {
  requireColumns(input, p.columns);
  requireColumns({ columns: p.columns }, p.rename.map(item => item.column));
  if (new Set(p.rename.map(item => item.column)).size !== p.rename.length) throw new Error('同一列只能重命名一次');
  const rename = new Map(p.rename.map(item => [item.column, item.as]));
  const columns = p.columns.map(name => rename.get(name) ?? name);
  if (new Set(columns).size !== columns.length) throw new Error('输出列名重复');
  return table(columns, input.rows.map(row => Object.fromEntries(p.columns.map((name, index) => [columns[index], row[name]]))));
}

function derive(input, p) {
  if (input.columns.includes(p.as)) throw new Error(`新列已存在：${p.as}`);
  const e = p.expression;
  let calculate;
  if (e.type === 'month') {
    requireColumns(input, [e.column]);
    calculate = row => String(row[e.column] ?? '').match(/^(\d{4})[-/](0?[1-9]|1[0-2])(?:[-/]|$)/)?.slice(1).map((part, index) => index === 1 ? part.padStart(2, '0') : part).join('-') ?? null;
  } else {
    requireColumns(input, [e.left.column, e.right.column].filter(name => name !== undefined));
    const get = (row, item) => item.number ?? numeric(row[item.column]);
    const operators = { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b };
    calculate = row => {
      const a = get(row, e.left);
      const b = get(row, e.right);
      if (a === null || b === null) return null;
      const result = operators[e.operator](a, b);
      return Number.isFinite(result) ? result : null;
    };
  }
  return table([...input.columns, p.as], input.rows.map(row => ({ ...row, [p.as]: calculate(row) })));
}

function aggregate(input, p) {
  const columns = [...p.groupBy, ...p.metrics.map(metric => metric.as)];
  if (new Set(columns).size !== columns.length) throw new Error('汇总输出列名重复');
  requireColumns(input, [...p.groupBy, ...p.metrics.flatMap(metric => metric.column ? [metric.column] : [])]);
  if (p.metrics.some(metric => metric.method !== 'count' && !metric.column)) throw new Error('数值汇总需要指定列');
  const groups = new Map();
  if (p.groupBy.length === 0) groups.set('[]', []);
  for (const row of input.rows) {
    const id = key(row, p.groupBy);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(row);
  }
  const rows = [...groups.values()].map(group => {
    const entries = p.groupBy.map(name => [name, group[0][name]]);
    for (const metric of p.metrics) {
      if (metric.method === 'count') {
        entries.push([metric.as, metric.column ? group.filter(row => !missing(row[metric.column])).length : group.length]);
        continue;
      }
      const numbers = group.map(row => numeric(row[metric.column])).filter(v => v !== null);
      const sum = numbers.reduce((total, n) => total + n, 0);
      const values = { sum, average: sum / numbers.length, min: Math.min(...numbers), max: Math.max(...numbers) };
      const result = numbers.length ? values[metric.method] : null;
      entries.push([metric.as, Number.isFinite(result) ? result : null]);
    }
    return Object.fromEntries(entries);
  });
  return table(columns, rows);
}

function join(left, right, p) {
  requireColumns(left, [p.left]);
  requireColumns(right, [p.right]);
  const columns = [...left.columns];
  const extra = right.columns.filter(name => name !== p.right).map(name => {
    let alias = name;
    while (columns.includes(alias)) alias += '_右';
    columns.push(alias);
    return [name, alias];
  });
  const index = new Map();
  for (const row of right.rows) {
    if (missing(row[p.right])) continue;
    const id = String(row[p.right]);
    if (!index.has(id)) index.set(id, []);
    index.get(id).push(row);
  }
  const rows = [];
  for (const row of left.rows) {
    const matches = missing(row[p.left]) ? [] : index.get(String(row[p.left])) ?? [];
    if (!matches.length && p.how === 'left') matches.push(null);
    for (const match of matches) {
      if (rows.length === maxRows) throw new Error(`关联结果超过 ${maxRows} 行`);
      rows.push({ ...row, ...Object.fromEntries(extra.map(([name, alias]) => [alias, match?.[name] ?? null])) });
    }
  }
  return table(columns, rows);
}

export async function execute(program, inputs, loadDataset) {
  const p = programSchema.parse(program);
  if (inputs.length !== operationInfo[p.op].input) throw new Error(`需要 ${operationInfo[p.op].input} 个上游输入`);
  const input = inputs[0];
  switch (p.op) {
    case 'source': return loadDataset(p.datasetId);
    case 'clean': return clean(input, p);
    case 'filter': {
      requireColumns(input, p.conditions.map(item => item.column));
      if (p.conditions.some(item => item.compare !== 'missing' && item.value === undefined)) throw new Error('筛选条件缺少比较值');
      const method = p.mode === 'all' ? 'every' : 'some';
      return table(input.columns, input.rows.filter(row => p.conditions[method](item => match(row[item.column], item))));
    }
    case 'select': return select(input, p);
    case 'derive': return derive(input, p);
    case 'aggregate': return aggregate(input, p);
    case 'join': return join(input, inputs[1], p);
    case 'sort': {
      requireColumns(input, [p.column]);
      const sorted = [...input.rows].sort((a, b) => {
        if (missing(a[p.column])) return missing(b[p.column]) ? 0 : 1;
        if (missing(b[p.column])) return -1;
        return (p.order === 'asc' ? 1 : -1) * compare(a[p.column], b[p.column]);
      });
      return table(input.columns, sorted.slice(0, p.limit ?? sorted.length));
    }
    case 'chart': requireColumns(input, [p.x, p.y]); return table(input.columns, input.rows, p);
  }
}
