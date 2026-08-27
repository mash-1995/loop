import React, { useEffect, useState } from 'react';
import client from '../api/client';

function daysAgoISO(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

export default function Reports() {
  const [reports, setReports] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [range, setRange] = useState({ periodStart: daysAgoISO(30), periodEnd: daysAgoISO(0) });
  const [error, setError] = useState('');

  function loadReports() {
    client
      .get('/reports')
      .then((res) => setReports(res.data.reports))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadReports();
  }, []);

  async function generate(e) {
    e.preventDefault();
    setGenerating(true);
    setError('');
    try {
      const res = await client.post('/reports', range);
      setReports((r) => [res.data.report, ...r]);
      setSelected(res.data.report);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not generate report.');
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-1 space-y-4">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Reports</h1>
          <p className="text-sm text-gray-500">Voice-of-Customer digests for leadership.</p>
        </div>

        <form onSubmit={generate} className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">From</label>
            <input
              type="date"
              value={range.periodStart}
              onChange={(e) => setRange((r) => ({ ...r, periodStart: e.target.value }))}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">To</label>
            <input
              type="date"
              value={range.periodEnd}
              onChange={(e) => setRange((r) => ({ ...r, periodEnd: e.target.value }))}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          {error && <div className="text-sm text-red-600">{error}</div>}
          <button disabled={generating} className="w-full rounded-lg bg-loop-500 text-white py-2 text-sm font-medium disabled:opacity-50">
            {generating ? 'Generating…' : 'Generate report'}
          </button>
        </form>

        <div className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100">
          {loading && <div className="p-4 text-sm text-gray-400">Loading…</div>}
          {!loading && reports.length === 0 && <div className="p-4 text-sm text-gray-400">No reports yet.</div>}
          {reports.map((r) => (
            <button
              key={r._id}
              onClick={() => setSelected(r)}
              className={`w-full text-left px-4 py-3 text-sm hover:bg-gray-50 ${selected?._id === r._id ? 'bg-gray-50' : ''}`}
            >
              <div className="font-medium text-gray-800">{r.title}</div>
              <div className="text-xs text-gray-400">{new Date(r.createdAt).toLocaleDateString()}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="lg:col-span-2">
        {!selected ? (
          <div className="h-full flex items-center justify-center text-gray-400 text-sm border border-dashed border-gray-300 rounded-xl p-12">
            Select or generate a report to view it here.
          </div>
        ) : (
          <ReportView report={selected} />
        )}
      </div>
    </div>
  );
}

function ReportView({ report }) {
  const { stats, narrative } = report.contentJson;
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-6" id="report-print">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">{report.title}</h2>
        <p className="text-xs text-gray-400">
          {new Date(report.periodStart).toLocaleDateString()} – {new Date(report.periodEnd).toLocaleDateString()}
        </p>
      </div>

      <section>
        <h3 className="text-sm font-semibold text-gray-700 mb-1">Executive summary</h3>
        <p className="text-sm text-gray-600">{narrative.summary}</p>
      </section>

      <div className="grid grid-cols-3 gap-3 text-center">
        <div className="bg-gray-50 rounded-lg py-3">
          <div className="text-xl font-bold">{stats.totalItems}</div>
          <div className="text-xs text-gray-400">items analyzed</div>
        </div>
        <div className="bg-gray-50 rounded-lg py-3">
          <div className="text-xl font-bold text-red-600">{stats.negativePct}%</div>
          <div className="text-xs text-gray-400">negative</div>
        </div>
        <div className="bg-gray-50 rounded-lg py-3">
          <div className="text-xl font-bold">{stats.topThemes.length}</div>
          <div className="text-xs text-gray-400">top themes</div>
        </div>
      </div>

      <section>
        <h3 className="text-sm font-semibold text-gray-700 mb-1">Top themes</h3>
        <p className="text-sm text-gray-600 mb-2">{narrative.topThemesNarrative}</p>
        <ul className="text-sm text-gray-600 list-disc list-inside">
          {stats.topThemes.map((t) => (
            <li key={t.name}>
              {t.name} — {t.count} items
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 className="text-sm font-semibold text-gray-700 mb-1">Sentiment</h3>
        <p className="text-sm text-gray-600">{narrative.sentimentNarrative}</p>
      </section>

      <section>
        <h3 className="text-sm font-semibold text-gray-700 mb-1">Notable quotes</h3>
        <ul className="text-sm text-gray-600 space-y-1 italic">
          {stats.sampleQuotes.map((q, i) => (
            <li key={i}>"{q}"</li>
          ))}
        </ul>
      </section>

      <section>
        <h3 className="text-sm font-semibold text-gray-700 mb-1">Recommended actions</h3>
        <ol className="text-sm text-gray-600 list-decimal list-inside space-y-1">
          {narrative.recommendedActions.map((a, i) => (
            <li key={i}>{a}</li>
          ))}
        </ol>
      </section>

      <button onClick={() => window.print()} className="text-sm rounded-lg border border-gray-300 px-4 py-2 hover:bg-gray-50">
        Export / Print
      </button>
    </div>
  );
}
