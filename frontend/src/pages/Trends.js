import React, { useEffect, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer } from 'recharts';
import client from '../api/client';

export default function Trends() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedTheme, setSelectedTheme] = useState(null);
  const [themeItems, setThemeItems] = useState([]);

  useEffect(() => {
    client
      .get('/themes/trends?days=30')
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, []);

  async function drillInto(theme) {
    setSelectedTheme(theme);
    const res = await client.get('/feedback', { params: { themeId: theme.themeId, pageSize: 10 } });
    setThemeItems(res.data.items);
  }

  if (loading) return <div className="text-gray-400">Loading trends…</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Trends</h1>
        <p className="text-sm text-gray-500">Which themes are growing, so you can react early.</p>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-gray-700 mb-4">Overall volume (30 days)</h2>
        {data.dailyVolume.length === 0 ? (
          <div className="text-sm text-gray-400 py-8 text-center">No data yet.</div>
        ) : (
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={data.dailyVolume}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
              <Tooltip />
              <Line type="monotone" dataKey="count" stroke="#6C5CE7" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-gray-100">
            <h2 className="text-sm font-semibold text-gray-700">Themes (current vs previous 30 days)</h2>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2">Theme</th>
                <th className="text-right px-4 py-2">This period</th>
                <th className="text-right px-4 py-2">Change</th>
              </tr>
            </thead>
            <tbody>
              {data.trends.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-4 py-6 text-center text-gray-400">
                    No themes yet.
                  </td>
                </tr>
              )}
              {data.trends.map((t) => (
                <tr
                  key={t.themeId}
                  className="border-t border-gray-100 hover:bg-gray-50 cursor-pointer"
                  onClick={() => drillInto(t)}
                >
                  <td className="px-4 py-2">
                    <span className="inline-block h-2 w-2 rounded-full mr-2" style={{ background: t.color }} />
                    {t.name}
                    {t.spiking && (
                      <span className="ml-2 text-xs font-medium text-red-600 bg-red-50 rounded-full px-2 py-0.5">
                        spiking
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-right font-medium">{t.current}</td>
                  <td className={`px-4 py-2 text-right ${t.pctChange >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                    {t.pctChange > 0 ? '+' : ''}
                    {t.pctChange}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
          <h2 className="text-sm font-semibold text-gray-700 mb-3">
            {selectedTheme ? `Feedback for "${selectedTheme.name}"` : 'Click a theme to drill in'}
          </h2>
          {!selectedTheme && <div className="text-sm text-gray-400 py-8 text-center">No theme selected.</div>}
          {selectedTheme && themeItems.length === 0 && (
            <div className="text-sm text-gray-400 py-8 text-center">No items found.</div>
          )}
          <ul className="space-y-3">
            {themeItems.map((it) => (
              <li key={it._id} className="text-sm border-b border-gray-100 pb-2">
                <div className="text-gray-800">{it.content}</div>
                <div className="text-xs text-gray-400 mt-1">
                  {it.channel} · {it.sentiment}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
