/**
 * Pure rules of the web BFF (no Next.js imports, unit-tested in bff-rules.spec.ts).
 * The browser never sees access or refresh tokens: they live in httpOnly cookies and only
 * this server forwards them to the API.
 */

export const COOKIE = {
  access: 'devora_at',
  refresh: 'devora_rt',
  challenge: 'devora_2fa',
  center: 'devora_center',
} as const;

/** Header every browser call to /api/* must carry (blocks cross-site form posts and simple requests). */
export const CSRF_HEADER = 'x-devora-request';

/** API paths the browser may reach through the generic proxy. Token-issuing endpoints go through dedicated handlers only. */
const PROXY_ALLOW = [
  /^auth\/me$/,
  /^auth\/logout$/,
  /^auth\/change-password$/,
  /^auth\/2fa\/(setup|enable)$/,
  /^center$/,
  /^branches(\/[0-9a-f-]{36}(\/(activate|deactivate))?)?$/,
  /^rooms(\/[0-9a-f-]{36}(\/(activate|deactivate))?)?$/,
  /^members(\/[0-9a-f-]{36}(\/(activate|deactivate|reset-password))?)?$/,
  /^students(\/[0-9a-f-]{36}(\/(activate|deactivate|guardians(\/[0-9a-f-]{36})?))?)?$/,
  /^guardians\/(lookup|[0-9a-f-]{36})$/,
  /^groups(\/[0-9a-f-]{36}(\/(activate|deactivate|students(\/[0-9a-f-]{36})?))?)?$/,
  /^attendance\/(day|session|session\/code|students\/[0-9a-f-]{36})$/,
  /^finance\/(payers|overdue|receipts|receipts\/export|receipts\/[0-9a-f-]{36}(\/void)?|students\/[0-9a-f-]{36}\/(dues|remind)|charges\/[0-9a-f-]{36}\/discount)$/,
];

export function isProxyAllowed(segments: string[]): boolean {
  if (segments.some((s) => s === '' || s === '.' || s === '..' || /[^A-Za-z0-9_-]/.test(s))) return false;
  const path = segments.join('/');
  return PROXY_ALLOW.some((re) => re.test(path));
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF defence for cookie-authenticated calls: unsafe methods need the custom header and a same-origin
 * Origin (or, when the browser omits Origin, Sec-Fetch-Site: same-origin).
 */
export function passesCsrf(method: string, headers: { get(name: string): string | null }, selfOrigin: string): boolean {
  if (SAFE_METHODS.has(method.toUpperCase())) return true;
  if (headers.get(CSRF_HEADER) !== '1') return false;
  const origin = headers.get('origin');
  if (origin) return origin === selfOrigin;
  return headers.get('sec-fetch-site') === 'same-origin';
}

/**
 * The client IP to forward to the API (which trusts exactly one proxy hop: this server).
 * Takes the right-most X-Forwarded-For entry, i.e. the one written by the proxy directly in front of the web app.
 */
export function clientIp(xff: string | null): string | null {
  if (!xff) return null;
  const last = xff.split(',').map((s) => s.trim()).filter(Boolean).pop();
  return last && /^[0-9a-fA-F:.]{2,45}$/.test(last) ? last : null;
}

/** Seconds until a JWT expires (no signature check: used only to decide when to refresh). */
export function secondsLeft(jwt: string | undefined, now = Date.now()): number {
  if (!jwt) return -1;
  try {
    const payload = JSON.parse(Buffer.from(jwt.split('.')[1] ?? '', 'base64url').toString('utf8')) as { exp?: number };
    return typeof payload.exp === 'number' ? payload.exp - Math.floor(now / 1000) : -1;
  } catch {
    return -1;
  }
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Only same-site relative paths are valid post-login redirects (no open redirect). */
export function safeNext(next: string | null | undefined, fallback = '/'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\') || next.startsWith('/api/')) return fallback;
  return next;
}
