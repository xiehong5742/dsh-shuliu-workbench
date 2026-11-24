import { useEffect, useState } from 'react';
import { Background, Controls, Handle, MarkerType, Position, ReactFlow, useNodesState, useReactFlow } from '@xyflow/react';
import { Cable, CircleHelp, Maximize, Plus, X } from 'lucide-react';
import { IconBox, kinds, resultState } from './common.jsx';

function StepCard({ data, selected }) {
  const { node, result, dataset } = data;
  const inputs = node.kind === 'source' ? 0 : node.kind === 'join' ? 2 : 1;
  return <div className={`step-card ${kinds[node.kind].tone} ${selected ? 'is-selected' : ''}`} title={node.title}>
    {Array.from({ length: inputs }, (_, port) => <Handle key={port} id={String(port)} className="input-handle" type="target" position={Position.Left} style={{ top: inputs === 1 ? '50%' : `${37 + port * 26}%` }} title={inputs === 1 ? '数据输入' : port === 0 ? '左表输入' : '右表输入'} />)}
    <Handle className="output-handle" type="source" position={Position.Right} title="数据输出" />
    <div className="step-main"><IconBox kind={node.kind} /><div className="step-label"><div>{kinds[node.kind].label}</div><strong>{node.title}</strong></div></div>
    <div className="step-foot"><span className="step-rev">v{node.version}{dataset ? ` · ${dataset.kind}` : ''}</span><span className={`node-status ${result?.status ?? ''}`}><i />{resultState(result?.status)}</span></div>
  </div>;
}

const nodeTypes = { step: StepCard };
const edgeKey = edge => `${edge.source}:${edge.target}:${edge.port}`;

export function FlowCanvas({ project, selected, setSelected, results, onMove, onConnect, onDisconnect, onAdd, readOnly }) {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [pickedEdge, setPickedEdge] = useState(null);
  const { fitView } = useReactFlow();
  const { graph } = project;
  useEffect(() => {
    setNodes(graph.nodes.map(node => ({ id: node.id, type: 'step', position: node.position, selected: node.id === selected, data: { node, result: results[node.id]?.result, dataset: project.datasets.find(item => item.id === node.program?.datasetId) }, ariaLabel: `${node.title} 节点` })));
  }, [graph, selected, results, project.datasets, setNodes]);
  useEffect(() => {
    if (!graph.nodes.length) return;
    const timer = setTimeout(() => fitView({ padding: 0.14, maxZoom: 1, duration: 250 }), 95);
    return () => clearTimeout(timer);
  }, [graph.nodes.length, fitView]);

  const graphNodes = new Map(graph.nodes.map(node => [node.id, node]));
  const edges = graph.edges.map(edge => ({ id: edgeKey(edge), source: edge.source, target: edge.target, targetHandle: String(edge.port), ariaLabel: `${graphNodes.get(edge.source).title} 到 ${graphNodes.get(edge.target).title}`, type: 'smoothstep', pathOptions: { borderRadius: 16, offset: 21 }, markerEnd: { type: MarkerType.ArrowClosed, color: pickedEdge === edgeKey(edge) ? '#f9bd63' : '#788aa6', width: 12, height: 12 }, style: { stroke: pickedEdge === edgeKey(edge) ? '#f9bd63' : '#667891', strokeWidth: 1.65 } }));
  const currentEdge = graph.edges.find(edge => edgeKey(edge) === pickedEdge);
  return <section className="canvas panel" aria-label="工作流画布">
    <header className="panel-heading canvas-heading"><div><Cable size={17} /><h2>工作流画布</h2><span className="subtle">{graph.nodes.length} 节点 · {graph.edges.length} 连线</span></div><div className="canvas-actions">
      {currentEdge && !readOnly && <button className="mini-button danger" onClick={() => { onDisconnect(currentEdge); setPickedEdge(null); }}><X size={13} />断开连线</button>}
      <span className="canvas-help" title="拖动节点调整布局；从右侧输出端口拖至左侧输入端口连接节点；滚轮缩放。"><CircleHelp size={16} /></span>
      <button type="button" className="icon-button" title="适合画布" aria-label="适合画布" onClick={() => fitView({ padding: 0.14, duration: 250, maxZoom: 1 })}><Maximize size={15} /></button>
    </div></header>
    <div className="flow-body">
      {nodes.length === 0 ? <div className="canvas-empty"><span className="empty-icon"><Cable size={27} /></span><strong>从一个数据源或业务步骤开始</strong><p>添加节点后，拖动端口建立上下游关系。</p>{!readOnly && <button className="button secondary" onClick={onAdd}><Plus size={16} />添加数据源</button>}</div> : <ReactFlow
        nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} nodesDraggable={!readOnly} nodesConnectable={!readOnly} edgesFocusable deleteKeyCode={null}
        onNodeClick={(_event, node) => { setSelected(node.id); setPickedEdge(null); }}
        onNodeDragStop={(_event, node) => onMove(node.id, node.position)}
        onConnect={connection => onConnect({ source: connection.source, target: connection.target, port: Number(connection.targetHandle ?? 0) })}
        onEdgeClick={(_event, edge) => setPickedEdge(edge.id)} onPaneClick={() => setPickedEdge(null)}
        minZoom={0.18} maxZoom={2.5} colorMode="dark" proOptions={{ hideAttribution: true }}
      ><Background color="#485468" gap={19} size={1} /><Controls position="bottom-left" showInteractive={false} /></ReactFlow>}
    </div>
  </section>;
}
