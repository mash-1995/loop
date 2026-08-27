import React, { useState } from 'react';
import client from '../api/client';

export default function Ask() {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const suggestions = [
    'What are users saying about onboarding?',
    'Are there complaints about billing?',
    'What do customers want for mobile?',
  ];

  async function ask(q) {
    const query = (q ?? question).trim();
    if (!query) return;
    setBusy(true);
    setError('');
    setHistory((h) => [...h, { role: 'user', text: query }]);
    setQuestion('');
    try {
      const res = await client.post('/insights/ask', { question: query });
      setHistory((h) => [...h, { role: 'assistant', text: res.data.answer, sources: res.data.sources }]);
    } catch (err) {
      setError(err.response?.data?.error || 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Ask LOOP</h1>
        <p className="text-sm text-gray-500">Ask plain-English questions, get answers grounded in real feedback.</p>
      </div>

      <div className="flex-1 overflow-y-auto py-6 space-y-4">
        {history.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <button
                key={s}
                onClick={() => ask(s)}
                className="text-sm rounded-full border border-gray-300 px-3 py-1.5 hover:bg-gray-50"
              >
                {s}
              </button>
            ))}
          </div>
        )}
        {history.map((msg, i) => (
          <div key={i} className={msg.role === 'user' ? 'text-right' : 'text-left'}>
            <div
              className={`inline-block max-w-lg rounded-xl px-4 py-2 text-sm ${
                msg.role === 'user' ? 'bg-loop-500 text-white' : 'bg-white border border-gray-200 text-gray-800'
              }`}
            >
              {msg.text}
            </div>
            {msg.sources && msg.sources.length > 0 && (
              <div className="mt-2 text-left space-y-1">
                {msg.sources.map((s, idx) => (
                  <div key={s.id} className="text-xs text-gray-400 border-l-2 border-gray-200 pl-2">
                    [{idx + 1}] {s.content}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        {busy && <div className="text-sm text-gray-400">LOOP is thinking…</div>}
        {error && <div className="text-sm text-red-600">{error}</div>}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask();
        }}
        className="border-t border-gray-200 pt-4 flex gap-2"
      >
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask a question about your feedback…"
          className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm"
        />
        <button disabled={busy} className="rounded-lg bg-loop-500 text-white px-4 py-2 text-sm font-medium disabled:opacity-50">
          Ask
        </button>
      </form>
    </div>
  );
}
