/* API: POST /api/keys/test — test all keys health */

import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { BOOK } from '@/lib/providers';
import { tryOnce } from '@/lib/ai-router';

export async function POST() {
  const db = getSupabaseAdmin();
  const { data: allKeys } = await db.from('toolkit_api_keys').select('*');
  if (!allKeys?.length) return NextResponse.json({ ok: true, rows: [], verdict: 'No keys yet. Add one.' });

  const rows = [];
  let working = 0, nocredit = 0, broken = 0, off = 0;

  for (const k of allKeys) {
    if (k.enabled === false) {
      rows.push({ nickname: k.nickname, status: 'off', note: 'Switched off' });
      off++; continue;
    }
    if (!BOOK[k.provider]) {
      rows.push({ nickname: k.nickname, status: 'failed', note: 'Unknown company' });
      broken++; continue;
    }

    const t0 = Date.now();
    const r = await tryOnce(k, 'Reply with the single word: OK', true);
    if (r.ok) {
      rows.push({
        nickname: k.nickname, status: 'working',
        note: `${((Date.now() - t0) / 1000).toFixed(1)}s · ${r.healed ? ('healed → ' + r.healed) : k.model}`
      });
      working++;
    } else if (r.billing) {
      rows.push({ nickname: k.nickname, status: 'nocredit', note: r.why });
      nocredit++;
    } else {
      rows.push({ nickname: k.nickname, status: 'failed', note: r.why });
      broken++;
    }
  }

  let verdict: string;
  if (!allKeys.length) verdict = 'No keys yet. Add one.';
  else if (working >= 2) verdict = `You are in good shape — ${working} keys working.`;
  else if (working === 1) verdict = 'One key working. That is enough, but add a second so it can fail over.';
  else verdict = 'Nothing is working. Add a free Gemini or Groq key.';

  return NextResponse.json({ ok: true, rows, verdict, working, nocredit, broken, off });
}
