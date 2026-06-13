import React, { useState } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Sidebar from './components/Sidebar'
import Home from './pages/Home'
import RiskMonitor from './pages/RiskMonitor'
import Investigation from './pages/Investigation'
import ModelStats from './pages/ModelStats'
import NetworkGraph from './pages/NetworkGraph'
import AuditLog from './pages/AuditLog'
import { ToastProvider } from './components/Toast'

function App() {
  const [userRole, setUserRole] = useState("Analyst"); // Analyst, Manager, Admin

  return (
    <ToastProvider>
      <BrowserRouter>
        <div className="flex min-h-screen bg-[#0f172a] text-slate-100">
          <Sidebar userRole={userRole} setUserRole={setUserRole} />
          <main className="flex-1 ml-64 p-8 overflow-y-auto">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/monitor" element={<RiskMonitor />} />
              <Route path="/investigate/:id" element={<Investigation userRole={userRole} />} />
              <Route path="/model" element={<ModelStats />} />
              <Route path="/graph" element={<NetworkGraph />} />
              <Route path="/audit" element={<AuditLog />} />
            </Routes>
          </main>
        </div>
      </BrowserRouter>
    </ToastProvider>
  )
}

export default App
