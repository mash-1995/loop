import React, { useEffect, useState, useCallback } from 'react';
import client from '../api/client';
import Badge from '../components/Badge';
import { useAuth } from '../context/AuthContext';

const CHANNELS = ['support_ticket', 'app_store_review', 'nps_survey', 'sales_call_note', 'community_post', 'manual'];

export default function Inbox() {
  const { user } = useAuth();
  const canEdit = user.role === 'ADMIN' || user.role === 'ANALYST';

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [filters, setFilters] = useState({ q: '', channel: '', sentiment: '', status: '' });
  const [showForm, setShowForm] = useState(false);
  const [formError, setFormError] = useState('');
  const [newItem, setNewItem] = useState({ content: '', channel: 'manual', customerLabel: '' });
  const [csvBusy, setCsvBusy] = useState(false);
  const [csvResult, setCsvResult] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    const params = { page, pageSize: 15 };
    Object.entries(filters).forEach(([k, v]) => {
      if (v) params[k] = v;
    });
    client
      .get('/feedback', { params })
      .then((res) => {
        setItems(res.data.items);
        setTotal(res.data.total);
        setTotalPages(res.data.totalPages);
      })
      .finally(() => setLoading(false));
  }, [page, filters]);

  useEffect(() => {
    load();
  }, [load]);

  function updateFilter(key, value) {
    setPage(1);
    setFilters((f) => ({ ...f, [key]: value }));
  }

  async function submitNew(e) {
    e.preventDefault();
    setFormError('');
    try {
      await client.post('/feedback', newItem);
      setNewItem({ content: '', channel: 'manual', customerLabel: '' });
      setShowForm(false);
      load();
    } catch (err) {
      setFormError(err.response?.data?.error || 'Could not add feedback.');
    }
  }

  async function uploadCsv(e) {
    const file = e.target.files[0];
    if (!file) return;
    setCsvBusy(true);
    setCsvResult(null);
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await client.post('/feedback/csv', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setCsvResult(res.data);
      load();
    } catch (err) {
      setCsvResult({ error: err.response?.data?.error || 'Upload failed.' });
    } finally {
      setCsvBusy(false);
      e.target.value = '';
    }
  }

  async function simulateChannel(channel) {
    await client.post(`/feedback/simulate/${channel}`);
    load();
  }

  async function setStatus(id, status) {
    setItems((prev) => prev.map((it) => (it._id === id ? { ...it, status } : it)));
    await client.patch(`/feedback/${id}/status`, { status });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Inbox</h1>
          <p className="text-sm text-gray-500">{total} feedback items</p>
        </div>
        {canEdit && (
          <div className="flex gap-2">
            <label className="cursor-pointer rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium hover:bg-gray-50">
              {csvBusy ? 'Uploading…' : 'Upload CSV'}
              <input type="file" accept=".csv" className="hidden" onChange={uploadCsv} disabled={csvBusy} />
            </label>
            <button
              onClick={() => setShowForm((s) => !s)}
              className="rounded-lg bg-loop-500 text-white px-4 py-2 text-sm font-medium hover:bg-loop-400"
            >
              + Add feedback
            </button>
          </div>
        )}
      </div>

      {csvResult && (
        <div className={`text-sm rounded-lg px-4 py-2 ${csvResult.error ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>
          {csvResult.error || `Imported ${csvResult.imported}, failed ${csvResult.failed}.`}
        </div>
      )}

      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <span className="text-xs text-gray-400 self-center">Simulate a channel:</span>
          {['support_ticket', 'app_store_review', 'community_post'].map((c) => (
            <button
              key={c}
              onClick={() => simulateChannel(c)}
              className="text-xs rounded-full border border-gray-300 px-3 py-1 hover:bg-gray-50"
            >
              {c.replace('_', ' ')}
            </button>
          ))}
        </div>
      )}

      {showForm && (
        <form onSubmit={submitNew} className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
          <textarea
            required
            placeholder="Feedback content…"
            value={newItem.content}
            onChange={(e) => setNewItem((f) => ({ ...f, content: e.target.value }))}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            rows={3}
          />
          <div className="flex gap-3">
            <select
              value={newItem.channel}
              onChange={(e) => setNewItem((f) => ({ ...f, channel: e.target.value }))}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
            >
              {CHANNELS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              placeholder="Customer label (optional)"
              value={newItem.customerLabel}
              onChange={(e) => setNewItem((f) => ({ ...f, customerLabel: e.target.value }))}
              className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          {formError && <div className="text-sm text-red-600">{formError}</div>}
          <button className="rounded-lg bg-loop-500 text-white px-4 py-2 text-sm font-medium">Submit</button>
        </form>
      )}

      <div className="flex flex-wrap gap-2">
        <input
          placeholder="Search feedback…"
          value={filters.q}
          onChange={(e) => updateFilter('q', e.target.value)}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm w-56"
        />
        <select value={filters.channel} onChange={(e) => updateFilter('channel', e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
          <option value="">All channels</option>
          {CHANNELS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select value={filters.sentiment} onChange={(e) => updateFilter('sentiment', e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
          <option value="">All sentiment</option>
          <option value="POS">Positive</option>
          <option value="NEU">Neutral</option>
          <option value="NEG">Negative</option>
          <option value="UNCLASSIFIED">Unclassified</option>
        </select>
        <select value={filters.status} onChange={(e) => updateFilter('status', e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
          <option value="">All status</option>
          <option value="NEW">New</option>
          <option value="REVIEWED">Reviewed</option>
          <option value="ACTIONED">Actioned</option>
        </select>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-gray-400 text-sm">Loading…</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-gray-400 text-sm">No feedback matches your filters.</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2">Content</th>
                <th className="text-left px-4 py-2">Channel</th>
                <th className="text-left px-4 py-2">Sentiment</th>
                <th className="text-left px-4 py-2">Themes</th>
                <th className="text-left px-4 py-2">Status</th>
                <th className="text-left px-4 py-2">Date</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <tr key={it._id} className="border-t border-gray-100 hover:bg-gray-50">
                  <td className="px-4 py-2 max-w-xs truncate" title={it.content}>
                    {it.content}
                  </td>
                  <td className="px-4 py-2 text-gray-500">{it.channel.replace('_', ' ')}</td>
                  <td className="px-4 py-2">
                    <Badge value={it.sentiment} />
                  </td>
                  <td className="px-4 py-2 text-gray-500">
                    {(it.themes || []).map((t) => t.themeId?.name).filter(Boolean).join(', ') || '—'}
                  </td>
                  <td className="px-4 py-2">
                    {canEdit ? (
                      <select
                        value={it.status}
                        onChange={(e) => setStatus(it._id, e.target.value)}
                        className="text-xs rounded border border-gray-300 px-1 py-0.5"
                      >
                        <option value="NEW">NEW</option>
                        <option value="REVIEWED">REVIEWED</option>
                        <option value="ACTIONED">ACTIONED</option>
                      </select>
                    ) : (
                      <Badge value={it.status} />
                    )}
                  </td>
                  <td className="px-4 py-2 text-gray-400 text-xs whitespace-nowrap">
                    {new Date(it.createdAt).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="disabled:opacity-30">
            ← Prev
          </button>
          <span className="text-gray-500">
            Page {page} of {totalPages}
          </span>
          <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="disabled:opacity-30">
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
