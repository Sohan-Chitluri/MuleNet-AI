import React from 'react';
import { NavLink } from 'react-router-dom';
import { LayoutDashboard, ShieldAlert, Activity, Network, UserCircle, ClipboardList } from 'lucide-react';

const Sidebar = ({ userRole, setUserRole }) => {
  const links = [
    { to: '/', label: 'Dashboard', icon: <LayoutDashboard size={20} /> },
    { to: '/monitor', label: 'Risk Monitor', icon: <ShieldAlert size={20} /> },
    { to: '/graph', label: 'Mule Network', icon: <Network size={20} /> },
    { to: '/model', label: 'AI Health', icon: <Activity size={20} /> },
    { to: '/audit', label: 'Audit Log', icon: <ClipboardList size={20} /> },
  ];

  return (
    <div className="w-64 h-screen bg-[#1e293b] border-r border-slate-700 fixed flex flex-col justify-between">
      <div>
        <div className="p-6">
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <ShieldAlert className="text-blue-500" />
            MuleDetect AI
          </h1>
        </div>

        <nav className="mt-6">
          <ul className="space-y-2 px-4">
            {links.map((link) => (
              <li key={link.to}>
                <NavLink
                  to={link.to}
                  end={link.to === '/'}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-lg'
                        : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                    }`
                  }
                >
                  {link.icon}
                  <span className="font-medium">{link.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="p-4 border-t border-slate-700 space-y-4">
        <div className="bg-slate-800 p-3 rounded-lg border border-slate-700">
          <label className="text-xs text-slate-400 block mb-1 flex items-center gap-1">
            <UserCircle size={14} /> Active Role (Demo)
          </label>
          <select
            value={userRole}
            onChange={e => setUserRole(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 text-white text-sm rounded p-1"
          >
            <option value="Analyst">Fraud Analyst</option>
            <option value="Manager">Manager</option>
            <option value="Admin">Admin</option>
          </select>
        </div>

        <div className="flex items-center gap-3 px-2">
          <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
          <span className="text-sm text-slate-400">FIU Compliant Feed</span>
        </div>
      </div>
    </div>
  );
};

export default Sidebar;
