import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Signup() {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', workspaceName: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await signup(form);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || 'Signup failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2 mb-8 justify-center">
          <div className="h-8 w-8 rounded-lg bg-loop-500 flex items-center justify-center text-white font-semibold text-sm">L</div>
          <div className="font-semibold text-lg text-gray-900">LOOP</div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-8">
          <h1 className="text-lg font-semibold text-gray-900 mb-1">Create your workspace</h1>
          <p className="text-sm text-gray-500 mb-6">You'll be the workspace Admin.</p>

          <form onSubmit={onSubmit} className="space-y-4">
            {[
              { key: 'workspaceName', label: 'Company / workspace name', type: 'text' },
              { key: 'name', label: 'Your name', type: 'text' },
              { key: 'email', label: 'Email', type: 'email' },
              { key: 'password', label: 'Password (8+ chars)', type: 'password' },
            ].map((f) => (
              <div key={f.key}>
                <label className="block text-sm font-medium text-gray-700 mb-1">{f.label}</label>
                <input
                  type={f.type}
                  value={form[f.key]}
                  onChange={(e) => update(f.key, e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-loop-500 focus:border-transparent"
                  required
                />
              </div>
            ))}
            {error && <div className="text-sm text-red-600">{error}</div>}
            <button
              disabled={busy}
              className="w-full rounded-lg bg-loop-500 text-white py-2 text-sm font-medium hover:bg-loop-400 transition disabled:opacity-50"
            >
              {busy ? 'Creating…' : 'Create workspace'}
            </button>
          </form>

          <p className="text-sm text-gray-600 mt-6 text-center">
            Already have an account?{' '}
            <Link to="/login" className="text-loop-500 font-medium">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
