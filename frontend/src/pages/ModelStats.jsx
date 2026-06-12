import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Target, CheckCircle2, TrendingUp, Cpu, ShieldCheck, RefreshCw } from 'lucide-react';

const StatBox = ({ label, value, description, color = "blue" }) => (
  <div className="glass p-6 rounded-xl border-l-4" style={{ borderColor: `var(--${color})` }}>
    <h4 className="text-slate-400 text-sm font-medium mb-2">{label}</h4>
    <div className="text-3xl font-bold text-white mb-1">{value}</div>
    <p className="text-xs text-slate-500">{description}</p>
  </div>
);

const ModelStats = () => {
  const [metrics, setMetrics] = useState(null);

  useEffect(() => {
    axios.get('http://localhost:8000/api/models/metrics')
      .then(res => setMetrics(res.data))
      .catch(err => console.error(err));
  }, []);

  if (!metrics || !metrics.model_name) return (
    <div className="text-center py-20 text-slate-400 flex flex-col items-center gap-4">
      <RefreshCw size={32} className="animate-spin text-blue-400" />
      <p>No model metrics yet. Trigger training first via the API.</p>
      <p className="text-xs text-slate-600">POST /api/train to start the pipeline.</p>
    </div>
  );

  const cm = metrics.confusion_matrix || [[0, 0], [0, 0]];

  return (
    <div className="space-y-6 pb-20">
      <header className="mb-8">
        <h1 className="text-3xl font-bold text-white">AI Health & Model Monitoring</h1>
        <p className="text-slate-400 mt-2">Metrics for the active fused Supervised/Unsupervised fraud engine.</p>
      </header>

      <div className="glass rounded-xl p-6 mb-8 flex items-center gap-6 border border-slate-700">
        <div className="p-4 bg-purple-500/20 rounded-xl text-purple-400">
          <Cpu size={40} />
        </div>
        <div className="flex-1">
          <h2 className="text-2xl font-bold text-white">Active Fusion Engine ({metrics.model_version})</h2>
          <p className="text-slate-400 text-sm mt-1">
            Supervised: <strong>{metrics.model_name}</strong> (Mule Behavior Profiling)<br/>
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
          color="success"
        />
        <StatBox 
          label="Fraud Recall" 
          value={`${(metrics.recall * 100).toFixed(2)}%`}
          description="Percentage of actual fraud correctly flagged by the system."
          color="warning"
        />
        <StatBox 
          label="Precision" 
          value={`${(metrics.precision * 100).toFixed(2)}%`}
          description="Accuracy of our fraud alerts (minimizes alert fatigue)."
          color="blue"
        />
        <StatBox 
          label="False Positive Rate" 
          value={`${(metrics.false_positive_rate * 100).toFixed(2)}%`}
          description="Normal accounts incorrectly flagged."
          color="danger"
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
              <strong>Precision-Recall AUC (PR-AUC)</strong> focuses strictly on the minority class (fraud). A high PR-AUC proves the engine is actually detecting real mule accounts without drowning analysts in false positives.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ModelStats;
