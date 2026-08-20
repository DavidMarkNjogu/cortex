'use client';

export function ConnectionsTab() {
  const connections = [
    { name: 'Telegram', status: 'not connected', detail: '', statusType: 'off' },
    { name: 'Gmail', status: 'not connected', detail: '', statusType: 'off' },
    { name: 'Sheets', status: 'not connected', detail: '', statusType: 'off' },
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
            <button className="btn" style={{ flexShrink: 0 }}>
              connect
            </button>
          </div>
        ))}
      </div>
      <div style={{
        fontFamily: 'var(--sans)', fontSize: '12px', color: 'var(--ink-quiet)',
        padding: 'var(--sp-3)', marginTop: 'var(--sp-2)'
      }}>
        OAuth integration coming in Phase 2. Telegram webhook is the easiest — next session.
      </div>
    </div>
  );
}
