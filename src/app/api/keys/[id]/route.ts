/* API: PATCH /api/keys/[id] — toggle/update a key
         DELETE /api/keys/[id] — remove a key */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json();
  const db = getSupabaseAdmin();

  const updates: Record<string, unknown> = {};
  if (body.enabled !== undefined) updates.enabled = body.enabled;
  if (body.nickname) updates.nickname = body.nickname;
  if (body.model) updates.model = body.model;

  const { error } = await db.from('toolkit_api_keys').update(updates).eq('id', id);
  if (error) return NextResponse.json({ ok: false, why: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = getSupabaseAdmin();
  const { error } = await db.from('toolkit_api_keys').delete().eq('id', id);
  if (error) return NextResponse.json({ ok: false, why: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
