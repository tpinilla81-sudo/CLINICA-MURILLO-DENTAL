import { NextResponse } from 'next/server';

const NOMBRE_COOKIE = 'murillo_session';

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(NOMBRE_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return res;
}
