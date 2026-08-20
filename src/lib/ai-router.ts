/* =====================================================================
   AI TOOLKIT — AI Router Engine
   Ported from code.gs v4 §2+§4: model discovery, scoring, callAI,
   tryOnce, diagnose, and self-healing fallback chain.
   ===================================================================== */

import { BOOK, detectProvider, chatUrl, modelsUrl, baseFor, splitAccountKey } from './providers';
import { getSupabaseAdmin } from './supabase';
import type { DiagnoseResult, TryOnceResult, DiscoverResult, ModelMeta } from './types';

const COOLDOWN_SECONDS = 65;

// ── Model Scoring (verbatim from code.gs §2) ──

const BAD_WORDS = ['whisper','embed','tts','audio','rerank','guard','moderation','image',
  'vision','video','dall','stable','flux','safety','bge','clip','ocr','transcribe'];
const GOOD_HINTS = ['instruct','chat','versatile','flash','turbo','oss','small','mini'];
const NEVER = -1000;

function scoreModel(id: string, info?: ModelMeta): number {
  const m = id.toLowerCase();
  let s = 0;
  for (const w of BAD_WORDS) if (m.includes(w)) return NEVER;
  if (info) {
    if (info.free === true) s += 60;
    if (info.free === false) s -= 45;
    if (info.declared === true) s += 25;
  }
  if (m.includes(':free')) s += 40;
  if (m.includes('free')) s += 20;
  for (const g of GOOD_HINTS) if (m.includes(g)) s += 6;
  if (m.includes('llama')) s += 12;
  if (m.includes('gpt-oss')) s += 12;
  if (m.includes('qwen')) s += 8;
  if (m.includes('mistral')) s += 8;
  if (m.includes('gemma')) s += 6;
  if (m.includes('flash-lite')) s += 14;
  if (m.includes('2.5')) s += 6;
  if (m.includes('3.3')) s += 6;
  if (m.includes('preview')) s -= 8;
  if (m.length > 60) s -= 5;
  return s;
}

function pickBestModel(ids: string[], exclude: string[], meta: Record<string, ModelMeta>): string {
  const skip = new Set(exclude);
  let best = '', bestScore = NEVER;
  for (const id of ids) {
    if (skip.has(id)) continue;
    const s = scoreModel(id, meta[id]);
    if (s <= NEVER) continue;
    if (s > bestScore) { bestScore = s; best = id; }
  }
  return best;
}

// ── Bad Models (DB-backed, replaces PropertiesService) ──

async function getBadModels(keyId: string): Promise<string[]> {
  const db = getSupabaseAdmin();
  const { data } = await db.from('toolkit_bad_models').select('model').eq('key_id', keyId);
  return (data || []).map(r => r.model);
}

async function markBadModel(keyId: string, model: string) {
  if (!model) return;
  const db = getSupabaseAdmin();
  await db.from('toolkit_bad_models').upsert(
    { key_id: keyId, model, provider: '', marked_at: new Date().toISOString() },
    { onConflict: 'key_id,model' }
  );
}

// ── Key Resting (DB-backed, replaces CacheService) ──

async function isResting(keyId: string): Promise<boolean> {
  const db = getSupabaseAdmin();
  const { data } = await db.from('toolkit_api_keys').select('resting_until').eq('id', keyId).single();
  if (!data?.resting_until) return false;
  return new Date(data.resting_until) > new Date();
}

async function restKey(keyId: string) {
  const db = getSupabaseAdmin();
  const until = new Date(Date.now() + COOLDOWN_SECONDS * 1000).toISOString();
  await db.from('toolkit_api_keys').update({ resting_until: until }).eq('id', keyId);
}

// ── Diagnostics (verbatim from code.gs §4) ──

function errorMessage(body: string): string {
  const raw = (body || '');
  if (!raw) return '';
  let d: any = null;
  try { d = JSON.parse(raw); } catch { /* not JSON */ }
  if (d) {
    if (d.error) {
      if (typeof d.error === 'string') return d.error.slice(0, 200);
      if (d.error.message) return String(d.error.message).slice(0, 200);
      if (d.error.code) return String(d.error.code).slice(0, 200);
    }
    if (d.message) return String(d.message).slice(0, 200);
    if (d.detail) {
      if (typeof d.detail === 'string') return d.detail.slice(0, 200);
      try { return JSON.stringify(d.detail).slice(0, 200); } catch { /* skip */ }
    }
    if (d.errors?.length && d.errors[0].message) return String(d.errors[0].message).slice(0, 200);
    return '';
  }
  return raw.replace(/\s+/g, ' ').slice(0, 200);
}

