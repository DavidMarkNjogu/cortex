import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;
  
  if (!clientId || clientId === 'your_google_client_id') {
    return NextResponse.json({ error: 'Google OAuth not configured in .env.local' }, { status: 500 });
  }

  const scope = 'https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/spreadsheets';
  const url = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${redirectUri}&response_type=code&scope=${encodeURIComponent(scope)}&access_type=offline&prompt=consent`;

  return NextResponse.redirect(url);
}
