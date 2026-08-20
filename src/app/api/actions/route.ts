import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { proposeAction } from '@/lib/action-engine';

export async function GET(req: NextRequest) {
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from('toolkit_action_log')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) return NextResponse.json({ ok: false, why: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, actions: data || [] });
}

export async function POST(req: NextRequest) {
  // Test endpoint to trigger a fake proposal from UI
  try {
    const { type, payload, risk } = await req.json();
    const action = await proposeAction({ type, payload, risk }, 'dashboard');
    return NextResponse.json({ ok: true, action });
  } catch (err: any) {
    return NextResponse.json({ ok: false, why: err.message }, { status: 500 });
  }
}
