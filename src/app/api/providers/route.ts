/* API: GET /api/providers — list available providers for the UI */

import { NextResponse } from 'next/server';
import { providerChoices } from '@/lib/providers';

export async function GET() {
  return NextResponse.json({ ok: true, providers: providerChoices() });
}
