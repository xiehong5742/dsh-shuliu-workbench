import { Activity, BarChart3, Database, Download, Table2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api, apiHref, formatTime, number } from './common.jsx';

function DataTable({ data }) {
  return <div className="table-scroll"><table><thead><tr><th scope="col">#</th>{data.columns.map(name => <th key={name} scope="col">{name}</th>)}</tr></thead><tbody>
    {data.rows.map((row, i) => <tr key={i}><td>{String(i + 1).padStart(2, '0')}</td>{data.columns.map(name => <td key={name} title={row[name] == null ? '' : String(row[name])}>{row[name] == null ? <span className="null-cell">空</span> : typeof row[name] === 'number' ? number.format(row[name]) : String(row[name])}</td>)}</tr>)}
    {!data.rows.length && <tr><td colSpan={data.columns.length + 1} className="empty-row">结果包含字段，但没有匹配记录。</td></tr>}
  </tbody></table></div>;
}

function DataChart({ rows, chart }) {
  const canvas = useRef(null);
  const points = rows.flatMap(row => {
    const raw = row[chart.y];
    const y = typeof raw === 'number' || (typeof raw === 'string' && raw.trim()) ? Number(raw) : NaN;
    return Number.isFinite(y) ? [{ x: row[chart.x] ?? '空', y }] : [];
  }).slice(0, 50);
  useEffect(() => {
    const el = canvas.current;
    if (!el || !points.length) return;
    const paint = () => {
      const { width, height } = el.getBoundingClientRect();
      if (!width || !height) return;
      const dpr = devicePixelRatio || 1;
      el.width = width * dpr; el.height = height * dpr;
      const ctx = el.getContext('2d');
      ctx.scale(dpr, dpr);
      const left = 64; const right = width - 20; const top = 15; const bottom = height - 29;
      const max = Math.max(0, ...points.map(item => item.y)) || 1;
      const min = Math.min(0, ...points.map(item => item.y));
      const span = max - min;
      const y = value => bottom - (bottom - top) * (value - min) / span;
      const step = (right - left) / points.length;
      const numericX = chart.kind === 'scatter' && points.every(item => item.x !== '空' && Number.isFinite(Number(item.x)));
      const xMin = numericX ? Math.min(...points.map(item => Number(item.x))) : 0;
      const xMax = numericX ? Math.max(...points.map(item => Number(item.x))) : 0;
      const x = (item, i) => numericX && xMax !== xMin ? left + 8 + (right - left - 16) * (Number(item.x) - xMin) / (xMax - xMin) : left + step * (i + 0.5);
      ctx.font = '11px "Microsoft YaHei", sans-serif';
      for (let i = 0; i <= 4; i++) {
        const current = min + span * i / 4;
        const pos = y(current);
        ctx.strokeStyle = '#2d3748'; ctx.beginPath(); ctx.moveTo(left, pos); ctx.lineTo(right, pos); ctx.stroke();
        ctx.fillStyle = '#95a4b9'; ctx.textAlign = 'right'; ctx.fillText(number.format(current), left - 9, pos + 4, 52);
      }
      const colors = ['#e9ad5e', '#6eacd1', '#9a92de', '#62b5a6', '#da8ca6'];
      if (chart.kind === 'line') {
        ctx.strokeStyle = colors[0]; ctx.lineWidth = 2; ctx.beginPath();
        points.forEach((item, i) => i ? ctx.lineTo(x(item, i), y(item.y)) : ctx.moveTo(x(item, i), y(item.y)));
        ctx.stroke();
      }
      points.forEach((item, i) => {
        const cx = x(item, i);
        ctx.fillStyle = colors[chart.kind === 'bar' ? i % colors.length : 0];
        if (chart.kind === 'bar') {
          const size = Math.max(2, Math.min(67, step * 0.58));
          ctx.fillRect(cx - size / 2, Math.min(y(item.y), y(0)), size, Math.abs(y(item.y) - y(0)));
        } else { ctx.beginPath(); ctx.arc(cx, y(item.y), 3.5, 0, Math.PI * 2); ctx.fill(); }
        if (!numericX && i % Math.max(1, Math.ceil(points.length / 9)) === 0) { ctx.fillStyle = '#a8b5c8'; ctx.textAlign = 'center'; ctx.fillText(String(item.x).slice(0, 15), cx, bottom + 19, Math.max(step * 0.9, 35)); }
      });
      if (numericX) [xMin, xMax].forEach((tick, i) => { ctx.fillStyle = '#a8b5c8'; ctx.textAlign = i ? 'right' : 'left'; ctx.fillText(number.format(tick), i ? right : left, bottom + 19); });
    };
    const observer = new ResizeObserver(paint);
    observer.observe(el);
    paint();
    return () => observer.disconnect();
  }, [points, chart]);
  if (!points.length) return <div className="result-empty">所选纵轴没有可绘制的数值。</div>;
  return <div className="chart-wrap"><canvas ref={canvas} role="img" aria-label={`${chart.x} 与 ${chart.y}，展示 ${points.length} 条记录`} /></div>;
}

