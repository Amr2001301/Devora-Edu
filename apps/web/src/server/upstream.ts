// Server-side only: imported by route handlers under src/app/api.
import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE, clientIp, secondsLeft, UUID_RE } from './bff-rules';

/** Base URL of the NestJS API, reachable from the web server only. Documented in apps/web/.env.example. */
export function apiUrl(): string {
  const url = process.env.API_URL;
  if (!url) throw new Error('Missing API_URL (see apps/web/.env.example)');
  return url.replace(/\/+$/, '');
}

const secure = () => process.env.COOKIE_SECURE !== 'false';
const REFRESH_DAYS = Number(process.env.REFRESH_TTL_DAYS ?? 30);

export interface Tokens { accessToken: string; refreshToken: string }

/** httpOnly, SameSite=Lax cookies: invisible to page scripts and not sent on cross-site sub-requests. */
export function setSessionCookies(res: NextResponse, t: Tokens): void {
  const base = { httpOnly: true, secure: secure(), sameSite: 'lax' as const, path: '/' };
  res.cookies.set(COOKIE.access, t.accessToken, { ...base, maxAge: Math.max(60, secondsLeft(t.accessToken)) });
  res.cookies.set(COOKIE.refresh, t.refreshToken, { ...base, maxAge: REFRESH_DAYS * 86_400 });
}

export function setChallengeCookie(res: NextResponse, challengeToken: string): void {
  res.cookies.set(COOKIE.challenge, challengeToken, { httpOnly: true, secure: secure(), sameSite: 'strict', path: '/api/auth', maxAge: 300 });
}

export function setCenterCookie(res: NextResponse, centerId: string): void {
  res.cookies.set(COOKIE.center, centerId, { httpOnly: true, secure: secure(), sameSite: 'lax', path: '/', maxAge: REFRESH_DAYS * 86_400 });
}

export function clearSessionCookies(res: NextResponse): void {
  for (const name of [COOKIE.access, COOKIE.refresh, COOKIE.center]) res.cookies.set(name, '', { path: '/', maxAge: 0 });
  res.cookies.set(COOKIE.challenge, '', { path: '/api/auth', maxAge: 0 });
}

function forwardHeaders(req: NextRequest, extra: Record<string, string> = {}): Record<string, string> {
  const h: Record<string, string> = { Accept: 'application/json', ...extra };
  const lang = req.cookies.get('devora-locale')?.value;
  if (lang === 'ar' || lang === 'en') h['Accept-Language'] = lang;
  const ip = clientIp(req.headers.get('x-forwarded-for'));
  if (ip) h['X-Forwarded-For'] = ip;
  const ua = req.headers.get('user-agent');
  if (ua) h['User-Agent'] = ua.slice(0, 300);
  return h;
}

export interface UpstreamResult { status: number; body: unknown; refreshed?: Tokens; signedOut?: boolean }

async function send(req: NextRequest, method: string, path: string, body: string | undefined, access?: string): Promise<{ status: number; body: unknown }> {
  const center = req.cookies.get(COOKIE.center)?.value;
  const res = await fetch(`${apiUrl()}/${path}`, {
    method,
    headers: forwardHeaders(req, {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(access ? { Authorization: `Bearer ${access}` } : {}),
      ...(center && UUID_RE.test(center) ? { 'X-Center-Id': center } : {}),
    }),
    body,
    cache: 'no-store',
    redirect: 'manual',
  });
  const text = await res.text();
  let parsed: unknown = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { parsed = { code: 'INTERNAL_ERROR' }; }
  return { status: res.status, body: parsed };
}

/** Unauthenticated call (login, 2FA verify). */
export function callPublic(req: NextRequest, method: string, path: string, json?: unknown) {
  return send(req, method, path, json === undefined ? undefined : JSON.stringify(json));
}

/** Rotates the tokens; on failure keeps the API's code (e.g. SESSION_REPLACED) so the page can explain it. */
async function refresh(req: NextRequest): Promise<{ tokens: Tokens } | { code: string } | null> {
  const rt = req.cookies.get(COOKIE.refresh)?.value;
  if (!rt) return null;
  const r = await send(req, 'POST', 'auth/refresh', JSON.stringify({ refreshToken: rt }));
  if (r.status === 200) return { tokens: r.body as Tokens };
  return { code: (r.body as { code?: string })?.code ?? 'SESSION_EXPIRED' };
}

/**
 * Authenticated call with the session cookies. Refreshes the access token ahead of expiry
 * (or once after a 401) and reports new tokens so the caller writes them back to cookies.
 */
export async function callAuthed(req: NextRequest, method: string, path: string, body?: string): Promise<UpstreamResult> {
  let access = req.cookies.get(COOKIE.access)?.value;
  let refreshed: Tokens | undefined;
  let failedCode: string | undefined;
  if (secondsLeft(access) < 30) {
    const t = await refresh(req);
    if (t && 'tokens' in t) { refreshed = t.tokens; access = t.tokens.accessToken; } else if (t) failedCode = t.code;
  }
  if (!access) return { status: 401, body: { code: failedCode === 'SESSION_REPLACED' ? failedCode : 'UNAUTHENTICATED' }, signedOut: true };
  let r = await send(req, method, path, body, access);
  if (r.status === 401 && !refreshed && (r.body as { code?: string })?.code === 'UNAUTHENTICATED') {
    const t = await refresh(req);
    if (t && 'tokens' in t) { refreshed = t.tokens; r = await send(req, method, path, body, t.tokens.accessToken); }
    else if (t?.code === 'SESSION_REPLACED') r = { status: 401, body: { code: t.code } };
  }
  const code = (r.body as { code?: string })?.code;
  const signedOut = r.status === 401 && (code === 'SESSION_EXPIRED' || code === 'SESSION_REPLACED' || code === 'ACCOUNT_DISABLED' || code === 'UNAUTHENTICATED');
  return { ...r, refreshed, signedOut };
}

/**
 * JSON response that also writes rotated tokens back. It never clears cookies by itself: with parallel
 * requests one may lose the refresh race while another already stored the new tokens. The browser
 * client retries once and only then signs out (POST /api/auth/logout clears the cookies).
 */
export function respond(r: UpstreamResult): NextResponse {
  const res = r.status === 204 ? new NextResponse(null, { status: 204 }) : NextResponse.json(r.body, { status: r.status });
  res.headers.set('Cache-Control', 'no-store');
  if (r.refreshed) setSessionCookies(res, r.refreshed);
  return res;
}

export function selfOrigin(req: NextRequest): string {
  return process.env.APP_ORIGIN?.replace(/\/+$/, '') || req.nextUrl.origin;
}
