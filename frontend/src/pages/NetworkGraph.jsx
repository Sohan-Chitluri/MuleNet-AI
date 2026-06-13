import React, { useEffect, useState, useRef } from 'react';
import axios from 'axios';
import ReactFlow, {
  MiniMap,
  Controls,
  Background,
  useNodesState,
  useEdgesState,
  MarkerType
} from 'reactflow';
import 'reactflow/dist/style.css';
import { Network, RefreshCw, AlertCircle, Info, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';

const NodeColors = {
  critical: '#ef4444',
  high: '#f97316',
  normal: '#3b82f6',
};

const RISK_BADGE = {
  Critical: 'text-red-400 bg-red-400/10 border-red-400/20',
  High:     'text-orange-400 bg-orange-400/10 border-orange-400/20',
  Medium:   'text-yellow-400 bg-yellow-400/10 border-yellow-400/20',
  Low:      'text-green-400 bg-green-400/10 border-green-400/20',
};

const NetworkGraph = () => {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [loading, setLoading] = useState(true);
  const [noData, setNoData] = useState(false);
  const [selected, setSelected] = useState(null);           // account_id string
  const [selectedData, setSelectedData] = useState(null);   // full account object
  const [selectedLoading, setSelectedLoading] = useState(false);
  const [graphStats, setGraphStats] = useState({ nodes: 0, edges: 0, criticalLinks: 0 });
  const pollingRef = useRef(null);

  const loadGraph = () => {
    setLoading(true);
    axios.get('http://localhost:8000/api/graph')
      .then(res => {
        const data = res.data;

        if (!data.nodes || data.nodes.length === 0) {
          setNoData(true);
          setLoading(false);
          pollingRef.current = setTimeout(loadGraph, 5000);
          return;
        }

        setNoData(false);
        const numNodes = data.nodes.length;
        const radius = 280;

        const criticalAccountIds = new Set();
        data.edges.forEach(e => {
          if (e.similarity > 0.9) {
            criticalAccountIds.add(e.source);
            criticalAccountIds.add(e.target);
          }
        });

        const initialNodes = data.nodes.map((id, index) => {
          const angle = (index / numNodes) * 2 * Math.PI;
          const isCritical = criticalAccountIds.has(id);
          const color = isCritical ? NodeColors.critical : NodeColors.normal;
          return {
            id,
            position: {
              x: 420 + radius * Math.cos(angle) + (Math.random() * 40 - 20),
              y: 320 + radius * Math.sin(angle) + (Math.random() * 40 - 20),
            },
            data: { label: id.slice(0, 12) },
            style: {
              background: '#0f172a',
              color: '#fff',
              border: `2px solid ${color}`,
              borderRadius: '8px',
              padding: '8px 12px',
              fontSize: '11px',
              fontWeight: 'bold',
              boxShadow: isCritical ? `0 0 10px 2px ${color}55` : 'none',
              cursor: 'pointer',
            },
          };
        });

        const criticalEdgeCount = data.edges.filter(e => e.similarity > 0.9).length;

        const initialEdges = data.edges.map((e, i) => ({
          id: `e-${i}`,
          source: e.source,
          target: e.target,
          label: `${(e.similarity * 100).toFixed(0)}%`,
          labelStyle: { fill: '#94a3b8', fontSize: 9 },
          labelBgStyle: { fill: '#0f172a', fillOpacity: 0.9 },
          animated: e.similarity > 0.9,
          style: {
            stroke: e.similarity > 0.9 ? '#ef4444' : '#475569',
            strokeWidth: e.similarity > 0.9 ? 2 : 1,
            opacity: 0.7,
          },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: e.similarity > 0.9 ? '#ef4444' : '#475569',
          },
        }));

        setNodes(initialNodes);
        setEdges(initialEdges);
        setGraphStats({ nodes: numNodes, edges: data.edges.length, criticalLinks: criticalEdgeCount });
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
        setNoData(true);
      });
  };

  useEffect(() => {
    loadGraph();
    return () => { if (pollingRef.current) clearTimeout(pollingRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onNodeClick = (_, node) => {
    setSelected(node.id);
    setSelectedData(null);
    setSelectedLoading(true);
    axios.get(`http://localhost:8000/api/accounts/${node.id}`)
      .then(res => {
        setSelectedData(res.data);
        setSelectedLoading(false);
      })
      .catch(() => {
        setSelectedData(null);
        setSelectedLoading(false);
      });
  };

  return (
    <div className="space-y-6 flex flex-col" style={{ height: 'calc(100vh - 80px)' }}>
      <header className="flex justify-between items-end shrink-0">
        <div>
          <h1 className="text-3xl font-bold text-white flex items-center gap-3">
            <Network className="text-blue-500" size={32} />
            Mule Network Graph
          </h1>
          <p className="text-slate-400 mt-1 max-w-2xl text-sm">
            Behavioral relationship graph built using <code className="text-blue-400">sklearn.NearestNeighbors</code> (cosine similarity).
            Accounts sharing similar risk fingerprints are connected —{' '}
            <span className="text-red-400">red/animated = &gt;90% similarity</span>.
          </p>
        </div>
        <button onClick={loadGraph} className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 px-4 py-2 rounded-lg text-sm transition">
          <RefreshCw size={16} /> Reload
        </button>
      </header>

      {/* Stats bar */}
      <div className="grid grid-cols-3 gap-4 shrink-0">
        {[
          { label: 'Accounts in Graph', value: graphStats.nodes },
          { label: 'Behavioral Links', value: graphStats.edges },
          { label: 'Critical Similarity Links (>90%)', value: graphStats.criticalLinks, highlight: true },
        ].map(s => (
          <div key={s.label} className={`glass rounded-xl p-4 border ${s.highlight ? 'border-red-500/30' : 'border-slate-700'}`}>
            <div className="text-slate-400 text-xs mb-1">{s.label}</div>
            <div className={`text-2xl font-bold ${s.highlight ? 'text-red-400' : 'text-white'}`}>{s.value}</div>
          </div>
        ))}
      </div>

      <div className="glass rounded-xl flex-1 border border-slate-700 overflow-hidden relative">
        {loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-slate-500 z-20 bg-slate-900/80 backdrop-blur-sm">
            <RefreshCw size={28} className="animate-spin text-blue-400" />
            <p>Building behavioral similarity graph...</p>
            <p className="text-xs text-slate-600">This will auto-refresh once ML training completes.</p>
          </div>
        )}

        {!loading && noData && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-slate-500 z-20">
            <AlertCircle size={40} className="text-orange-400" />
            <p className="text-white font-semibold">No graph data yet</p>
            <p className="text-sm">Training is still running. This page will automatically reload every 5 seconds.</p>
          </div>
        )}

        {!loading && !noData && (
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeClick={onNodeClick}
            fitView
            fitViewOptions={{ padding: 0.2 }}
            attributionPosition="bottom-right"
          >
            <Controls />
            <MiniMap nodeColor={n => n.style?.border?.includes('#ef4444') ? '#ef4444' : '#3b82f6'} maskColor="rgba(15, 23, 42, 0.8)" />
            <Background color="#1e293b" gap={20} />
          </ReactFlow>
        )}

        {/* Legend */}
        <div className="absolute top-4 left-4 bg-slate-900/95 border border-slate-700 p-3 rounded-lg shadow-xl z-10 text-xs space-y-2">
          <div className="text-white font-bold mb-2">Legend</div>
          <div className="flex items-center gap-2 text-slate-300"><div className="w-3 h-3 rounded-full bg-blue-500 border-2 border-blue-500"></div> Normal Account</div>
          <div className="flex items-center gap-2 text-slate-300"><div className="w-3 h-3 rounded-full bg-red-500 border-2 border-red-500 shadow-[0_0_6px_#ef4444]"></div> High Similarity Cluster</div>
          <div className="flex items-center gap-2 text-slate-300"><div className="w-4 h-0.5 bg-red-500"></div> Critical Link (&gt;90%)</div>
          <div className="flex items-center gap-2 text-slate-300"><div className="w-4 h-0.5 bg-slate-500"></div> Behavioral Link</div>
        </div>

        {/* Enriched Node detail panel */}
        {selected && (
          <div className="absolute top-4 right-4 bg-slate-900/95 border border-blue-500/40 p-4 rounded-xl shadow-2xl z-10 w-72">
            <div className="flex justify-between items-start mb-3">
              <h4 className="text-white font-bold text-sm flex items-center gap-2">
                <Info size={14} className="text-blue-400" /> Account Details
              </h4>
              <button onClick={() => { setSelected(null); setSelectedData(null); }} className="text-slate-500 hover:text-white text-lg leading-none">×</button>
            </div>

            <div className="text-xs space-y-2">
              <div>
                <span className="text-slate-500">Account ID</span>
                <div className="text-white font-mono mt-0.5">{selected}</div>
              </div>

              {selectedLoading && (
                <div className="text-slate-500 animate-pulse py-2">Loading account data...</div>
              )}

              {selectedData && !selectedLoading && (
                <>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Risk Score</span>
                    <span className="text-white font-bold">{selectedData.risk_score?.toFixed(1)} / 100</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Risk Level</span>
                    <span className={`px-2 py-0.5 rounded border text-xs font-bold ${RISK_BADGE[selectedData.risk_level] || 'text-slate-400'}`}>
                      {selectedData.risk_level}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Status</span>
                    <span className="text-slate-300">{selectedData.status}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">AI Suggestion</span>
                    <span className={selectedData.suggested_action === 'HOLD FOR REVIEW' ? 'text-orange-400' : 'text-green-400'}>
                      {selectedData.suggested_action}
                    </span>
                  </div>
                  {(selectedData.rule_violations?.length > 0) && (
                    <div>
                      <span className="text-slate-500">Rule Flags</span>
                      <span className="ml-2 text-orange-400 font-bold">{selectedData.rule_violations.length}</span>
                    </div>
                  )}
                </>
              )}
            </div>

            <Link
              to={`/investigate/${selected}`}
              className="mt-3 flex items-center justify-center gap-1.5 text-xs bg-blue-600 hover:bg-blue-500 text-white py-2 rounded-lg transition"
            >
              Open Investigation <ExternalLink size={12} />
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};

export default NetworkGraph;
