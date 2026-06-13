import React, { useEffect, useState, useRef } from 'react';
import axios from 'axios';
import { Target, CheckCircle2, Cpu, ShieldCheck, RefreshCw, Play, Loader2, CheckCheck, AlertCircle } from 'lucide-react';
import { useToast } from '../components/Toast';

const StatBox = ({ label, value, description, borderColor = '#3b82f6' }) => (
  <div className="glass p-6 rounded-xl border-l-4" style={{ borderColor }}>
    <h4 className="text-slate-400 text-sm font-medium mb-2">{label}</h4>
    <div className="text-3xl font-bold text-white mb-1">{value}</div>
    <p className="text-xs text-slate-500">{description}</p>
  </div>
);

const STATE_UI = {
  idle:    { icon: <Play size={16} />,          label: 'Train Model',       classes: 'bg-blue-600 hover:bg-blue-500' },
  running: { icon: <Loader2 size={16} className="animate-spin" />, label: 'Training...', classes: 'bg-slate-700 cursor-not-allowed' },
  done:    { icon: <CheckCheck size={16} />,    label: 'Re-train Model',    classes: 'bg-green-700 hover:bg-green-600' },
  error:   { icon: <AlertCircle size={16} />,   label: 'Retry Training',    classes: 'bg-red-700 hover:bg-red-600' },
};

