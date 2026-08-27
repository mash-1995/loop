import React, { useEffect, useState } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, LineChart, Line } from 'recharts';
import client from '../api/client';
import StatCard from '../components/StatCard';

const SENTIMENT_COLORS = { POS: '#10B981', NEU: '#9CA3AF', NEG: '#EF4444', UNCLASSIFIED: '#F59E0B' };

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [trends, setTrends] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([client.get('/themes/dashboard-stats'), client.get('/themes/trends?days=30')])
      .then(([s, t]) => {
        setStats(s.data);
        setTrends(t.data);
      })
      .catch(() => setError('Could not load dashboard data.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="text-gray-400">Loading dashboard…</div>;
  if (error) return <div className="text-red-600">{error}</div>;

  const sentimentData = Object.entries(stats.sentimentBreakdown)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => ({ name: k, value: v }));

  const topThemes = (trends?.trends || []).slice(0, 6);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Dashboard</h1>
        <p className="text-sm text-gray-500">The shape of your feedback, at a glance.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Total feedback" value={stats.totalItems} />
        <StatCard label="New this week" value={stats.newThisWeek} />
        <StatCard label="% negative" value={`${stats.negativePct}%`} sub="of all feedback" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-gray-700 mb-4">Sentiment breakdown</h2>
          {sentimentData.length === 0 ? (
            <EmptyState text="No classified feedback yet." />
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={sentimentData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                  {sentimentData.map((entry) => (
                    <Cell key={entry.name} fill={SENTIMENT_COLORS[entry.name]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm lg:col-span-2">
          <h2 className="text-sm font-semibold text-gray-700 mb-4">Volume over time (30 days)</h2>
          {(trends?.dailyVolume || []).length === 0 ? (
            <EmptyState text="No feedback in the last 30 days." />
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={trends.dailyVolume}>
                <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Line type="monotone" dataKey="count" stroke="#6C5CE7" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-gray-700 mb-4">Top themes</h2>
        {topThemes.length === 0 ? (
          <EmptyState text="No themes yet — ingest some feedback to see them appear." />
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={topThemes} layout="vertical" margin={{ left: 40 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} />
              <YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="current" fill="#6C5CE7" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

function EmptyState({ text }) {
  return <div className="h-[200px] flex items-center justify-center text-sm text-gray-400">{text}</div>;
}
