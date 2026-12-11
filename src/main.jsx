import { Activity, ArrowUp, ArrowUpRight, Check, ChevronDown, CircleHelp, Command, GitBranch, History, Layers3, PanelTop, Pencil, Play, Plus, Search, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ReactFlowProvider } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { api, descriptions, IconBox, kinds, Modal } from './common.jsx';
import { FlowCanvas } from './FlowCanvas.jsx';
import { Inspector } from './Inspector.jsx';
import { GoalDialog, HelpDialog, HistoryDialog, ImportDialog, PlanDialog, StepDialog, UpgradeDialog } from './Dialogs.jsx';
import { ResultPane } from './ResultPane.jsx';
import './style.css';

const library = [
  { title: '处理与清洗', nodes: ['clean', 'filter', 'select', 'derive'] },
  { title: '分析与输出', nodes: ['aggregate', 'join', 'sort', 'chart'] },
];

function Library({ onAdd, disabled }) {
  const [query, setQuery] = useState('');
  const filter = query.trim().toLowerCase();
  const groups = library.map(group => ({ ...group, nodes: group.nodes.filter(id => `${id} ${kinds[id].label} ${descriptions[id]}`.toLowerCase().includes(filter)) })).filter(group => group.nodes.length);
  const showSource = !filter || 'source 数据源 文件 CSV TSV XLSX Excel JSON HTTPS 数据库 MySQL SQL Server Oracle API 接口'.toLowerCase().includes(filter);
  return <aside className="library panel" aria-label="节点库"><header className="panel-heading"><div><Layers3 size={17} /><h2>节点库</h2></div></header>
    <div className="library-body"><label className="search"><Search size={15} /><input type="search" aria-label="搜索节点" value={query} onChange={event => setQuery(event.target.value)} placeholder="搜索节点" /></label>
      {showSource && <div className="library-group"><h3><ChevronDown size={13} />数据输入</h3><button className="library-node" disabled={disabled} onClick={() => onAdd('source')} title="导入文件、公开数据、数据库或 API 接口"><IconBox kind="source" /><span>添加数据源<small>文件 / 数据库 / API</small></span><Plus size={14} /></button></div>}
      {groups.map(group => <div className="library-group" key={group.title}><h3><ChevronDown size={13} />{group.title}</h3>{group.nodes.map(kind => <button key={kind} className="library-node" disabled={disabled} onClick={() => onAdd(kind)} title={descriptions[kind]}><IconBox kind={kind} /><span>{kinds[kind].label}</span><Plus size={14} /></button>)}</div>)}
      {!showSource && !groups.length && <p className="note">没有匹配的节点。</p>}
    </div>
    <footer className="library-footer"><GitBranch size={15} /><span>先编排步骤，再运行工作流</span></footer>
  </aside>;
}

