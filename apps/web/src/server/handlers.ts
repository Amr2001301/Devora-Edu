// Server-side only: shared pieces of the /api route handlers.
import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE, UUID_RE, passesCsrf } from './bff-rules';
import { apiUrl, callPublic, selfOrigin, setCenterCookie, setSessionCookies, type Tokens } from './upstream';

export const deny = (code = 'FORBIDDEN', status = 403) => NextResponse.json({ code }, { status, headers: { 'Cache-Control': 'no-store' } });

export function csrfOk(req: NextRequest): boolean {
  return passesCsrf(req.method, req.headers, selfOrigin(req));
}

export async function readJson(req: NextRequest, max = 16_384): Promise<Record<string, unknown> | null> {
  const text = await req.text();
  if (text.length > max) return null;
  try {
    const v = text ? JSON.parse(text) : {};
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

interface Me { centers: { id: string }[]; mustChangePassword: boolean; twoFactorRequired: boolean; twoFactorEnabled: boolean }

/** After tokens are issued: store them, pick the center (keep the current one if still a member). */
export async function signedIn(req: NextRequest, tokens: Tokens): Promise<NextResponse> {
  const me = await fetch(`${apiUrl()}/auth/me`, {
    headers: { Authorization: `Bearer ${tokens.accessToken}`, Accept: 'application/json' },
    cache: 'no-store',
  }).then((r) => (r.ok ? (r.json() as Promise<Me>) : null));
  const res = NextResponse.json({ status: 'OK', me }, { headers: { 'Cache-Control': 'no-store' } });
  setSessionCookies(res, tokens);
  const current = req.cookies.get(COOKIE.center)?.value;
  const centerId = me?.centers.some((c) => c.id === current) ? current : me?.centers[0]?.id;
  if (centerId && UUID_RE.test(centerId)) setCenterCookie(res, centerId);
  return res;
}

export { callPublic };