function isBillingComplaint(msg: string): boolean {
  const m = (msg || '').toLowerCase();
  return /payment required|insufficient|no credits|out of credit|credit balance|quota exceeded|exceeded your current quota|billing|top ?up|add credits|purchase|upgrade your plan|free trial.*(expired|ended)|subscription (required|expired)/.test(m);
}

function isModelComplaint(msg: string): boolean {
  const m = (msg || '').toLowerCase();
  return /model|not_?found|does not exist|unsupported|deprecat|decommission|unavailable|no such/.test(m);
}

function diagnose(code: number, who: string, body: string): DiagnoseResult {
  if (code === 200) return { kind: 'ok' };
  const why = errorMessage(body);

  if (code === 402) return { kind: 'model',
    msg: `${who}: that model needs credit (402). Trying a free one.`, detail: why };

  if (isBillingComplaint(why)) return { kind: 'billing',
    msg: `${who}: this account has no credit left.${why ? (' It said: ' + why + '.') : ''} Add credit, or switch this key off.`, detail: why };

  if (code === 429) {
    if (/provider returned error|upstream|no (available )?(provider|endpoint)|overloaded|capacity/i.test(why))
      return { kind: 'model',
        msg: `${who}: the model behind it is busy (429). It said: ${why}. Trying another model.`, detail: why };
    return { kind: 'rest',
      msg: `${who} is rate limited (429). Resting it.${why ? (' It said: ' + why) : ''}` };
  }
  if (code >= 500) return { kind: 'temporary',
    msg: `${who} had a server problem (${code}).${why ? (' It said: ' + why) : ''}` };
  if (code === 401 || code === 403) return { kind: 'permanent',
    msg: `${who}: key rejected (${code}).${why ? (' It said: ' + why + '.') : ''} Check for a stale space, or the wrong company.` };
  if (code === 404) return { kind: 'model',
    msg: `${who}: that model is gone (404).${why ? (' It said: ' + why) : ''}`, detail: why };
  if (code === 400) {
    if (isModelComplaint(why)) return { kind: 'model',
      msg: `${who}: model rejected (400). It said: ${why}`, detail: why };
    return { kind: 'permanent',
      msg: `${who} rejected the request (400): ${why || 'no reason given'} — this is not a model problem, so I did not try others.`, detail: why };
  }
  return { kind: 'permanent',
    msg: `${who}: code ${code}${why ? ('. It said: ' + why) : '.'}`, detail: why };
}

// ── Model Discovery (ported from code.gs §2) ──

interface KeyLike {
  id: string; provider: string; key_value: string;
  model: string | null; nickname: string; account?: string;
}

async function fetchModelList(pid: string, key: string, account?: string) {
  const b = BOOK[pid];
  if (!b) return { ok: false as const, why: 'Unknown company.' };

  const headers: Record<string, string> = {};
  if (b.shape !== 'google') headers['Authorization'] = `Bearer ${key}`;

  let res: Response;
  try {
    res = await fetch(modelsUrl(b, key, account), { method: 'GET', headers });
  } catch { return { ok: false as const, why: `Could not reach ${b.label}.` }; }

  if (res.status !== 200) return { ok: false as const,
    why: `${b.label} would not list its models (${res.status}). Usually a bad key.` };

  let d: any;
  try { d = await res.json(); } catch { return { ok: false as const, why: 'Its model list was unreadable.' }; }

  const ids: string[] = [];
  const meta: Record<string, ModelMeta> = {};

  if (b.shape === 'google') {
    for (const m of (d.models || [])) {
      const meth = m.supportedGenerationMethods || m.supportedActions || [];
      const name = String(m.name || '').replace('models/', '');
      if (!name) continue;
      if (meth.length) { if (!meth.includes('generateContent')) continue; }
      else if (!name.startsWith('gemini') && !name.startsWith('gemma')) continue;
      ids.push(name);
      meta[name] = { free: true, chat: true };
    }
  } else {
    const a2 = Array.isArray(d) ? d : (d.data || d.models || []);
    for (const it of a2) {
      const id = String(it.id || it.name || '');
      if (!id) continue;
      const caps = it.capabilities || null;
      if (caps && caps.completion_chat === false) continue;
      const ty = String(it.type || '').toLowerCase();
      if (ty && /embed|image|audio|video|moderation|rerank|speech|vision|code_completion/.test(ty)) continue;
      const arch = it.architecture || {};
      const modality = String(arch.modality || '');
      if (modality && !modality.includes('text->text') && !modality.includes('->text')) continue;

      let free: boolean | undefined;
      if (id.includes(':free')) free = true;
      const pr = it.pricing || {};
      if (pr.prompt !== undefined) { const cost = Number(pr.prompt); if (!isNaN(cost)) free = (cost === 0); }
      const knownChat = !!(caps && caps.completion_chat === true);
      ids.push(id);
      meta[id] = { free, chat: true, declared: knownChat };
    }
  }

  if (!ids.length) return { ok: false as const, why: `${b.label} returned no chat models on this key.` };
  return { ok: true as const, models: ids, meta };
}

