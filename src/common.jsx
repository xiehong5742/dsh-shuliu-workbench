import { Activity, BarChart3, Calculator, Database, Filter, GitMerge, Layers3, ListOrdered, Sparkles, TableProperties, X } from 'lucide-react';
import { useEffect, useRef } from 'react';

export const kinds = {
  source: { label: '数据源', icon: Database, tone: 'blue' },
  clean: { label: '清洗数据', icon: Sparkles, tone: 'violet' },
  filter: { label: '筛选记录', icon: Filter, tone: 'teal' },
  select: { label: '选择列', icon: TableProperties, tone: 'teal' },
  derive: { label: '计算新列', icon: Calculator, tone: 'violet' },
  aggregate: { label: '分组汇总', icon: Layers3, tone: 'amber' },
  join: { label: '关联数据', icon: GitMerge, tone: 'amber' },
  sort: { label: '排序与截取', icon: ListOrdered, tone: 'teal' },
  chart: { label: '生成图表', icon: BarChart3, tone: 'rose' },
};

export const descriptions = {
  clean: '清理文本、缺失值和重复行', filter: '按条件保留符合规则的记录', select: '保留所需字段，支持重命名',
  derive: '按日期或算术公式添加字段', aggregate: '计算数量、总额或均值', join: '通过共同字段连接两份数据',
  sort: '调整行顺序并截取所需数量', chart: '绘制柱状图、折线图、散点图',
};

export const number = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 3 });
const date = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });
export const formatTime = value => date.format(new Date(value));
export const resultState = status => ({ ok: '已完成', error: '失败', skipped: '已跳过' })[status] ?? '待运行';

export function IconBox({ kind, size = 17 }) {
  const item = kinds[kind];
  const Icon = item?.icon ?? Activity;
  return <span className={`icon-box ${item?.tone ?? ''}`}><Icon size={size} strokeWidth={1.8} /></span>;
}

export function Modal({ title, children, onClose, wide }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} className={wide ? 'modal wide' : 'modal'} onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === ref.current) onClose(); }} aria-label={title}>
    <div className="modal-inner"><div className="modal-head"><h2>{title}</h2><button className="icon-button" type="button" aria-label="关闭" onClick={onClose}><X size={18} /></button></div>{children}</div>
  </dialog>;
}

export const apiHref = path => `./api${path}`;

export async function api(path, body) {
  const response = await fetch(apiHref(path), body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const value = await response.json();
  if (!response.ok) {
    const error = new Error(value.error ?? `HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return value;
}
