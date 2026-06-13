import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { Search, ChevronRight, Clock, ChevronDown } from 'lucide-react';

const RISK_LEVELS = ['All', 'Critical', 'High', 'Medium', 'Low'];
const STATUSES    = ['All', 'New', 'Monitoring', 'Under Review', 'Escalated', 'Blocked', 'Cleared', 'Closed'];

const RiskMonitor = () => {
  const [accounts, setAccounts] = useState([]);
  const [search, setSearch] = useState('');
  const [riskFilter, setRiskFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  const fetchAccounts = () => {
    axios.get('http://localhost:8000/api/accounts')
      .then(res => setAccounts(res.data))
      .catch(err => console.error(err));
  };

  useEffect(() => {
    fetchAccounts();
    const interval = setInterval(fetchAccounts, 10000);
    return () => clearInterval(interval);
  }, []);

  const getRiskColor = (level) => {
    switch(level) {
      case 'Critical': return 'text-red-500 bg-red-500/10 border-red-500/20';
      case 'High':     return 'text-orange-500 bg-orange-500/10 border-orange-500/20';
      case 'Medium':   return 'text-yellow-500 bg-yellow-500/10 border-yellow-500/20';
      default:         return 'text-green-500 bg-green-500/10 border-green-500/20';
    }
  };

  const getStatusColor = (status) => {
    switch(status) {
      case 'New':          return 'text-blue-400';
      case 'Under Review': return 'text-yellow-400';
      case 'Monitoring':   return 'text-cyan-400';
      case 'Escalated':    return 'text-orange-400';
      case 'Blocked':      return 'text-red-400';
      case 'Cleared':
      case 'Closed':       return 'text-green-400';
      default:             return 'text-slate-400';
    }
  };

  const filtered = accounts.filter(acc => {
    const matchSearch = acc.account_id.toLowerCase().includes(search.toLowerCase());
    const matchRisk   = riskFilter === 'All' || acc.risk_level === riskFilter;
    const matchStatus = statusFilter === 'All' || acc.status === statusFilter;
    return matchSearch && matchRisk && matchStatus;
  });

  return (
    <div className="space-y-6">
      <header className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold text-white">Case Management Queue</h1>
          <p className="text-slate-400 mt-2">
            Human-in-the-loop review queue — {filtered.length} of {accounts.length} accounts shown.
          </p>
        </div>
        {/* Search + Filters */}
        <div className="flex gap-3 flex-wrap justify-end">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input
              type="text"
              placeholder="Search Account ID..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-white pl-10 pr-4 py-2 rounded-lg focus:outline-none focus:border-blue-500 transition-colors w-52"
            />
          </div>

          {/* Risk level filter */}
          <div className="relative">
            <select
              value={riskFilter}
              onChange={e => setRiskFilter(e.target.value)}
              className="appearance-none bg-slate-800 border border-slate-700 text-slate-300 pl-4 pr-8 py-2 rounded-lg focus:outline-none focus:border-blue-500 transition-colors text-sm cursor-pointer"
            >
              {RISK_LEVELS.map(l => <option key={l} value={l}>{l === 'All' ? 'Risk: All' : l}</option>)}
            </select>
            <ChevronDown size={14} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>

          {/* Status filter */}
          <div className="relative">
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              className="appearance-none bg-slate-800 border border-slate-700 text-slate-300 pl-4 pr-8 py-2 rounded-lg focus:outline-none focus:border-blue-500 transition-colors text-sm cursor-pointer"
            >
              {STATUSES.map(s => <option key={s} value={s}>{s === 'All' ? 'Status: All' : s}</option>)}
            </select>
            <ChevronDown size={14} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>
        </div>
      </header>

      <div className="glass rounded-xl overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-800/50 border-b border-slate-700 text-slate-400 text-sm uppercase tracking-wider">
              <th className="p-4 font-medium">Case ID (Account)</th>
              <th className="p-4 font-medium">Risk Score</th>
              <th className="p-4 font-medium">AI Suggestion</th>
              <th className="p-4 font-medium">Case Status</th>
              <th className="p-4 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/50">
            {filtered.map(acc => (
              <tr key={acc.id} className="hover:bg-slate-800/30 transition-colors group">
                <td className="p-4 font-medium text-white font-mono text-sm">{acc.account_id}</td>
                <td className="p-4">
                  <span className={`px-2 py-0.5 rounded text-xs font-bold border ${getRiskColor(acc.risk_level)}`}>
                    {acc.risk_level} · {acc.risk_score.toFixed(1)}
                  </span>
                </td>
                <td className="p-4">
                  {acc.suggested_action === 'HOLD FOR REVIEW' ? (
                    <span className="flex items-center gap-1 text-orange-400 text-xs font-bold bg-orange-400/10 px-2 py-1 rounded w-fit border border-orange-400/20">
                      <Clock size={12} /> HOLD FOR REVIEW
                    </span>
                  ) : (
                    <span className="text-green-500 text-xs font-medium">ALLOW</span>
                  )}
                </td>
                <td className="p-4">
                  <span className={`font-medium text-sm ${getStatusColor(acc.status)}`}>{acc.status}</span>
                </td>
                <td className="p-4 text-right">
                  <Link
                    to={`/investigate/${acc.account_id}`}
                    className="inline-flex items-center gap-1 bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded transition-colors text-sm font-medium"
                  >
                    Review <ChevronRight size={16} />
                  </Link>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan="5" className="p-10 text-center text-slate-500">
                  No cases match the current filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default RiskMonitor;
