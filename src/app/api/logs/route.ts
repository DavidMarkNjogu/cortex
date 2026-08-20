/* API: GET /api/logs — fetch recent log entries */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';

export async function GET(req: NextRequest) {
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from('toolkit_logs')
    .select('*')
    .order('timestamp', { ascending: false })
    .limit(100);

  if (error) return NextResponse.json({ ok: false, why: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, logs: data || [] });
}
