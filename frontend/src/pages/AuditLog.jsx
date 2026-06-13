import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { ClipboardList, RefreshCw, User, Clock, Target } from 'lucide-react';

const ROLE_COLORS = {
  Admin: 'text-purple-400 bg-purple-400/10 border-purple-400/20',
  Manager: 'text-blue-400 bg-blue-400/10 border-blue-400/20',
  Analyst: 'text-green-400 bg-green-400/10 border-green-400/20',
};

const AuditLog = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchLogs = () => {
    setLoading(true);
    axios.get('http://localhost:8000/api/audit-log?limit=200')
      .then(res => {
        setLogs(res.data);
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  return (
    <div className="space-y-6 pb-20">
      <header className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold text-white flex items-center gap-3">
            <ClipboardList className="text-blue-400" />
            Audit Log
          </h1>
          <p className="text-slate-400 mt-2">
            Full immutable trail of all case actions for FIU / compliance review.
          </p>
        </div>
        <button
          onClick={fetchLogs}
          className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 px-4 py-2 rounded-lg text-sm transition"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </header>

      {/* Summary bar */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Total Actions', value: logs.length, icon: <ClipboardList size={20} /> },
          { label: 'Unique Accounts', value: new Set(logs.map(l => l.target_id)).size, icon: <Target size={20} /> },
          { label: 'Analysts Involved', value: new Set(logs.map(l => l.user_role)).size, icon: <User size={20} /> },
        ].map(s => (
          <div key={s.label} className="glass rounded-xl p-4 flex items-center gap-4">
            <div className="p-3 bg-blue-500/10 rounded-lg text-blue-400">{s.icon}</div>
            <div>
              <div className="text-2xl font-bold text-white">{s.value}</div>
              <div className="text-xs text-slate-400 mt-0.5">{s.label}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="glass rounded-xl overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-20 gap-3 text-slate-500">
            <RefreshCw size={22} className="animate-spin text-blue-400" />
            Loading audit records...
          </div>
        ) : logs.length === 0 ? (
          <div className="text-center py-20 text-slate-500">
            <ClipboardList size={36} className="mx-auto mb-3 opacity-30" />
            <p>No audit entries yet.</p>
            <p className="text-xs mt-1">Actions on cases will appear here.</p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-800/50 border-b border-slate-700 text-slate-400 text-xs uppercase tracking-wider">
                <th className="p-4 font-medium">
                  <div className="flex items-center gap-1"><Clock size={14} /> Timestamp</div>
                </th>
                <th className="p-4 font-medium">
                  <div className="flex items-center gap-1"><User size={14} /> Role</div>
                </th>
                <th className="p-4 font-medium">Action</th>
                <th className="p-4 font-medium">
                  <div className="flex items-center gap-1"><Target size={14} /> Account</div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {logs.map(log => (
                <tr key={log.id} className="hover:bg-slate-800/30 transition-colors text-sm">
                  <td className="p-4 font-mono text-slate-400 text-xs whitespace-nowrap">
                    {log.timestamp
                      ? new Date(log.timestamp).toLocaleString()
                      : '—'}
                  </td>
                  <td className="p-4">
                    <span className={`px-2 py-0.5 rounded text-xs font-bold border ${ROLE_COLORS[log.user_role] || 'text-slate-400 bg-slate-700/30 border-slate-600'}`}>
                      {log.user_role}
                    </span>
                  </td>
                  <td className="p-4 text-slate-300">{log.action}</td>
                  <td className="p-4 font-mono text-blue-400 text-xs">{log.target_id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default AuditLog;