export function ResultPane({ node, match, runs, runId, setRunId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('table');
  const record = match?.result;
  const path = record?.status === 'ok' ? `/runs/${match.run.id}/nodes/${node.id}` : null;
  const read = path ?? (node?.kind === 'source' && !record ? `/datasets/${node.program.datasetId}` : null);
  useEffect(() => {
    setData(null); setError('');
    let alive = true;
    if (read) api(read).then(result => { if (alive) setData(result); }, err => { if (alive) setError(err.message); });
    return () => { alive = false; };
  }, [read]);
  useEffect(() => { setTab(node?.kind === 'chart' ? 'chart' : 'table'); }, [node?.id, node?.kind]);
  const [chartX, setChartX] = useState('');
  const [chartY, setChartY] = useState('');
  const [chartKind, setChartKind] = useState('bar');
  useEffect(() => { setChartX(''); setChartY(''); setChartKind('bar'); }, [read]);
  const fallbackX = data?.columns[0] ?? '';
  const fallbackY = data?.columns.find(name => data.rows.some(row => typeof row[name] === 'number' || (typeof row[name] === 'string' && row[name].trim() !== '' && Number.isFinite(Number(row[name]))))) ?? data?.columns[1] ?? fallbackX;
  const chart = data?.chart ?? { x: chartX || fallbackX, y: chartY || fallbackY, kind: chartKind };

  return <section className="result panel" aria-label="节点输出">
    <header className="panel-heading result-heading"><div><Table2 size={17} /><h2>节点输出</h2>{node && <span className="result-name">{node.title}</span>}</div><div>
      {runs.length > 0 && <select aria-label="运行记录" className="run-picker" value={runId ?? ''} onChange={event => setRunId(event.target.value || null)}><option value="">各节点最新结果</option>{runs.map(run => <option key={run.id} value={run.id}>v{run.workflowVersion} · {formatTime(run.at)} · {run.id.slice(0, 6)}</option>)}</select>}
      {path && <a className="icon-button" title="导出完整 CSV" aria-label="导出完整 CSV" href={apiHref(`${path}/csv`)}><Download size={16} /></a>}
    </div></header>
    <div className="result-toolbar"><div className="result-tabs"><button className={tab === 'table' ? 'active' : ''} onClick={() => setTab('table')}><Table2 size={14} />数据预览</button><button className={tab === 'chart' ? 'active' : ''} onClick={() => setTab('chart')}><BarChart3 size={15} />可视化</button></div><span className="subtle">{data ? `${number.format(record?.rowCount ?? data.rowCount)} 行 · ${data.columns.length} 列` : node ? `步骤 v${node.version}` : ''}</span></div>
    {data ? tab === 'table' ? <DataTable data={data} /> : <>
      {!data.chart && <div className="chart-inputs"><label>横轴 <select value={chart.x} onChange={event => setChartX(event.target.value)}>{data.columns.map(name => <option key={name}>{name}</option>)}</select></label><label>纵轴 <select value={chart.y} onChange={event => setChartY(event.target.value)}>{data.columns.map(name => <option key={name}>{name}</option>)}</select></label><select aria-label="图表类型" value={chartKind} onChange={event => setChartKind(event.target.value)}><option value="bar">柱状图</option><option value="line">折线图</option><option value="scatter">散点图</option></select></div>}
      <DataChart rows={data.rows} chart={chart} />
    </> : <div className={`result-empty ${error || record?.status === 'error' ? 'error' : ''}`}><Database size={19} />{error || record?.message || (read ? '正在读取预览…' : node ? '运行此节点或整个工作流后查看结果。' : '在画布上选择一个节点查看输出。')}</div>}
    <footer className="result-footer"><span><Activity size={13} />{match ? `工作流 v${match.run.workflowVersion} / 步骤 v${record.stepVersion} · 运行 ${match.run.id.slice(0, 8)}` : data ? '数据源快照预览' : '节点输出按工作流版本保存'}</span><span>{data && tab === 'table' && (record?.rowCount ?? data.rowCount) > data.rows.length ? `展示前 ${data.rows.length} 行` : data && tab === 'chart' ? '最多绘制 50 条有效记录' : ''}</span></footer>
  </section>;
}
