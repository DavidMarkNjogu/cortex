'use client';

import { useState, useEffect } from 'react';

interface LogEntry {
  id: string;
  timestamp: string;
  level: string;
  source: string;
  action: string;
  detail: string | null;
  tokens: number | null;
}

export function LogsTab() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    fetch('/api/logs').then(r => r.json()).then(d => {
      if (d.ok) setLogs(d.logs);
    }).catch(() => {});
  }, []);

  const formatTime = (ts: string) => {
    const d = new Date(ts);
    return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  };

  const filtered = filter === 'all' ? logs : logs.filter(l => l.level === filter);

  return (
    <div>
      <div className="toolbar">
        <span className="section-header">LOGS</span>
        <div className="toolbar-right">
          <select
            className="select"
            value={filter}
            onChange={e => setFilter(e.target.value)}
            style={{ minWidth: 80 }}
          >
            <option value="all">all</option>
            <option value="ok">ok</option>
            <option value="fail">fail</option>
            <option value="warn">warn</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div style={{
          fontFamily: 'var(--mono)', fontSize: '12px', color: 'var(--ink-quiet)',
          padding: 'var(--sp-3)'
        }}>
          no logs yet — they appear as you use the toolkit
        </div>
      ) : (
        <div className="key-list">
          {filtered.map(l => (
            <div key={l.id} className="log-row">
              <span className="log-time">{formatTime(l.timestamp)}</span>
              <span className="log-level" data-level={l.level}>{l.level}</span>
              <span className="log-source">{l.source}</span>
              <span className="log-detail">
                {l.action}{l.detail ? ` — ${l.detail}` : ''}
                {l.tokens ? ` ${l.tokens} tokens` : ''}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
