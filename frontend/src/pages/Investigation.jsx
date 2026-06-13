import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import axios from 'axios';
import { ArrowLeft, ShieldAlert, Bot, Activity, FileText, Save, Send } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { useToast } from '../components/Toast';

const Investigation = ({ userRole }) => {
  const { id } = useParams();
  const toast = useToast();
  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(true);

  // Case Management State
  const [status, setStatus] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Copilot State
  const [chat, setChat] = useState([]);
  const [prompt, setPrompt] = useState('');
  const [copilotLoading, setCopilotLoading] = useState(false);

  useEffect(() => {
    fetchAccount();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const fetchAccount = () => {
    axios.get(`http://localhost:8000/api/accounts/${id}`)
      .then(res => {
        setAccount(res.data);
        setStatus(res.data.status);
        setNotes(res.data.investigator_notes || '');
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
        toast('Failed to load account. Is the backend running?', 'error');
      });
  };

  const handleUpdateCase = async () => {
    setSaving(true);
    try {
      await axios.put(`http://localhost:8000/api/accounts/${id}`, {
        status,
        notes,
        user_role: userRole,
      });
      toast('Case saved successfully.', 'success');
    } catch {
      toast('Failed to save case.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const askCopilot = (intent, queryText) => {
    if (!queryText && !intent) return;

    const userMsg = queryText || intent;
    setChat(prev => [...prev, { role: 'user', text: userMsg }]);
    setCopilotLoading(true);
    setPrompt('');

    axios.post('http://localhost:8000/api/copilot', { intent: intent || 'custom', account_id: id })
      .then(res => {
        setChat(prev => [...prev, { role: 'assistant', text: res.data.response }]);
        setCopilotLoading(false);
      })
      .catch(() => {
        setChat(prev => [...prev, { role: 'assistant', text: 'Copilot is unavailable right now.' }]);
        setCopilotLoading(false);
      });
  };

  if (loading) return <div className="text-center py-20 text-slate-400">Loading case details...</div>;
  if (!account) return <div className="text-center py-20 text-slate-400">Account not found.</div>;

  const shapData = (account.feature_contributions ?? []).map(f => ({
    name: f.feature,
    value: Math.abs(f.value),
    original: f.value,
  }));

  return (
    <div className="space-y-6 pb-20">
      <Link to="/monitor" className="inline-flex items-center gap-2 text-slate-400 hover:text-white transition-colors">
        <ArrowLeft size={16} /> Back to Case Queue
      </Link>

      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-3xl font-bold text-white flex items-center gap-3">
            Case: {account.account_id}
            {account.risk_score > 75 && <ShieldAlert className="text-red-500" />}
          </h1>
          <p className="text-slate-400 mt-2">
            Human-in-the-Loop review. AI Suggests:{' '}
            <strong className={account.suggested_action === 'HOLD FOR REVIEW' ? 'text-orange-400' : 'text-green-400'}>
              {account.suggested_action}
            </strong>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: AI Explainability + Copilot */}
        <div className="lg:col-span-2 space-y-6">
          <div className="glass rounded-xl p-6">
            <h3 className="text-lg font-bold text-white flex items-center gap-2 mb-6">
              <Activity className="text-purple-400" /> Feature Attributions (SHAP)
            </h3>
            {shapData.length === 0 ? (
              <div className="h-32 flex items-center justify-center text-slate-500 text-sm">
                SHAP values not available for this account.
              </div>
            ) : (
              <>
                <div className="h-80">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={shapData} layout="vertical" margin={{ top: 5, right: 30, left: 40, bottom: 5 }}>
                      <XAxis type="number" hide />
                      <YAxis
                        dataKey="name"
                        type="category"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#94a3b8', fontSize: 11 }}
                        width={120}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                        contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px', color: '#fff' }}
                        formatter={(value, name, props) => [props.payload.original.toFixed(4), 'Impact']}
                      />
                      <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                        {shapData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.original > 0 ? '#ef4444' : '#3b82f6'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <p className="text-xs text-slate-500 mt-4 text-center">
                  Red bars increase fraud probability. Blue bars decrease it.
                </p>
              </>
            )}
          </div>

          <div className="glass rounded-xl p-6 border-t-4 border-blue-500 flex flex-col h-[500px]">
            <h3 className="text-lg font-bold text-white flex items-center gap-2 mb-4">
              <Bot className="text-blue-400" /> Investigator Copilot
            </h3>

            <div className="flex gap-2 mb-4 overflow-x-auto pb-2">
              <button onClick={() => askCopilot('similar', 'Show me similar cases')} className="whitespace-nowrap text-xs bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-full border border-slate-600 transition">Similar Cases</button>
              <button onClick={() => askCopilot('why_mule', 'Why is this a mule?')} className="whitespace-nowrap text-xs bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-full border border-slate-600 transition">Why Mule?</button>
              <button onClick={() => askCopilot('sar', 'Generate FIU Summary')} className="whitespace-nowrap text-xs bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-full border border-slate-600 transition">Generate FIU Summary</button>
              <button onClick={() => askCopilot('action', 'What action should we take?')} className="whitespace-nowrap text-xs bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-full border border-slate-600 transition">Recommended Actions</button>
            </div>

            <div className="flex-1 bg-slate-900/50 rounded-lg p-4 overflow-y-auto space-y-4 mb-4 border border-slate-700">
              {chat.length === 0 && (
                <div className="text-slate-500 text-sm italic">Ask the copilot a question or use a quick prompt above.</div>
              )}
              {chat.map((msg, i) => (
                <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[80%] rounded-lg p-3 text-sm whitespace-pre-wrap ${msg.role === 'user' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300 border border-slate-700'}`}>
                    {msg.text}
                  </div>
                </div>
              ))}
              {copilotLoading && <div className="text-slate-500 text-sm animate-pulse">Copilot is typing…</div>}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={prompt}
                onChange={e => setPrompt(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && prompt.trim() && askCopilot('custom', prompt)}
                placeholder="Ask Investigator Copilot..."
                className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-4 py-2 focus:outline-none focus:border-blue-500"
              />
              <button
                onClick={() => prompt.trim() && askCopilot('custom', prompt)}
                className="bg-blue-600 hover:bg-blue-500 px-4 rounded-lg flex items-center justify-center transition"
              >
                <Send size={18} />
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Risk Profile + Case Management */}
        <div className="space-y-6">
          <div className="glass rounded-xl p-6">
            <h3 className="text-lg font-bold text-white mb-4">Risk Profile</h3>
            <div className="flex justify-center mb-6">
              <div className="relative w-40 h-40 flex items-center justify-center rounded-full border-8 border-slate-800">
                <svg className="absolute top-0 left-0 w-full h-full transform -rotate-90">
                  <circle
                    cx="80" cy="80" r="76" fill="transparent"
                    stroke={account.risk_score > 75 ? '#ef4444' : account.risk_score > 50 ? '#f59e0b' : '#10b981'}
                    strokeWidth="8"
                    strokeDasharray={2 * Math.PI * 76}
                    strokeDashoffset={2 * Math.PI * 76 * (1 - account.risk_score / 100)}
                    className="transition-all duration-1000 ease-out"
                  />
                </svg>
                <div className="text-center">
                  <span className="text-4xl font-bold text-white">{account.risk_score.toFixed(0)}</span>
                  <span className="block text-xs text-slate-400 mt-1">/ 100</span>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-slate-400">Risk Level</span>
                <span className="font-bold text-white">{account.risk_level}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-400">Rule Flags</span>
                <span className="font-bold text-orange-400">{account.rule_violations?.length ?? 0} Triggers</span>
              </div>
              {account.created_at && (
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Detected</span>
                  <span className="text-slate-300 text-xs">{new Date(account.created_at).toLocaleString()}</span>
                </div>
              )}
            </div>

            {/* Rule violations list */}
            {(account.rule_violations ?? []).length > 0 && (
              <div className="mt-4 space-y-1">
                {account.rule_violations.slice(0, 4).map((v, i) => (
                  <div key={i} className="text-xs text-orange-300 bg-orange-400/5 border border-orange-400/10 rounded px-2 py-1">
                    {v}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass rounded-xl p-6 border border-slate-700 bg-slate-800/30">
            <h3 className="text-lg font-bold text-white flex items-center gap-2 mb-4">
              <FileText size={18} /> Case Management
            </h3>

            <div className="space-y-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Update Status (As {userRole})</label>
                <select
                  value={status}
                  onChange={e => setStatus(e.target.value)}
                  disabled={userRole === 'Analyst' && (status === 'Closed' || status === 'Blocked')}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2 text-white focus:outline-none focus:border-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <option value="New">New</option>
                  <option value="Monitoring">Monitoring</option>
                  <option value="Under Review">Under Review</option>
                  <option value="Escalated">Escalated</option>
                  <option value="Blocked">Blocked (Manager+)</option>
                  <option value="Cleared">Cleared</option>
                  <option value="Closed">Closed (Manager+)</option>
                </select>
                {userRole === 'Analyst' && (
                  <p className="text-[10px] text-orange-400 mt-1">Analysts cannot Block or Close cases directly. Please Escalate.</p>
                )}
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Investigator Notes</label>
                <textarea
                  rows="4"
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Enter analyst observations, FIU report summaries, etc."
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-white text-sm focus:outline-none focus:border-blue-500 resize-none"
                />
              </div>

              <button
                onClick={handleUpdateCase}
                disabled={saving}
                className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-medium py-2 rounded-lg flex items-center justify-center gap-2 transition"
              >
                <Save size={16} /> {saving ? 'Saving…' : 'Save Case'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Investigation;
