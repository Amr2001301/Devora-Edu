import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE } from '@/server/bff-rules';
import { callPublic, csrfOk, deny, readJson, signedIn } from '@/server/handlers';
import type { Tokens } from '@/server/upstream';

/** Completes a 2FA login challenge kept in the httpOnly challenge cookie. */
export async function POST(req: NextRequest) {
  if (!csrfOk(req)) return deny();
  const challengeToken = req.cookies.get(COOKIE.challenge)?.value;
  if (!challengeToken) return deny('SESSION_EXPIRED', 401);
  const body = await readJson(req);
  if (!body || typeof body.code !== 'string') return deny('VALIDATION_FAILED', 400);
  const r = await callPublic(req, 'POST', 'auth/2fa/verify', { challengeToken, code: body.code });
  if (r.status !== 200) return NextResponse.json(r.body, { status: r.status });
  const res = await signedIn(req, r.body as Tokens);
  res.cookies.set(COOKIE.challenge, '', { path: '/api/auth', maxAge: 0 });
  return res;
}
