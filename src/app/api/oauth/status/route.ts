import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';

export async function GET(req: NextRequest) {
  const db = getSupabaseAdmin();
  const { data } = await db.from('toolkit_oauth_tokens').select('provider');
  
  const connected = (data || []).map(d => d.provider);
  return NextResponse.json({ ok: true, connected });
}
