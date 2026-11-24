export const templates = {
  clean: { op: 'clean', trim: true, dropEmpty: [], deduplicate: [], numbers: [], fill: [] },
  filter: { op: 'filter', conditions: [{ column: '列名', compare: 'eq', value: '值' }], mode: 'all' },
  select: { op: 'select', columns: ['列名'], rename: [] },
  derive: { op: 'derive', as: '月份', expression: { type: 'month', column: '日期' } },
  aggregate: { op: 'aggregate', groupBy: [], metrics: [{ method: 'count', as: '记录数' }] },
  join: { op: 'join', left: '关联键', right: '关联键', how: 'left' },
  sort: { op: 'sort', column: '列名', order: 'asc' },
  chart: { op: 'chart', kind: 'bar', x: '分类列', y: '数值列' },
};
