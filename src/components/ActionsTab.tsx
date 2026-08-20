'use client';

export function ActionsTab() {
  return (
    <div>
      <div className="toolbar">
        <span className="section-header">PENDING</span>
      </div>
      <div className="empty-state">
        <p style={{ fontStyle: 'italic' }}>nothing waiting on you</p>
      </div>
      <div className="toolbar" style={{ marginTop: 'var(--sp-4)' }}>
        <span className="section-header">RECENT</span>
      </div>
      <div style={{
        fontFamily: 'var(--mono)', fontSize: '12px', color: 'var(--ink-quiet)',
        padding: 'var(--sp-2) var(--sp-3)'
      }}>
        action log will populate as you use tools
      </div>
    </div>
  );
}