const ModelStats = () => {
  const toast = useToast();
  const [metrics, setMetrics] = useState(null);
  const [trainStatus, setTrainStatus] = useState({ state: 'idle', progress: '', error: null });
  const pollRef = useRef(null);

  const fetchMetrics = () => {
    axios.get('http://localhost:8000/api/models/metrics')
      .then(res => setMetrics(res.data))
      .catch(err => console.error(err));
  };

  const fetchTrainStatus = () => {
    axios.get('http://localhost:8000/api/train/status')
      .then(res => {
        const s = res.data;
        setTrainStatus(s);
        if (s.state === 'done') {
          fetchMetrics();
          clearInterval(pollRef.current);
          toast('Model training complete! Metrics updated.', 'success');
        } else if (s.state === 'error') {
          clearInterval(pollRef.current);
          toast(`Training failed: ${s.error || 'Unknown error'}`, 'error', 6000);
        }
      })
      .catch(() => clearInterval(pollRef.current));
  };

  useEffect(() => {
    fetchMetrics();
    fetchTrainStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTrain = async () => {
    if (trainStatus.state === 'running') return;
    try {
      await axios.post('http://localhost:8000/api/train');
      toast('Training pipeline started. This takes a few minutes…', 'info', 5000);
      // Reset local state immediately
      setTrainStatus({ state: 'running', progress: 'Initializing...', error: null });
      // Start polling
      pollRef.current = setInterval(fetchTrainStatus, 3000);
    } catch {
      toast('Failed to start training. Is the backend running?', 'error');
    }
  };

  // Clean up polling on unmount
  useEffect(() => () => clearInterval(pollRef.current), []);

  const stateUI = STATE_UI[trainStatus.state] || STATE_UI.idle;

  const cm = metrics?.confusion_matrix || [[0, 0], [0, 0]];

  return (
    <div className="space-y-6 pb-20">
      <header className="mb-8 flex justify-between items-end">
        <div>
          <h1 className="text-3xl font-bold text-white">AI Health &amp; Model Monitoring</h1>
          <p className="text-slate-400 mt-2">Metrics for the active fused Supervised / Unsupervised fraud engine.</p>
        </div>
        <button
          onClick={handleTrain}
          disabled={trainStatus.state === 'running'}
          className={`flex items-center gap-2 text-white font-medium px-5 py-2.5 rounded-lg transition-colors text-sm ${stateUI.classes}`}
        >
          {stateUI.icon}
          {stateUI.label}
        </button>
      </header>

      {/* Training progress bar */}
      {trainStatus.state === 'running' && (
        <div className="glass rounded-xl p-5 border border-blue-500/30 flex items-center gap-4">
          <Loader2 size={22} className="animate-spin text-blue-400 shrink-0" />
          <div className="flex-1">
            <div className="text-sm text-white font-medium mb-1">Training in progress…</div>
            <div className="text-xs text-slate-400">{trainStatus.progress || 'Initializing pipeline...'}</div>
            <div className="mt-3 h-1.5 bg-slate-700 rounded-full overflow-hidden">
              <div className="h-full bg-blue-500 rounded-full animate-pulse" style={{ width: '60%' }} />
            </div>
          </div>
        </div>
      )}

      {trainStatus.state === 'error' && (
        <div className="glass rounded-xl p-4 border border-red-500/30 flex items-center gap-3 text-red-400">
          <AlertCircle size={18} />
          <span className="text-sm">Training error: {trainStatus.error}</span>
        </div>
      )}

      {!metrics?.model_name ? (
        <div className="text-center py-20 text-slate-400 flex flex-col items-center gap-4">
          <RefreshCw size={32} className="text-blue-400 opacity-40" />
          <p>No model metrics yet.</p>
          <p className="text-xs text-slate-600">Click "Train Model" above to start the pipeline.</p>
        </div>
      ) : (
        <>
          <div className="glass rounded-xl p-6 mb-8 flex items-center gap-6 border border-slate-700">
            <div className="p-4 bg-purple-500/20 rounded-xl text-purple-400">
              <Cpu size={40} />
            </div>
            <div className="flex-1">
              <h2 className="text-2xl font-bold text-white">Active Fusion Engine ({metrics.model_version})</h2>
              <p className="text-slate-400 text-sm mt-1">
                Supervised: <strong>{metrics.model_name}</strong> (Mule Behavior Profiling)<br />
                Unsupervised: <strong>Isolation Forest</strong> (Zero-Day Anomaly Detection)
              </p>
            </div>
            <div className="text-right">
              <div className="text-sm text-slate-400 mb-1">Last Trained</div>
              <div className="text-white font-medium">{new Date(metrics.trained_at).toLocaleString()}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <StatBox
              label="PR-AUC Score"
              value={`${(metrics.pr_auc * 100).toFixed(2)}%`}
              description="Area under Precision-Recall curve. Crucial for highly imbalanced fraud data."
              borderColor="#10b981"
            />
            <StatBox
              label="Fraud Recall"
              value={`${(metrics.recall * 100).toFixed(2)}%`}
              description="Percentage of actual fraud correctly flagged by the system."
              borderColor="#f59e0b"
            />
            <StatBox
              label="Precision"
              value={`${(metrics.precision * 100).toFixed(2)}%`}
              description="Accuracy of our fraud alerts (minimizes alert fatigue)."
              borderColor="#3b82f6"
            />
            <StatBox
              label="False Positive Rate"
              value={`${(metrics.false_positive_rate * 100).toFixed(2)}%`}
              description="Normal accounts incorrectly flagged."
              borderColor="#ef4444"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
            <div className="glass p-6 rounded-xl">
              <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
                <CheckCircle2 className="text-green-400" /> Confusion Matrix
              </h3>
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-slate-800 p-4 rounded-lg text-center border border-slate-700">
                  <div className="text-sm text-slate-400 mb-1">True Negatives</div>
                  <div className="text-2xl font-bold text-white">{cm[0][0]}</div>
                  <div className="text-xs text-slate-500">Correctly identified as Normal</div>
                </div>
                <div className="bg-slate-800 p-4 rounded-lg text-center border border-slate-700">
                  <div className="text-sm text-slate-400 mb-1">False Positives</div>
                  <div className="text-2xl font-bold text-orange-400">{cm[0][1]}</div>
                  <div className="text-xs text-slate-500">Normal flagged as Fraud</div>
                </div>
                <div className="bg-slate-800 p-4 rounded-lg text-center border border-slate-700">
                  <div className="text-sm text-slate-400 mb-1">False Negatives</div>
                  <div className="text-2xl font-bold text-red-400">{cm[1][0]}</div>
                  <div className="text-xs text-slate-500">Fraud missed by model</div>
                </div>
                <div className="bg-slate-800 p-4 rounded-lg text-center border border-slate-700">
                  <div className="text-sm text-slate-400 mb-1">True Positives</div>
                  <div className="text-2xl font-bold text-green-400">{cm[1][1]}</div>
                  <div className="text-xs text-slate-500">Correctly identified as Fraud</div>
                </div>
              </div>
            </div>

            <div className="glass p-6 rounded-xl flex flex-col justify-center border border-blue-500/20">
              <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                <ShieldCheck className="text-blue-400" /> Why PR-AUC over ROC-AUC?
              </h3>
              <div className="text-slate-300 text-sm space-y-4 leading-relaxed">
                <p>
                  In banking fraud detection, datasets are extremely imbalanced (e.g., 99% normal, 1% fraud).
                  A model that predicts <em>everyone</em> as normal achieves 99% Accuracy and a deceivingly high ROC-AUC.
                </p>
                <p>
                  <strong>Precision-Recall AUC (PR-AUC)</strong> focuses strictly on the minority class (fraud).
                  A high PR-AUC proves the engine is actually detecting real mule accounts without drowning analysts in false positives.
                </p>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default ModelStats;
