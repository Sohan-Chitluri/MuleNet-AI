import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Shield, AlertTriangle, Users, Activity, Radio } from 'lucide-react';

const StatCard = ({ title, value, icon, color }) => (
  <div className="glass rounded-xl p-6 flex items-center justify-between">
    <div>
      <p className="text-slate-400 text-sm font-medium mb-1">{title}</p>
      <h3 className="text-3xl font-bold text-white">{value}</h3>
    </div>
    <div className={`p-4 rounded-full bg-${color}-500/20 text-${color}-500`}>
      {icon}
    </div>
  </div>
);

const Home = () => {
  const [stats, setStats] = useState({
    total: 0,
    critical: 0,
    pr_auc: 0,
    fpr: 0
  });
  const [events, setEvents] = useState([]);

  useEffect(() => {
    axios.get('http://localhost:8000/api/stats')
      .then(res => setStats(res.data))
      .catch(err => console.error(err));

    const sse = new EventSource('http://localhost:8000/api/live-feed');
    sse.onmessage = (e) => {
      const newEvent = JSON.parse(e.data);
      setEvents(prev => [newEvent, ...prev].slice(0, 5)); // Keep last 5
    };
    return () => sse.close();
  }, []);

  return (
    <div className="space-y-6">
      <header className="mb-8 flex justify-between items-end">
        <div>
          <h1 className="text-3xl font-bold text-white">Dashboard Overview</h1>
          <p className="text-slate-400 mt-2">Real-time fraud and mule account detection metrics.</p>
        </div>
        <div className="flex items-center gap-2 text-green-500 bg-green-500/10 px-4 py-2 rounded-lg border border-green-500/20">
          <Radio size={16} className="animate-pulse" /> Live FIU Feed Connected
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard 
          title="Total Accounts Monitored" 
          value={stats.total} 
          icon={<Users size={28} />}
          color="blue"
        />
        <StatCard 
          title="Critical Risk Accounts" 
          value={stats.critical} 
          icon={<AlertTriangle size={28} />}
          color="red"
        />
        <StatCard 
          title="Model PR-AUC" 
          value={`${(stats.pr_auc * 100).toFixed(1)}%`} 
          icon={<Activity size={28} />}
          color="green"
        />
        <StatCard 
          title="False Positive Rate" 
          value={`${(stats.fpr * 100).toFixed(1)}%`} 
          icon={<Shield size={28} />}
          color="orange"
        />
      </div>
      
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 glass rounded-xl p-8 border-t-4 border-blue-500">
          <h2 className="text-2xl font-bold mb-4">Command Center Active</h2>
          <p className="text-slate-400 max-w-2xl">
            The AI Fraud Engine is combining Supervised Learning (XGBoost/LightGBM) with 
            Unsupervised Anomaly Detection (Isolation Forest) to detect zero-day mule activity.
            Check the <strong className="text-white">Mule Network</strong> graph for behavioral entity clustering.
          </p>
        </div>
        
        <div className="glass rounded-xl p-6">
          <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
            <Radio size={18} className="text-blue-400" /> Live Transaction Monitor
          </h3>
          <div className="space-y-3">
            {events.length === 0 && <p className="text-sm text-slate-500">Waiting for events...</p>}
            {events.map((ev, i) => (
              <div key={i} className={`p-3 rounded border text-sm flex justify-between items-center ${
                ev.status === 'HOLD' 
                  ? 'bg-orange-500/10 border-orange-500/20 text-orange-400' 
                  : 'bg-green-500/10 border-green-500/20 text-green-400'
              }`}>
                <div className="font-mono">{ev.id}</div>
                <div className="font-bold">${ev.amount}</div>
                <div className="text-xs px-2 py-1 rounded bg-slate-800/50">{ev.status === 'HOLD' ? 'HOLD FOR REVIEW' : 'ALLOW'}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Home;
