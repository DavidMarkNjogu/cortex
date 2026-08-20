'use client';

import { useState, useEffect } from 'react';

export function ConnectionsTab() {
  const [googleConnected, setGoogleConnected] = useState(false);

  useEffect(() => {
    fetch('/api/oauth/status').then(r => r.json()).then(d => {
      if (d.ok && d.connected.includes('google')) {
        setGoogleConnected(true);
      }
    }).catch(() => {});
  }, []);

  const connections = [
    { name: 'Telegram', status: 'setup in .env.local', detail: 'Webhook running', statusType: 'warn', action: null },
    { name: 'Google (Gmail/Sheets)', status: googleConnected ? 'connected' : 'not connected', detail: '', statusType: googleConnected ? 'ok' : 'off', action: () => window.location.href = '/api/oauth/google' },
  ];

  return (
    <div>
      <div className="toolbar">
        <span className="section-header">CONNECTIONS</span>
      </div>
      <div className="key-list">
        {connections.map(c => (
          <div key={c.name} className="connection-row">
            <div className="dot" data-status={c.statusType} />
            <span className="connection-label">{c.name}</span>
            <span className="connection-status">{c.status}</span>
            {c.action && (
               <button className="btn" style={{ flexShrink: 0 }} onClick={c.action}>
                 connect
               </button>
            )}
          </div>
        ))}
      </div>
      <div style={{
        fontFamily: 'var(--sans)', fontSize: '12px', color: 'var(--ink-quiet)',
        padding: 'var(--sp-3)', marginTop: 'var(--sp-2)'
      }}>
        To fully configure Telegram, point a webhook to your domain: <br/>
        <code style={{fontFamily:'var(--mono)'}}>https://api.telegram.org/bot&lt;TOKEN&gt;/setWebhook?url=https://your-vercel.app/api/telegram</code>
      </div>
    </div>
  );
}
