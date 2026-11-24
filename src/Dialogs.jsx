import { ArrowDown, ChevronRight, CircleHelp, Code2, Database, FileSpreadsheet, GitBranch, Globe, Plus, RotateCcw, Sparkles, Upload } from 'lucide-react';
import { useState } from 'react';
import { templates } from '../lib/templates.mjs';
import { api, formatTime, IconBox, kinds, Modal } from './common.jsx';
import { CodeBlock } from './Inspector.jsx';

function ErrorLine({ error }) { return error ? <p className="field-error" role="alert">{error}</p> : null; }

function readBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function ImportDialog({ onClose, onImport, replace }) {
  const [mode, setMode] = useState('file');
  const [file, setFile] = useState(null);
  const [sheet, setSheet] = useState('');
  const [url, setUrl] = useState('');
  const [format, setFormat] = useState('json');
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault(); setWorking(true); setError('');
    try {
      if (mode === 'file' && (!file || file.size > 10 * 1024 * 1024)) throw new Error('请选择一个不超过 10 MB 的文件');
      const payload = mode === 'file' ? { name: file.name, content: await readBase64(file), sheet: sheet.trim() || undefined } : { url: url.trim(), format };
      await onImport(payload, replace?.id);
      onClose();
    } catch (err) { setError(err.message); }
    finally { setWorking(false); }
  }
  return <Modal title={replace ? `替换数据源 · ${replace.title}` : '添加数据源节点'} onClose={onClose}>
    <form onSubmit={submit}>
      <div className="modal-body">
        <div className="segmented"><button type="button" aria-pressed={mode === 'file'} onClick={() => setMode('file')}><FileSpreadsheet size={16} />本地文件</button><button type="button" aria-pressed={mode === 'url'} onClick={() => setMode('url')}><Globe size={16} />HTTPS 数据</button></div>
        {mode === 'file' ? <><label className="file-drop"><Upload size={24} /><strong>{file?.name || '选择一个数据文件'}</strong><span>CSV / TSV / JSON / XLSX · 最大 10 MB</span><input type="file" required accept=".csv,.tsv,.json,.xlsx" onChange={event => setFile(event.target.files[0] ?? null)} /></label>{file?.name.toLowerCase().endsWith('.xlsx') && <label className="field">工作表名 <input value={sheet} onChange={event => setSheet(event.target.value)} placeholder="默认使用第一个工作表" /></label>}</> : <>
          <label className="field">公开数据地址 <input type="url" required value={url} onChange={event => setUrl(event.target.value)} placeholder="https://example.org/orders.json" /></label>
          <label className="field">数据格式 <select value={format} onChange={event => setFormat(event.target.value)}>{['json', 'csv', 'tsv', 'xlsx'].map(item => <option key={item} value={item}>{item.toUpperCase()}</option>)}</select></label><p className="subtle">导入时保存数据快照，后续运行读取同一份数据。</p>
        </>}
        <ErrorLine error={error} />
      </div>
      <div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>取消</button><button className="button primary" disabled={working}><Database size={16} />{working ? '正在导入…' : replace ? '保存并替换' : '导入到画布'}</button></div>
    </form>
  </Modal>;
}

