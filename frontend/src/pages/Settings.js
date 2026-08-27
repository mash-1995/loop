import React, { useEffect, useState } from 'react';
import client from '../api/client';

export default function Settings() {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'ANALYST' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function load() {
    client
      .get('/workspace/members')
      .then((res) => setMembers(res.data.members))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  async function addMember(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await client.post('/workspace/members', form);
      setForm({ name: '', email: '', password: '', role: 'ANALYST' });
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not add member.');
    } finally {
      setBusy(false);
    }
  }

  async function changeRole(id, role) {
    setMembers((m) => m.map((u) => (u._id === id ? { ...u, role } : u)));
    await client.patch(`/workspace/members/${id}/role`, { role });
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Settings</h1>
        <p className="text-sm text-gray-500">Manage your workspace's team and roles. Admin only.</p>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-100 text-sm font-semibold text-gray-700">Team members</div>
        {loading ? (
          <div className="p-4 text-sm text-gray-400">Loading…</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2">Name</th>
                <th className="text-left px-4 py-2">Email</th>
                <th className="text-left px-4 py-2">Role</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m._id} className="border-t border-gray-100">
                  <td className="px-4 py-2">{m.name}</td>
                  <td className="px-4 py-2 text-gray-500">{m.email}</td>
                  <td className="px-4 py-2">
                    <select
                      value={m.role}
                      onChange={(e) => changeRole(m._id, e.target.value)}
                      className="text-xs rounded border border-gray-300 px-1 py-0.5"
                    >
                      <option value="ADMIN">ADMIN</option>
                      <option value="ANALYST">ANALYST</option>
                      <option value="VIEWER">VIEWER</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <form onSubmit={addMember} className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
        <div className="text-sm font-semibold text-gray-700">Add teammate</div>
        <div className="grid grid-cols-2 gap-3">
          <input
            placeholder="Name"
            required
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
          <input
            placeholder="Email"
            type="email"
            required
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
          <input
            placeholder="Temporary password"
            type="password"
            required
            value={form.password}
            onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
          <select
            value={form.role}
            onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
          >
            <option value="ADMIN">ADMIN</option>
            <option value="ANALYST">ANALYST</option>
            <option value="VIEWER">VIEWER</option>
          </select>
        </div>
        {error && <div className="text-sm text-red-600">{error}</div>}
        <button disabled={busy} className="rounded-lg bg-loop-500 text-white px-4 py-2 text-sm font-medium disabled:opacity-50">
          Add member
        </button>
      </form>
    </div>
  );
}
