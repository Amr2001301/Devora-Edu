import { NextResponse, type NextRequest } from 'next/server';
import { callPublic, csrfOk, deny, readJson, signedIn } from '@/server/handlers';
import { setChallengeCookie, type Tokens } from '@/server/upstream';

/** Email/phone + password. Tokens go to httpOnly cookies; a 2FA challenge goes to a short-lived cookie. */
export async function POST(req: NextRequest) {
  if (!csrfOk(req)) return deny();
  const body = await readJson(req);
  if (!body || typeof body.identifier !== 'string' || typeof body.password !== 'string') return deny('VALIDATION_FAILED', 400);
  const r = await callPublic(req, 'POST', 'auth/login', { identifier: body.identifier, password: body.password });
  if (r.status !== 200) return NextResponse.json(r.body, { status: r.status });
  const b = r.body as Tokens & { status?: string; challengeToken?: string };
  if (b.status === 'TWO_FACTOR_REQUIRED' && b.challengeToken) {
    const res = NextResponse.json({ status: 'TWO_FACTOR_REQUIRED' }, { headers: { 'Cache-Control': 'no-store' } });
    setChallengeCookie(res, b.challengeToken);
    return res;
  }
  return signedIn(req, b);
}