export function StepDialog({ node, kind, graph, selected, onClose, onSave, provider }) {
  const [title, setTitle] = useState(node?.title ?? kinds[kind].label);
  const [requirement, setRequirement] = useState(node?.requirement ?? '');
  const [description, setDescription] = useState(node?.description ?? '');
  const [code, setCode] = useState(node?.program ? JSON.stringify(node.program, null, 2) : '');
  const [origin, setOrigin] = useState(node?.origin ?? '手动编排');
  const [upstream, setUpstream] = useState(selected ?? '');
  const [working, setWorking] = useState('');
  const [error, setError] = useState('');
  const source = kind === 'source';
  async function submit(event) {
    event.preventDefault(); setWorking('save'); setError('');
    try {
      const program = code.trim() ? JSON.parse(code) : null;
      await onSave({ title, kind, requirement, description, program, origin }, upstream || undefined);
      onClose();
    } catch (err) { setError(err instanceof SyntaxError ? `实现代码 JSON 格式有误：${err.message}` : err.message); }
    finally { setWorking(''); }
  }
  async function generate() {
    setWorking('ai'); setError('');
    try {
      const response = await api('/refine', { id: node.id, requirement });
      setCode(JSON.stringify(response.program, null, 2)); setDescription(response.description); setOrigin(response.origin);
    } catch (err) { setError(err.message); }
    finally { setWorking(''); }
  }
  return <Modal wide title={node ? `编辑步骤 · ${node.title}` : `添加步骤 · ${kinds[kind].label}`} onClose={onClose}>
    <form onSubmit={submit}><div className="modal-body form-stack">
      <label className="field">步骤名称 <input required maxLength={70} value={title} onChange={event => setTitle(event.target.value)} /></label>
      <label className="field">业务需求 <textarea required maxLength={2500} rows={2} value={requirement} onChange={event => setRequirement(event.target.value)} placeholder="例如：只保留销售额大于 1,000 元的订单" /></label>
      <label className="field">步骤说明 <textarea maxLength={2500} rows={2} value={description} onChange={event => setDescription(event.target.value)} placeholder="用业务语言说明此步骤如何处理数据" /></label>
      {!node && graph.nodes.length > 0 && <label className="field">连接上游到{kind === 'join' ? '左侧' : ''}输入 <select value={upstream} onChange={event => setUpstream(event.target.value)}><option value="">稍后在画布连接</option>{graph.nodes.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>}
      {!source && <div className="field"><div className="field-head"><label htmlFor="step-code">实现代码</label><div>{node && provider && <button type="button" className="mini-button" onClick={generate} disabled={!!working || !requirement.trim()}><Sparkles size={14} />{working === 'ai' ? '正在生成…' : 'AI 生成实现'}</button>}<button type="button" className="mini-button" title="填入该节点类型的参数示例" onClick={() => { setCode(JSON.stringify(templates[kind], null, 2)); setOrigin('人工编辑'); }}><Code2 size={14} />使用模板</button></div></div><textarea id="step-code" className="code-input" spellCheck={false} rows={6} value={code} onChange={event => { setCode(event.target.value); setOrigin('人工编辑'); }} placeholder="允许先留空，保存为待配置步骤。" /></div>}
      <ErrorLine error={error} />
    </div><div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>取消</button><button className="button primary" disabled={!!working}><Plus size={16} />{working === 'save' ? '保存中…' : node ? '保存版本' : '添加到画布'}</button></div></form>
  </Modal>;
}

export function GoalDialog({ mode, graph, onClose, onSave }) {
  const [title, setTitle] = useState(mode === 'new' ? '' : graph.title);
  const [goal, setGoal] = useState(mode === 'new' ? '' : graph.goal);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <Modal title={mode === 'new' ? '新建空白工作流' : '编辑工作流目标'} onClose={onClose}>
    <form onSubmit={async event => { event.preventDefault(); setBusy(true); setError(''); try { await onSave({ type: mode, title, goal }); onClose(); } catch (err) { setError(err.message); } finally { setBusy(false); } }}>
      <div className="modal-body form-stack"><label className="field">工作流名称 <input maxLength={70} required value={title} onChange={event => setTitle(event.target.value)} placeholder="例如：区域销售分析" /></label><label className="field">终极目标 <textarea maxLength={4000} rows={4} value={goal} onChange={event => setGoal(event.target.value)} placeholder="希望用数据回答什么问题？" /></label>{mode === 'new' && <p className="subtle">空白流程会保存为新的工作流版本，可从历史恢复原有画布。</p>}<ErrorLine error={error} /></div>
      <div className="modal-actions"><button className="button secondary" type="button" onClick={onClose}>取消</button><button className="button primary" disabled={busy}>{mode === 'new' ? '创建工作流' : '保存目标'}</button></div>
    </form>
  </Modal>;
}

export function PlanDialog({ draft, onClose, onApply }) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  return <Modal wide title={`编排草稿 · ${draft.title}`} onClose={onClose}>
    <div className="modal-body"><div className="plan-goal"><Sparkles size={17} /><div><strong>{draft.goal}</strong><p>{draft.origin} · {draft.steps.length} 个节点</p></div></div>
      <div className="plan-steps">{draft.steps.map((step, index) => <div key={step.id} className="plan-step"><IconBox kind={step.kind} /><div><strong>{index + 1}. {step.title}</strong><p>{step.description}</p>{step.inputs.length > 0 && <small>输入 · {step.inputs.map(id => draft.steps.find(item => item.id === id)?.title).join('、')}</small>}{step.program && <details><summary>实现代码</summary><CodeBlock program={step.program} /></details>}</div></div>)}</div>
      <p className="subtle"><ArrowDown size={14} /> 应用后形成新的画布版本。确认连线与步骤后，即可运行。</p><ErrorLine error={error} />
    </div>
    <div className="modal-actions"><button className="button secondary" onClick={onClose}>取消</button><button className="button primary" disabled={working} onClick={async () => { setWorking(true); setError(''); try { await onApply(); onClose(); } catch (err) { setError(err.message); } finally { setWorking(false); } }}><Sparkles size={16} />应用到画布</button></div>
  </Modal>;
}

export function HistoryDialog({ project, onClose, onView, onRestore }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return <Modal wide title="工作流版本" onClose={onClose}>
    <div className="modal-body"><p className="subtle">预览任一版本的节点、连线和运行结果。恢复会创建一个新版本。</p><ErrorLine error={error} />
      <div className="version-list">{project.history.map(item => <div className="version-row" key={item.version}><span className="version-indicator">v{item.version}</span><span><strong>{item.reason}{item.version === project.head ? ' · 当前' : ''}</strong><small>{formatTime(item.at)} · {item.title} · 应用 {item.release.version}</small></span><button className="mini-button" type="button" disabled={busy} onClick={async () => { try { await onView(item.version); onClose(); } catch (err) { setError(err.message); } }}>查看<ChevronRight size={13} /></button>{item.version !== project.head && <button className="mini-button" type="button" disabled={busy} onClick={async () => { setBusy(true); try { await onRestore(item.version); onClose(); } catch (err) { setError(err.message); } finally { setBusy(false); } }}><RotateCcw size={13} />恢复</button>}</div>)}</div>
    </div>
  </Modal>;
}

export function HelpDialog({ provider, onClose }) {
  return <Modal title="使用数流工坊" onClose={onClose}><div className="modal-body help-list"><p><Database size={16} />导入数据，或先从节点库添加业务步骤。</p><p><GitBranch size={16} />按住节点拖动，拖拽右侧输出圆点到左侧输入圆点完成连接。</p><p><Sparkles size={16} />在目标栏输入业务目标，审阅 DeepSeek 生成的草稿后应用。</p><p><CircleHelp size={16} />{provider ? `模型通道：${provider}` : '独立模式可在服务端设置 DEEPSEEK_API_KEY。通过 Harness 启动可复用其模型配置。'}</p></div></Modal>;
}
