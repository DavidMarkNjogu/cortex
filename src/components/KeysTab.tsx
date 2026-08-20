'use client';

import { useState, useEffect, useCallback } from 'react';
import type { ApiKeyForUI } from '@/lib/types';

interface Provider {
  id: string;
  label: string;
  free: boolean;
  get: string;
  prefix: string;
  needsAccount: boolean;
}

export function KeysTab() {
  const [keys, setKeys] = useState<ApiKeyForUI[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [addNickname, setAddNickname] = useState('');
  const [addKey, setAddKey] = useState('');
  const [addProvider, setAddProvider] = useState('');
  const [providers, setProviders] = useState<Provider[]>([]);
  const [adding, setAdding] = useState(false);
  const [addMsg, setAddMsg] = useState('');
  const [testing, setTesting] = useState(false);
  const [testVerdict, setTestVerdict] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [deleteInput, setDeleteInput] = useState('');

  const fetchKeys = useCallback(async () => {
    try {
      const res = await fetch('/api/keys');
      const data = await res.json();
      if (data.ok) setKeys(data.keys);
    } catch { /* silent */ }
    setLoading(false);
  }, []);

  useEffect(() => { fetchKeys(); }, [fetchKeys]);

  useEffect(() => {
    fetch('/api/providers').then(r => r.json()).then(d => {
      if (d.ok) setProviders(d.providers);
    }).catch(() => {});
  }, []);

  const handleAdd = async () => {
    if (!addKey.trim()) return;
    setAdding(true);
    setAddMsg('');
    try {
      const res = await fetch('/api/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname: addNickname, key: addKey, providerId: addProvider || undefined }),
      });
      const data = await res.json();
      if (data.ok) {
        setAddMsg(`✓ ${data.company} — ${data.model} (${data.available} models available)`);
        setAddKey('');
        setAddNickname('');
        setAddProvider('');
        fetchKeys();
      } else {
        setAddMsg(`✕ ${data.why}`);
      }
    } catch (e) {
      setAddMsg('✕ Network error');
    }
    setAdding(false);
  };

  const handleToggle = async (id: string, currentEnabled: boolean) => {
    await fetch(`/api/keys/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: !currentEnabled }),
    });
    fetchKeys();
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/keys/${id}`, { method: 'DELETE' });
    setDeleteConfirm(null);
    setDeleteInput('');
    setExpandedId(null);
    fetchKeys();
  };

  const handleTest = async () => {
    setTesting(true);
    setTestVerdict('testing all keys…');
    try {
      const res = await fetch('/api/keys/test', { method: 'POST' });
      const data = await res.json();
      if (data.ok) {
        setTestVerdict(data.verdict);
        fetchKeys();
      }
    } catch {
      setTestVerdict('Network error during test');
    }
    setTesting(false);
  };

  const getStatus = (k: ApiKeyForUI): string => {
    if (!k.enabled) return 'off';
    if (k.resting) return 'resting';
    if (k.fails > k.wins && k.fails > 3) return 'fail';
    return 'ok';
  };

  const getStatusChar = (status: string): string => {
    switch (status) {
      case 'ok': return '●';
      case 'resting': return '○';
      case 'fail': return '✕';
      case 'off': return '·';
      default: return '·';
    }
  };

  return (
    <div>
      <div className="toolbar">
        <span className="section-header">KEYS</span>
        <div className="toolbar-right">
          <button className="btn" onClick={() => setShowAdd(!showAdd)}>
            {showAdd ? '− cancel' : '+ add key'}
          </button>
          <button className="btn" onClick={handleTest} disabled={testing}>
            {testing && <span className="spinner" />}
            {testing ? 'testing…' : '⚡ test all'}
          </button>
        </div>
      </div>

      {testVerdict && (
        <div style={{
          fontFamily: 'var(--sans)', fontSize: '13px', color: 'var(--ink-quiet)',
          marginBottom: 'var(--sp-3)', padding: 'var(--sp-2) var(--sp-3)',
          background: 'var(--paper)', border: '1px solid var(--line)', borderRadius: '4px'
        }}>
          {testVerdict}
        </div>
      )}

      {showAdd && (
        <div className="add-form">
          <div className="form-row">
            <input
              className="input"
              placeholder="nickname (optional)"
              value={addNickname}
              onChange={e => setAddNickname(e.target.value)}
              style={{ maxWidth: 160 }}
            />
            <input
              className="input input-masked"
              placeholder="paste your API key here"
              value={addKey}
              onChange={e => setAddKey(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleAdd()}
            />
          </div>
          <div className="form-row">
            <select
              className="select"
              value={addProvider}
              onChange={e => setAddProvider(e.target.value)}
              style={{ maxWidth: 200 }}
            >
              <option value="">auto-detect provider</option>
              {providers.map(p => (
                <option key={p.id} value={p.id}>
                  {p.label} {p.free ? '(free)' : '(paid)'}
                </option>
              ))}
            </select>
            <button className="btn btn-ok" onClick={handleAdd} disabled={adding || !addKey.trim()}>
              {adding ? <><span className="spinner" />identifying…</> : 'add'}
            </button>
          </div>
          {addMsg && (
            <div style={{
              fontFamily: 'var(--mono)', fontSize: '12px', marginTop: 'var(--sp-2)',
              color: addMsg.startsWith('✓') ? 'var(--ok)' : 'var(--fail)'
            }}>
              {addMsg}
            </div>
          )}
        </div>
      )}

      {loading ? (
        <>
          <div className="skeleton" />
          <div className="skeleton" />
          <div className="skeleton" />
        </>
      ) : keys.length === 0 ? (
        <div className="empty-state">
          <p>no keys yet — add one to get started</p>
          <button className="btn btn-ok" onClick={() => setShowAdd(true)}>+ add key</button>
        </div>
      ) : (
        <div className="key-list">
          {keys.map(k => {
            const status = getStatus(k);
            const isExpanded = expandedId === k.id;
            return (
              <div key={k.id}>
                <div
                  className="key-row"
                  data-disabled={!k.enabled}
                  onClick={() => setExpandedId(isExpanded ? null : k.id)}
                >
                  <div className="dot" data-status={status} title={status} />
                  <span className="field-nickname">{k.nickname}</span>
                  <span className="field-provider">{k.provider}</span>
                  <span className="field-model">{k.model}</span>
                  <span className="field-score">{k.wins}W / {k.fails}F</span>
                </div>
                {isExpanded && (
                  <div className="key-detail">
                    <div className="detail-row">
                      <span className="detail-label">KEY</span>
                      <span className="detail-value">{k.masked}</span>
                    </div>
                    <div className="detail-row">
                      <span className="detail-label">MODEL</span>
                      <span className="detail-value">{k.model}</span>
                    </div>
                    <div className="detail-row">
                      <span className="detail-label">STATUS</span>
                      <span className="detail-value" style={{
                        color: status === 'ok' ? 'var(--ok)' : status === 'fail' ? 'var(--fail)' : 'var(--warn)'
                      }}>
                        {getStatusChar(status)} {status}
                      </span>
                    </div>
                    <div className="detail-row" style={{ marginTop: 'var(--sp-2)' }}>
                      <button className="btn" onClick={(e) => { e.stopPropagation(); handleToggle(k.id, k.enabled); }}>
                        {k.enabled ? 'disable' : 'enable'}
                      </button>
                      {deleteConfirm === k.id ? (
                        <>
                          <input
                            className="input"
                            placeholder={`type "${k.nickname}" to confirm`}
                            value={deleteInput}
                            onChange={e => setDeleteInput(e.target.value)}
                            onClick={e => e.stopPropagation()}
                            style={{ maxWidth: 200 }}
                          />
                          <button
                            className="btn"
                            style={{ color: 'var(--fail)', borderColor: 'var(--fail)' }}
                            disabled={deleteInput !== k.nickname}
                            onClick={(e) => { e.stopPropagation(); handleDelete(k.id); }}
                          >
                            delete
                          </button>
                        </>
                      ) : (
                        <button
                          className="btn"
                          style={{ color: 'var(--fail)' }}
                          onClick={(e) => { e.stopPropagation(); setDeleteConfirm(k.id); }}
                        >
                          delete
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