async function discoverModel(k: KeyLike): Promise<DiscoverResult> {
  const bad = await getBadModels(k.id);
  const r = await fetchModelList(k.provider, k.key_value, k.account);
  if (!r.ok) return { ok: false, why: r.why };
  return { ok: true, models: r.models, meta: r.meta, chosen: pickBestModel(r.models, bad, r.meta) };
}

// ── Request Building & Reply Parsing ──

function buildRequest(k: KeyLike, prompt: string): { url: string; options: RequestInit } {
  const b = BOOK[k.provider];
  if (b.shape === 'google') {
    return {
      url: chatUrl(b, k.model!, k.key_value, k.account),
      options: {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
      },
    };
  }
  return {
    url: chatUrl(b, k.model!, k.key_value, k.account),
    options: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${k.key_value}` },
      body: JSON.stringify({ model: k.model, messages: [{ role: 'user', content: prompt }] }),
    },
  };
}

function readReply(k: KeyLike, body: string): { ok: boolean; text?: string; why?: string } {
  let d: any;
  try { d = JSON.parse(body); } catch { return { ok: false, why: 'the reply was not readable' }; }
  let t: string | null = null;
  if (BOOK[k.provider].shape === 'google') {
    if (d.candidates?.[0]?.content?.parts?.[0]) t = d.candidates[0].content.parts[0].text;
  } else if (d.choices?.[0]?.message) t = d.choices[0].message.content;
  if (t === null || t === undefined || t.trim() === '') {
    let w = 'the reply had no text in it';
    if (d.error?.message) w = String(d.error.message).slice(0, 140);
    return { ok: false, why: w };
  }
  return { ok: true, text: t.trim() };
}

// ── Score Tracking ──

async function scoreKey(keyId: string, won: boolean) {
  const db = getSupabaseAdmin();
  const col = won ? 'wins' : 'fails';
  const { data } = await db.from('toolkit_api_keys').select(col).eq('id', keyId).single();
  if (data) {
    const current = (data as any)[col] || 0;
    await db.from('toolkit_api_keys').update({ [col]: current + 1 }).eq('id', keyId);
  }
}

// ── tryOnce (the core single-attempt with self-healing) ──

async function updateKeyModel(keyId: string, model: string) {
  const db = getSupabaseAdmin();
  await db.from('toolkit_api_keys').update({ model }).eq('id', keyId);
}

export async function tryOnce(key: KeyLike, prompt: string, allowHeal = true): Promise<TryOnceResult> {
  const who = key.nickname;

  if (!key.model) {
    const d0 = await discoverModel(key);
    if (!d0.ok || !d0.chosen) return { ok: false, why: `${who}: ${d0.why || 'no usable model.'}` };
    await updateKeyModel(key.id, d0.chosen);
    key.model = d0.chosen;
  }

  const req = buildRequest(key, prompt);
  let res: Response, body: string;
  try {
    res = await fetch(req.url, req.options);
    body = await res.text();
  } catch { return { ok: false, why: `${who}: could not be reached.` }; }

  const d = diagnose(res.status, who, body);
  if (d.kind === 'ok') {
    const p = readReply(key, body);
    return p.ok ? { ok: true, text: p.text } : { ok: false, why: `${who}: ${p.why}` };
  }
  if (d.kind === 'billing') return { ok: false, why: d.msg, billing: true };

  if (d.kind === 'model' && allowHeal) {
    await markBadModel(key.id, key.model!);
    const fresh = await discoverModel(key);
    if (!fresh.ok) return { ok: false, why: `${who}: ${fresh.why}` };

    const tried = [key.model!];
    let lastWhy = d.detail || '';

    for (let attempt = 0; attempt < 5; attempt++) {
      const bad = await getBadModels(key.id);
      const next = pickBestModel(fresh.models!, bad, fresh.meta!);
      if (!next) {
        if (isBillingComplaint(lastWhy)) return { ok: false, billing: true,
          why: `${who}: this account has no credit left. It said: ${lastWhy}. Add credit, or switch this key off.` };
        return { ok: false,
          why: `${who}: none of its ${fresh.models!.length} models accepted the request. Last reason: ${lastWhy || 'no reason given'}. (Tried: ${tried.join(', ')})` };
      }
      await updateKeyModel(key.id, next);
      key.model = next;
      tried.push(next);

      let r2: Response, b2: string;
      try {
        const again = buildRequest(key, prompt);
        r2 = await fetch(again.url, again.options);
        b2 = await r2.text();
      } catch { return { ok: false, why: `${who}: could not be reached.` }; }

      const d2 = diagnose(r2.status, who, b2);
      if (d2.kind === 'ok') {
        const p2 = readReply(key, b2);
        if (p2.ok) return { ok: true, text: p2.text, healed: next };
        lastWhy = p2.why || ''; await markBadModel(key.id, next); continue;
      }
      if (d2.kind === 'billing') return { ok: false, why: d2.msg, billing: true };
      if (d2.kind === 'model') { lastWhy = d2.detail || d2.msg || ''; await markBadModel(key.id, next); continue; }
      return { ok: false, why: d2.msg, rest: d2.kind === 'rest' };
    }
    return { ok: false, why: `${who}: none of the ${tried.length} models I tried worked. Last reason: ${lastWhy || 'no reason given'}.` };
  }
  return { ok: false, why: d.msg, rest: d.kind === 'rest' };
}

// ── callAI (the main entry point — tries all usable keys) ──

export async function callAI(prompt: string, onlyId?: string): Promise<string> {
  if (!prompt?.trim()) return 'BUG: nothing to send.';

  const db = getSupabaseAdmin();
  const { data: allKeys } = await db.from('toolkit_api_keys').select('*').eq('enabled', true);
  if (!allKeys?.length) return 'NO KEYS YET — open the Keys tab and add one.';

  const usable: KeyLike[] = [];
  let resting = 0;

  for (const k of allKeys) {
    if (onlyId && k.id !== onlyId) continue;
    if (!BOOK[k.provider]) continue;
    if (k.resting_until && new Date(k.resting_until) > new Date()) { resting++; continue; }
    usable.push(k);
  }

  if (!usable.length) return resting
    ? 'ALL KEYS ARE RESTING — wait about a minute, or add another key.'
    : 'NO KEY AVAILABLE — every key is off.';

  const start = Math.floor(Math.random() * usable.length);
  let first = '';

  for (let n = 0; n < usable.length; n++) {
    const key = usable[(start + n) % usable.length];
    const out = await tryOnce(key, prompt, true);
    if (out.ok) { await scoreKey(key.id, true); return out.text!; }
    if (out.rest) await restKey(key.id);
    await scoreKey(key.id, false);
    if (!first) first = out.why || 'unknown error';
  }
  return 'ALL KEYS FAILED → ' + first;
}

// ── Key identification (for unknown-prefix keys) ──

export async function identifyKey(keyValue: string, account?: string) {
  const clean = (keyValue || '').trim();
  if (!clean) return { ok: false as const, why: 'That was empty.' };

  const guess = detectProvider(clean);
  if (guess) return { ok: true as const, provider: guess, how: 'from the key prefix' };

  const candidates = Object.keys(BOOK).filter(id => {
    if (BOOK[id].prefix) return false;
    if (BOOK[id].needsAccount && !account) return false;
    return true;
  });

  const tried: string[] = [];
  for (const pid of candidates) {
    tried.push(BOOK[pid].label);
    const r = await fetchModelList(pid, clean, account);
    if (!r.ok || !r.models?.length) continue;

    const model = pickBestModel(r.models, [], r.meta);
    if (!model) continue;

    const probe: KeyLike = { id: 'probe', provider: pid, model, key_value: clean, nickname: BOOK[pid].label, account };
    const req = buildRequest(probe, 'Hi');
    let code = 0;
    let body = '';
    try {
      const res = await fetch(req.url, req.options);
      code = res.status;
      body = await res.text();
    } catch { continue; }

    if (code === 200) return { ok: true as const, provider: pid, how: 'by asking them', tried };

    const d = diagnose(code, BOOK[pid].label, body);
    if (d.kind === 'rest' || d.kind === 'billing' || d.kind === 'temporary')
      return { ok: true as const, provider: pid, how: 'by asking them', tried, note: d.msg };
    if (code === 401 || code === 403) continue;
  }

  return { ok: false as const, why: `I tried ${tried.length} companies and none accepted that key. Pick the company from the list.`, tried };
}

// ── Discover model for a key ──
export { discoverModel, pickBestModel, fetchModelList };
