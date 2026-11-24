import { Braces, ChevronRight, CircleCheck, Clock3, Code2, FileText, GitBranch, History, Pencil, Play, RotateCcw, Table2, Trash2, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatTime, IconBox, kinds, Modal, resultState } from './common.jsx';

export function CodeBlock({ program }) {
  if (!program) return <div className="note">此步骤还没有实现代码，可在编辑时填写或由 DeepSeek 生成。</div>;
  const pretty = JSON.stringify(program, null, 2);
  return <pre className="code-block"><code>{pretty.split('\n').map((line, index) => {
    const property = line.match(/^(\s*)("[^"]+")(:.*)$/);
    return <span className="code-line" key={index}><span className="line-number">{index + 1}</span>{property ? <>{property[1]}<b>{property[2]}</b>{property[3]}</> : line}{'\n'}</span>;
  })}</code></pre>;
}

export function Inspector({ project, node, match, readOnly, busy, onEdit, onRun, onReplace, onRemove, onRestore }) {
  const [tab, setTab] = useState('details');
  const [viewVersion, setViewVersion] = useState(null);
  useEffect(() => { setTab('details'); setViewVersion(null); }, [node?.id]);
  const record = match?.result;
  const dataset = node?.kind === 'source' ? project.datasets.find(item => item.id === node.program.datasetId) : null;
  const disabled = readOnly || busy;
  const inputs = node ? project.graph.edges.filter(edge => edge.target === node.id).sort((a, b) => a.port - b.port) : [];
  const tabs = [{ id: 'details', label: '步骤说明', icon: FileText }, { id: 'code', label: '实现代码', icon: Code2 }, { id: 'history', label: '版本', icon: History }];
  return <aside className="inspector panel" aria-label="步骤详情">
    <header className="panel-heading"><div><FileText size={17} /><h2>步骤详情</h2></div>{node && !readOnly && <button className="icon-button" title="编辑步骤" aria-label="编辑步骤" disabled={disabled} onClick={onEdit}><Pencil size={15} /></button>}</header>
    {node ? <>
      <div className="selected-node"><IconBox kind={node.kind} size={20} /><div><div className="selected-type">{kinds[node.kind].label} <span>·</span> v{node.version}</div><h3>{node.title}</h3></div></div>
      <div className="inspector-tabs" role="tablist" aria-label="步骤详情视图">{tabs.map(item => <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} className={tab === item.id ? 'active' : ''} onClick={() => setTab(item.id)}><item.icon size={14} />{item.label}</button>)}</div>
      <div className="inspector-body">
        {tab === 'details' && <>
          <div className="info-block"><h4>业务说明</h4><p>{node.description || node.requirement}</p></div>
          <div className="info-block"><h4>原始需求</h4><p>{node.originalRequirement}</p></div>
          {node.requirement !== node.originalRequirement && <div className="info-block"><h4>当前需求 · v{node.version}</h4><p>{node.requirement}</p></div>}
          {dataset && <div className="info-block"><h4>数据源快照</h4><p>{dataset.label}</p><span className="subtle">{dataset.rows} 行 · {dataset.columns.length} 列</span>{dataset.origin && <p className="source-origin">{dataset.origin}</p>}</div>}
          {!dataset && <div className="info-block"><h4>上游输入</h4>{inputs.length ? inputs.map(edge => <div className="upstream" key={edge.port}><GitBranch size={14} />{node.kind === 'join' && (edge.port === 0 ? '左表 · ' : '右表 · ')}{project.graph.nodes.find(item => item.id === edge.source)?.title}</div>) : <p className="subtle">拖动上游节点的输出端口连接到这里。</p>}</div>}
          <div className="info-block"><h4>运行状态</h4><div className={`status-box ${record?.status ?? ''}`}>
            {record?.status === 'ok' ? <CircleCheck size={17} /> : <Clock3 size={17} />}
            <div><strong>{resultState(record?.status)}</strong><small>{record?.status === 'ok' ? `${record.rowCount} 行 · ${(record.ms ?? 0)} ms · 工作流 v${match.run.workflowVersion}` : record?.message || '保存步骤后可单独运行'}</small></div>
          </div></div>
        </>}
        {tab === 'code' && <>
          <div className="code-caption"><Braces size={15} /> 工作流程序 · JSON <span>{node.origin}</span></div>
          <CodeBlock program={node.program} />
          {record && <dl className="trace-details"><dt>运行编号</dt><dd>{match.run.id}</dd><dt>应用版本</dt><dd>{match.run.release.version}</dd><dt>执行引擎 SHA-256</dt><dd>{match.run.release.engineHash}</dd><dt>代码 SHA-256</dt><dd>{record.programHash}</dd>{record.hash && <><dt>结果 SHA-256</dt><dd>{record.hash}</dd></>}{record.dataset && <><dt>数据源 SHA-256</dt><dd>{record.dataset.hash}</dd></>}{record.inputRefs.map(ref => <div key={ref.port}><dt>输入 {ref.port + 1} · 步骤 v{ref.stepVersion}</dt><dd>{ref.hash || '无可用结果'}</dd></div>)}</dl>}
        </>}
        {tab === 'history' && <div className="version-list">{[...node.history].reverse().map(item => <button key={item.version} className="version-row" onClick={() => setViewVersion(item)}><span className="version-indicator">v{item.version}</span><span><strong>{item.version === node.version ? '当前步骤版本' : item.restoredFrom ? `恢复自 v${item.restoredFrom}` : item.title}</strong><small>{formatTime(item.at)} · {item.origin}</small></span><ChevronRight size={15} /></button>)}</div>}
      </div>
      {!readOnly && <footer className="inspector-footer">
        <button className="icon-button danger" title="删除步骤" aria-label="删除步骤" disabled={disabled} onClick={onRemove}><Trash2 size={16} /></button>
        {dataset && <button className="mini-button" disabled={disabled} onClick={onReplace}><Upload size={14} />替换数据</button>}
        <button className="button secondary run-node" disabled={disabled} onClick={onRun}><Play size={15} />运行此节点</button>
      </footer>}
    </> : <div className="inspector-empty"><span className="empty-icon"><Table2 size={22} /></span><p>点击画布上的步骤，查看业务说明、实现代码和版本。</p></div>}
    {viewVersion && <Modal wide title={`${viewVersion.title} · v${viewVersion.version}`} onClose={() => setViewVersion(null)}><div className="modal-body"><p className="subtle">{formatTime(viewVersion.at)} · 应用 {viewVersion.release.version} · {viewVersion.origin}</p><h4>步骤需求</h4><p>{viewVersion.requirement}</p><h4>业务说明</h4><p>{viewVersion.description}</p><CodeBlock program={viewVersion.program} /></div><div className="modal-actions"><button className="button secondary" onClick={() => setViewVersion(null)}>关闭</button>{!disabled && viewVersion.version !== node.version && <button className="button primary" onClick={async () => { if (await onRestore(viewVersion.version)) setViewVersion(null); }}><RotateCcw size={16} />恢复为新版本</button>}</div></Modal>}
  </aside>;
}
