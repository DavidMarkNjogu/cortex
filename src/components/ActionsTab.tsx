'use client';

import { useState, useEffect } from 'react';

export function ActionsTab() {
  const [actions, setActions] = useState<any[]>([]);

  const fetchActions = () => {
    fetch('/api/actions').then(r => r.json()).then(d => {
      if (d.ok) setActions(d.actions);
    }).catch(() => {});
  };

  useEffect(() => {
    fetchActions();
    const t = setInterval(fetchActions, 5000);
    return () => clearInterval(t);
  }, []);

  const triggerTest = async () => {
    await fetch('/api/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'TEST_ACTION', payload: { message: 'hello world' }, risk: 'RISKY' })
    });
    fetchActions();
  };

  const pending = actions.filter(a => a.status === 'PROPOSED');
  const recent = actions.filter(a => a.status !== 'PROPOSED');

  return (
    <div>
      <div className="toolbar">
        <span className="section-header">PENDING</span>
        <div className="toolbar-right">
          <button className="btn" onClick={triggerTest}>trigger test</button>
        </div>
      </div>
      
      {pending.length === 0 ? (
        <div className="empty-state">
          <p style={{ fontStyle: 'italic' }}>nothing waiting on you</p>
        </div>
      ) : (
        <div className="key-list" style={{ marginBottom: 'var(--sp-4)' }}>
          {pending.map(a => (
            <div key={a.id} className="connection-row" style={{ background: 'var(--surface)' }}>
              <div className="dot" data-status="warn" />
              <div style={{ flex: 1 }}>
                <span className="connection-label">{a.type}</span>
                <span className="connection-status">{JSON.stringify(a.payload)}</span>
              </div>
              <span className="log-time">pending telegram /y</span>
            </div>
          ))}
        </div>
      )}

      <div className="toolbar">
        <span className="section-header">RECENT</span>
      </div>
      
      {recent.length === 0 ? (
        <div style={{
          fontFamily: 'var(--mono)', fontSize: '12px', color: 'var(--ink-quiet)',
          padding: 'var(--sp-3)'
        }}>
          action log will populate as you use tools
        </div>
      ) : (
        <div className="key-list">
          {recent.map(a => (
            <div key={a.id} className="log-row">
              <span className="log-time">{new Date(a.created_at).toLocaleTimeString()}</span>
              <span className="log-level" data-level={a.status === 'EXECUTED' ? 'ok' : 'fail'}>
                {a.status}
              </span>
              <span className="log-source">{a.type}</span>
              <span className="log-detail">{JSON.stringify(a.result || {})}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
