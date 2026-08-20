/* API: POST /api/ai/complete — the main AI inference endpoint */

import { NextRequest, NextResponse } from 'next/server';
import { callAI } from '@/lib/ai-router';

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { prompt, system } = body;

  if (!prompt?.trim()) {
    return NextResponse.json({ ok: false, why: 'No prompt provided.' }, { status: 400 });
  }

  const fullPrompt = system ? `${system}\n\n${prompt}` : prompt;
  const result = await callAI(fullPrompt);

  const failed = result.startsWith('NO KEY') || result.startsWith('ALL KEYS') || result.startsWith('BUG');

  return NextResponse.json({
    ok: !failed,
    text: result,
  }, { status: failed ? 502 : 200 });
}
