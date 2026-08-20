/* API: GET /api/keys — list all keys (masked)
         POST /api/keys — add a new key */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { BOOK, detectProvider, splitAccountKey } from '@/lib/providers';
import { identifyKey, discoverModel } from '@/lib/ai-router';

export async function GET() {
  const db = getSupabaseAdmin();
  const { data, error } = await db.from('toolkit_api_keys').select('*').order('created_at', { ascending: true });
  if (error) return NextResponse.json({ ok: false, why: error.message }, { status: 500 });

  const keys = (data || []).map(k => {
    const b = BOOK[k.provider];
    const isResting = k.resting_until ? new Date(k.resting_until) > new Date() : false;
    return {
      id: k.id,
      nickname: k.nickname,
      provider: k.provider,
      company: b?.label || k.provider,
      model: k.model || '(none yet)',
      choices: (k.candidate_models || []).length,
      masked: k.key_value.slice(0, 6) + '••••' + k.key_value.slice(-4),
      enabled: k.enabled !== false,
      resting: isResting,
      wins: k.wins || 0,
      fails: k.fails || 0,
    };
  });

  return NextResponse.json({ ok: true, keys });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { nickname, key, providerId } = body;

  const raw = (key || '').trim();
  if (!raw) return NextResponse.json({ ok: false, why: 'That was empty — paste the key itself.' });

  const mustSplit = !!(providerId && BOOK[providerId]?.needsAccount);
  const split = splitAccountKey(raw, mustSplit);
  let clean = raw, account = '';

  if (mustSplit) {
    if (!split.account || !split.key) return NextResponse.json({
      ok: false, why: `${BOOK[providerId].label} needs your account id too. Paste it as accountid:token`
    });
    clean = split.key; account = split.account;
  } else if (split.account && !detectProvider(raw)) {
    clean = split.key; account = split.account;
  }

  let pid = providerId || detectProvider(clean);
  let how = '';

  if (!pid) {
    const id = await identifyKey(clean, account);
    if (!id.ok) return NextResponse.json({ ok: false, why: id.why });
    pid = id.provider; how = id.how;
  }

  if (!BOOK[pid]) return NextResponse.json({ ok: false, why: 'I do not know that company.' });
  if (BOOK[pid].needsAccount && !account) return NextResponse.json({
    ok: false, why: `${BOOK[pid].label} needs your account id too. Paste it as accountid:token`
  });

  const db = getSupabaseAdmin();

  // Check for duplicates
  const { data: existing } = await db.from('toolkit_api_keys').select('id').eq('key_value', clean).limit(1);
  if (existing?.length) return NextResponse.json({ ok: false, why: 'You already added that key.' });

  // Discover best model
  const tempKey = { id: 'temp', provider: pid, key_value: clean, model: null as string | null, nickname: nickname || BOOK[pid].label, account };
  const d = await discoverModel(tempKey);
  if (!d.ok) return NextResponse.json({ ok: false, why: d.why });
  if (!d.chosen) return NextResponse.json({ ok: false, why: `${BOOK[pid].label} offered no usable chat model.` });

  // Insert
  const { data: inserted, error } = await db.from('toolkit_api_keys').insert({
    nickname: (nickname || '').trim() || `${BOOK[pid].label}`,
    provider: pid,
    key_value: clean,
    model: d.chosen,
    candidate_models: (d.models || []).slice(0, 60),
    enabled: true,
    wins: 0,
    fails: 0,
  }).select().single();

  if (error) return NextResponse.json({ ok: false, why: error.message }, { status: 500 });

  return NextResponse.json({
    ok: true,
    id: inserted.id,
    company: BOOK[pid].label,
    model: d.chosen,
    available: d.models?.length || 0,
    identified: how,
  });
}
