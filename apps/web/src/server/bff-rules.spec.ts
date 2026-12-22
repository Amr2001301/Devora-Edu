import { clientIp, isProxyAllowed, passesCsrf, safeNext, secondsLeft } from './bff-rules';

const h = (o: Record<string, string>) => ({ get: (k: string) => o[k.toLowerCase()] ?? null });
const SELF = 'https://app.devora.test';

describe('BFF rules', () => {
  describe('proxy allow-list', () => {
    it.each([
      [['auth', 'me']], [['center']], [['branches']], [['rooms']],
      [['branches', '3f1c1d2e-1111-4a2b-8c3d-123456789abc']],
      [['rooms', '3f1c1d2e-1111-4a2b-8c3d-123456789abc', 'deactivate']],
      [['auth', '2fa', 'setup']], [['auth', 'change-password']],
      [['members', '3f1c1d2e-1111-4a2b-8c3d-123456789abc']], [['members', '3f1c1d2e-1111-4a2b-8c3d-123456789abc', 'reset-password']],
      [['students']], [['students', '3f1c1d2e-1111-4a2b-8c3d-123456789abc']], [['students', '3f1c1d2e-1111-4a2b-8c3d-123456789abc', 'deactivate']], [['students', '3f1c1d2e-1111-4a2b-8c3d-123456789abc', 'activate']],
      [['students', '3f1c1d2e-1111-4a2b-8c3d-123456789abc', 'guardians']], [['students', '3f1c1d2e-1111-4a2b-8c3d-123456789abc', 'guardians', '3f1c1d2e-1111-4a2b-8c3d-123456789abc']],
      [['guardians', 'lookup']], [['guardians', '3f1c1d2e-1111-4a2b-8c3d-123456789abc']],
      [['groups']], [['groups', '3f1c1d2e-1111-4a2b-8c3d-123456789abc']], [['groups', '3f1c1d2e-1111-4a2b-8c3d-123456789abc', 'activate']], [['groups', '3f1c1d2e-1111-4a2b-8c3d-123456789abc', 'deactivate']],
      [['groups', '3f1c1d2e-1111-4a2b-8c3d-123456789abc', 'students']], [['groups', '3f1c1d2e-1111-4a2b-8c3d-123456789abc', 'students', '3f1c1d2e-1111-4a2b-8c3d-123456789abc']],
      [['attendance', 'day']], [['attendance', 'session']], [['attendance', 'session', 'code']], [['attendance', 'students', '3f1c1d2e-1111-4a2b-8c3d-123456789abc']],
      [['finance', 'payers']], [['finance', 'overdue']], [['finance', 'receipts']], [['finance', 'receipts', 'export']], [['finance', 'receipts', '3f1c1d2e-1111-4a2b-8c3d-123456789abc']], [['finance', 'receipts', '3f1c1d2e-1111-4a2b-8c3d-123456789abc', 'void']],
      [['finance', 'students', '3f1c1d2e-1111-4a2b-8c3d-123456789abc', 'dues']], [['finance', 'students', '3f1c1d2e-1111-4a2b-8c3d-123456789abc', 'remind']], [['finance', 'charges', '3f1c1d2e-1111-4a2b-8c3d-123456789abc', 'discount']],
    ])('allows %j', (seg) => expect(isProxyAllowed(seg)).toBe(true));

    it.each([
      [['auth', 'login']], [['auth', 'refresh']], [['auth', '2fa', 'verify']], [['platform', 'centers']],
      [['branches', '..', 'platform']], [['rooms', 'x;y']], [['branches', 'not-a-uuid']], [[]], [['center', '']],
      [['health']], [['rooms%2F..']], [['members', 'reset-password']], [['members', '3f1c1d2e-1111-4a2b-8c3d-123456789abc', 'promote']],
      [['students', 'export']], [['students', '3f1c1d2e-1111-4a2b-8c3d-123456789abc', 'delete']], [['students', '3f1c1d2e-1111-4a2b-8c3d-123456789abc', 'guardians', 'x']],
      [['groups', 'export']], [['groups', '3f1c1d2e-1111-4a2b-8c3d-123456789abc', 'delete']], [['groups', '3f1c1d2e-1111-4a2b-8c3d-123456789abc', 'students', 'x']], [['groups', '3f1c1d2e-1111-4a2b-8c3d-123456789abc', 'slots']],
      [['guardians']], [['guardians', 'lookup', 'all']], [['guardians', '3f1c1d2e-1111-4a2b-8c3d-123456789abc', 'students']],
      [['attendance']], [['attendance', 'sessions']], [['attendance', 'session', 'x']], [['attendance', 'students']], [['attendance', 'students', 'not-a-uuid']], [['attendance', 'students', '3f1c1d2e-1111-4a2b-8c3d-123456789abc', 'export']],
      [['finance']], [['finance', 'charges']], [['finance', 'receipts', 'not-a-uuid']], [['finance', 'receipts', '3f1c1d2e-1111-4a2b-8c3d-123456789abc', 'delete']], [['finance', 'students', '3f1c1d2e-1111-4a2b-8c3d-123456789abc']], [['finance', 'students', '3f1c1d2e-1111-4a2b-8c3d-123456789abc', 'dues', 'x']], [['finance', 'charges', '3f1c1d2e-1111-4a2b-8c3d-123456789abc']], [['finance', 'receipts', 'export', 'x']],
    ])('refuses %j', (seg) => expect(isProxyAllowed(seg)).toBe(false));
  });

  describe('CSRF', () => {
    it('lets safe methods through', () => expect(passesCsrf('GET', h({}), SELF)).toBe(true));
    it('needs the custom header and same origin for writes', () => {
      expect(passesCsrf('POST', h({ 'x-devora-request': '1', origin: SELF }), SELF)).toBe(true);
      expect(passesCsrf('PATCH', h({ origin: SELF }), SELF)).toBe(false);
      expect(passesCsrf('POST', h({ 'x-devora-request': '1', origin: 'https://evil.test' }), SELF)).toBe(false);
      expect(passesCsrf('DELETE', h({ 'x-devora-request': '1' }), SELF)).toBe(false);
      expect(passesCsrf('POST', h({ 'x-devora-request': '1', 'sec-fetch-site': 'same-origin' }), SELF)).toBe(true);
      expect(passesCsrf('POST', h({ 'x-devora-request': '1', 'sec-fetch-site': 'cross-site' }), SELF)).toBe(false);
    });
  });

  it('forwards the right-most forwarded IP only when it looks like an IP', () => {
    expect(clientIp('1.2.3.4, 10.0.0.1')).toBe('10.0.0.1');
    expect(clientIp('2001:db8::1')).toBe('2001:db8::1');
    expect(clientIp('<script>')).toBeNull();
    expect(clientIp(null)).toBeNull();
  });

  it('reads JWT expiry without trusting it for anything else', () => {
    const tok = (exp: number) => `x.${Buffer.from(JSON.stringify({ exp })).toString('base64url')}.y`;
    expect(secondsLeft(tok(1_000 + 60), 1_000_000)).toBe(60);
    expect(secondsLeft('garbage')).toBe(-1);
    expect(secondsLeft(undefined)).toBe(-1);
  });

  it('only allows same-site relative redirects', () => {
    expect(safeNext('/settings')).toBe('/settings');
    expect(safeNext('//evil.test')).toBe('/');
    expect(safeNext('/\\evil.test')).toBe('/');
    expect(safeNext('https://evil.test')).toBe('/');
    expect(safeNext('/api/v1/center')).toBe('/');
    expect(safeNext(null, '/login')).toBe('/login');
  });
});