function App() {
  const [project, setProject] = useState(null);
  const [provider, setProvider] = useState(null);
  const [selected, setSelected] = useState(null);
  const [runId, setRunId] = useState(null);
  const [goal, setGoal] = useState('');
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState('');
  const [toast, setToast] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [updates, setUpdates] = useState({ current: null, upgrades: [] });
  const lock = useRef(false);
  const displayToast = (message, error = false) => setToast({ message, error });
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.error ? 7000 : 3600);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    let active = true;
    Promise.all([api('/project'), api('/health'), api('/updates').catch(() => ({ current: null, upgrades: [] }))]).then(([initial, health, available]) => {
      if (!active) return;
      setProject(initial); setGoal(initial.graph.goal); setProvider(health.provider); setUpdates(available);
      setSelected((initial.graph.nodes.find(node => node.kind === 'aggregate') ?? initial.graph.nodes[0])?.id ?? null);
      const draft = new URLSearchParams(location.hash.slice(1)).get('draft');
      if (draft) api(`/draft/${encodeURIComponent(draft)}`).then(plan => { if (active) setDialog({ type: 'plan', draft: plan }); }, error => { if (active) displayToast(error.message, true); });
    }, error => { if (active) setLoadError(error.message); });
    return () => { active = false; };
  }, []);

  const results = useMemo(() => {
    const output = {};
    for (const run of project?.runs ?? []) {
      if (runId && run.id !== runId) continue;
      for (const [id, result] of Object.entries(run.results)) if (!output[id]) output[id] = { run, result };
    }
    return output;
  }, [project?.runs, runId]);

  if (!project) return <main className="startup"><span className="brand-mark"><Layers3 size={24} /></span><h1>数流工坊</h1><p>{loadError || '正在打开本地工作流…'}</p>{loadError && <button className="button secondary" onClick={() => location.reload()}>重新加载</button>}</main>;

  const graph = project.graph;
  const node = graph.nodes.find(item => item.id === selected);
  const historical = graph.version !== project.head;
  const blocked = !!busy || historical;
  function update(next, selection, refreshGoal = false) {
    setProject(next);
    if (refreshGoal) setGoal(next.graph.goal);
    if (selection || !next.graph.nodes.some(item => item.id === selected)) setSelected(selection || next.graph.nodes[0]?.id || null);
    setRunId(null);
  }

  async function perform(label, task) {
    if (lock.current) throw new Error('操作正在进行，请稍候');
    lock.current = true; setBusy(label);
    try { return await task(); }
    catch (error) {
      if (error.status === 409) {
        const fresh = await api('/project').catch(() => null);
        if (fresh) update(fresh, null, true);
      }
      displayToast(error.message, true);
      throw error;
    } finally { lock.current = false; setBusy(''); }
  }

  const act = (action, success) => perform('edit', async () => {
    const response = await api('/action', { ...action, base: action.base ?? project.head });
    update(response.project, response.id, ['new', 'details', 'restore', 'applyPlan'].includes(action.type));
    if (success) displayToast(success);
    return response;
  });
  const quietly = promise => promise.catch(() => null);
  const close = () => {
    if (dialog?.type === 'plan' && location.hash.startsWith('#draft=')) history.replaceState(null, '', location.pathname);
    setDialog(null);
  };
  const open = kind => setDialog({ type: kind === 'source' ? 'import' : 'step', kind });
  const initialPosition = () => {
    const candidate = node ? { x: node.position.x, y: node.position.y + 132 } : { x: 28, y: 40 };
    while (graph.nodes.some(item => Math.abs(item.position.x - candidate.x) < 205 && Math.abs(item.position.y - candidate.y) < 110)) candidate.x += 230;
    return candidate;
  };
  const run = target => quietly(perform('run', async () => {
    const response = await api('/run', { base: project.head, target });
    update(response.project, target);
    setRunId(response.id);
    const statuses = Object.values(response.project.runs.find(item => item.id === response.id)?.results ?? {});
    const problematic = statuses.filter(item => item.status !== 'ok').length;
    displayToast(problematic ? `运行结束 · ${problematic} 个节点需要检查` : `运行完成 · ${statuses.length} 个节点`, !!problematic);
  }));

  return <main className="app-shell">
    <header className="app-header">
      <div className="app-identity"><span className="brand-mark"><Layers3 size={22} strokeWidth={2.4} /></span><div><h1>数流工坊</h1><span>数据工作流</span></div></div>
      <div className="header-project"><PanelTop size={17} /><strong title={graph.title}>{graph.title}</strong><button className="icon-button" disabled={blocked} title="编辑工作流目标" aria-label="编辑工作流目标" onClick={() => setDialog({ type: 'details' })}><Pencil size={14} /></button><button className="workflow-version" onClick={() => setDialog({ type: 'history' })} title="工作流版本"><GitBranch size={13} />v{graph.version}</button></div>
      <div className="header-actions"><button className="icon-button help-button" title="帮助" aria-label="帮助" onClick={() => setDialog({ type: 'help' })}><CircleHelp size={18} /></button>{updates.upgrades.length > 0 && <button className="button secondary header-upgrade" onClick={() => setDialog({ type: 'upgrade' })} title={`升级数流工坊 · ${updates.upgrades.length} 个新版本可用`} aria-label="升级数流工坊"><ArrowUp size={16} />升级<span className="upgrade-count">{updates.upgrades.length}</span></button>}<button className="button secondary header-new" disabled={blocked} onClick={() => setDialog({ type: 'new' })}><Plus size={16} />新建</button><button className="button primary" disabled={blocked || !graph.nodes.length} onClick={() => run(null)}><Play size={16} fill="currentColor" />{busy === 'run' ? '运行中…' : '运行工作流'}</button></div>
    </header>

    <section className="goal-bar" aria-label="工作流目标">
      <div className="goal-label"><span className="goal-icon"><Sparkles size={21} /></span><div><h2>终极目标</h2><p>描述想用数据完成的工作</p></div></div>
      <form className="goal-form" onSubmit={event => {
        event.preventDefault();
        if (blocked) return;
        quietly(perform('plan', async () => setDialog({ type: 'plan', draft: await api('/plan', { goal }) })));
      }}>
        <textarea rows={1} aria-label="输入终极目标" placeholder="例如：按区域汇总已完成订单的销售额并画图" maxLength={4000} value={goal} disabled={historical} onChange={event => setGoal(event.target.value)} />
        <button className="button ai-button" disabled={blocked || !goal.trim()} title={provider ?? '查看 DeepSeek 配置方式'} type="submit" onClick={event => { if (!provider) { event.preventDefault(); setDialog({ type: 'help' }); } }}><Sparkles size={16} />{busy === 'plan' ? '正在生成草稿…' : 'AI 拆解目标'}<ArrowUpRight size={14} /></button>
      </form>
    </section>

    {historical && <div className="history-banner"><History size={16} /><span>正在查看工作流 v{graph.version} 的快照</span><button className="mini-button" onClick={() => quietly(perform('history', async () => update(await api('/project'), null, true)))}>返回当前版本 v{project.head}</button></div>}

    <div className="work-area">
      <Library onAdd={open} disabled={blocked} />
      <div className="center-area"><ReactFlowProvider><FlowCanvas project={project} results={results} selected={selected} setSelected={setSelected} readOnly={blocked} onAdd={() => open('source')}
        onMove={(id, position) => { const previous = graph.nodes.find(item => item.id === id)?.position; if (!blocked && previous && (previous.x !== position.x || previous.y !== position.y)) quietly(act({ type: 'move', id, position })); }}
        onConnect={edge => quietly(act({ type: 'connect', edge }, '已连接节点'))} onDisconnect={edge => quietly(act({ type: 'disconnect', edge }, '已断开连线'))} /></ReactFlowProvider>
        <ResultPane node={node} match={node ? results[node.id] : null} runs={project.runs} runId={runId} setRunId={setRunId} />
      </div>
      <Inspector project={project} node={node} match={node ? results[node.id] : null} readOnly={historical} busy={busy} onEdit={() => setDialog({ type: 'step', kind: node.kind, node })} onRun={() => run(node.id)} onReplace={() => setDialog({ type: 'import', replace: node })} onRemove={() => setDialog({ type: 'remove', node })} onRestore={version => quietly(act({ type: 'restoreStep', id: node.id, version }, '已恢复步骤版本'))} />
    </div>

    <footer className="status-bar"><span><i className={busy ? 'working' : ''} />{busy ? ({ run: '正在运行', plan: '正在拆解目标', edit: '正在保存', history: '正在加载', upgrade: '正在升级' }[busy] ?? '处理中') : '本地工作台'}</span><span className="status-model"><Command size={13} />{provider ?? 'DeepSeek 未连接'}</span><span className="status-release"><Activity size={13} />应用 v{project.release.version}</span></footer>

    {toast && <div className={`toast ${toast.error ? 'error' : ''}`} role={toast.error ? 'alert' : 'status'}>{toast.error ? <CircleHelp size={17} /> : <Check size={17} />}<span>{toast.message}</span><button className="icon-button" aria-label="关闭通知" onClick={() => setToast(null)}><X size={15} /></button></div>}
    {dialog?.type === 'import' && <ImportDialog onClose={close} replace={dialog.replace} onImport={(payload, replace) => perform('edit', async () => {
      const response = await api('/import', { ...payload, replace, position: initialPosition(), base: project.head });
      update(response.project, response.id); displayToast(replace ? '已替换数据源' : '已将数据源添加到画布');
    })} />}
    {dialog?.type === 'step' && <StepDialog kind={dialog.kind} node={dialog.node} graph={graph} selected={selected} provider={provider} onClose={close} onSave={(definition, connectFrom) => dialog.node ? act({ type: 'edit', id: dialog.node.id, definition }, '已保存步骤') : act({ type: 'add', definition, connectFrom, position: initialPosition() }, '已添加业务步骤')} />}
    {['new', 'details'].includes(dialog?.type) && <GoalDialog mode={dialog.type} graph={graph} onClose={close} onSave={action => act(action, '已保存工作流')} />}
    {dialog?.type === 'history' && <HistoryDialog project={project} onClose={close} onView={version => perform('history', async () => update(await api(`/project?version=${version}`), null, true))} onRestore={version => act({ type: 'restore', version }, `已从工作流 v${version} 恢复`)} />}
    {dialog?.type === 'upgrade' && <UpgradeDialog updates={updates} onClose={close} onUpgrade={version => perform('upgrade', async () => {
      const result = await api('/upgrade', { version });
      if (result.applied) displayToast(`已升级到 v${result.version}，请重启 Harness 或刷新工作台`);
      return result;
    })} />}
    {dialog?.type === 'plan' && <PlanDialog draft={dialog.draft} onClose={close} onApply={() => act(dialog.draft, '已应用草稿，可继续编排或运行')} />}
    {dialog?.type === 'help' && <HelpDialog provider={provider} onClose={close} />}
    {dialog?.type === 'remove' && <Modal title={`删除「${dialog.node.title}」`} onClose={close}><div className="modal-body"><p>该节点与它的连线将从当前画布移除。历史版本仍可查看。</p></div><div className="modal-actions"><button className="button secondary" onClick={close}>取消</button><button className="button danger-button" disabled={!!busy} onClick={async () => { if (await quietly(act({ type: 'remove', id: dialog.node.id }, '已删除节点'))) close(); }}>删除节点</button></div></Modal>}
  </main>;
}

createRoot(document.getElementById('root')).render(<App />);
