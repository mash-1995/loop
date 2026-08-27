import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const links = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/inbox', label: 'Inbox' },
  { to: '/trends', label: 'Trends' },
  { to: '/ask', label: 'Ask LOOP' },
  { to: '/reports', label: 'Reports' },
  { to: '/settings', label: 'Settings' },
];

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="w-60 shrink-0 bg-white border-r border-gray-200 flex flex-col h-screen sticky top-0">
      <div className="px-5 py-6">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-loop-500 flex items-center justify-center text-white font-semibold text-sm">L</div>
          <div>
            <div className="font-semibold leading-tight text-gray-900">LOOP</div>
            <div className="text-xs text-gray-400 leading-tight">{user?.workspaceName}</div>
          </div>
        </div>
      </div>
      <nav className="flex-1 px-3 space-y-1">
        {links.map((l) => (
          <NavLink
            key={l.to}
            to={l.to}
            className={({ isActive }) =>
              `block rounded-lg px-3 py-2 text-sm font-medium transition ${
                isActive ? 'bg-loop-500/10 text-loop-500' : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
              }`
            }
          >
            {l.label}
          </NavLink>
        ))}
      </nav>
      <div className="px-4 py-4 border-t border-gray-100">
        <div className="text-sm font-medium text-gray-900">{user?.name}</div>
        <div className="text-xs text-gray-400 mb-3">{user?.role}</div>
        <button
          onClick={() => {
            logout();
            navigate('/login');
          }}
          className="text-xs text-gray-400 hover:text-gray-700"
        >
          Sign out
        </button>
      </div>
    </div>
  );
}
