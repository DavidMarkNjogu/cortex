import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code');
  if (!code) return NextResponse.redirect(new URL('/?tab=connections&error=no_code', req.url));

  try {
    // Exchange code for tokens
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        code,
        grant_type: 'authorization_code',
        redirect_uri: process.env.GOOGLE_REDIRECT_URI!
      })
    });

    const tokens = await res.json();
    if (tokens.error) throw new Error(tokens.error_description || tokens.error);

    const db = getSupabaseAdmin();
    // Upsert into toolkit_oauth_tokens
    await db.from('toolkit_oauth_tokens').upsert({
      provider: 'google',
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expires_at: new Date(Date.now() + (tokens.expires_in * 1000)).toISOString()
    }, { onConflict: 'provider' });

    return NextResponse.redirect(new URL('/?tab=connections&success=1', req.url));
  } catch (err: any) {
    console.error('OAuth error:', err);
    return NextResponse.redirect(new URL(`/?tab=connections&error=${encodeURIComponent(err.message)}`, req.url));
  }
}
