import { INestApplication } from '@nestjs/common';
import { authenticator } from 'otplib';
import { withoutTenant } from '../src/common/tenancy/tenant-context';
import {
  Actor, CenterFixture, NEW_PASSWORD, addMember, api, bearer, createApp, createCenter, createPlatformAdmin, inCenter, prismaOf, resetDb,
} from './helpers';

describe('authentication', () => {
  let app: INestApplication;
  let admin: Actor;
  let A: CenterFixture;

  beforeAll(async () => {
    app = await createApp();
    await resetDb(app);
    admin = await createPlatformAdmin(app);
    A = await createCenter(app, admin, 'auth');
  });
  afterAll(() => app.close());

  it('health is public', async () => {
    await api(app).get('/health').expect(200, { status: 'ok' });
  });

  it('new centers get a random owner password that must be changed, never a fixed default', async () => {
    const r1 = await api(app).post('/platform/centers').set(bearer(admin)).send({ name: 'سنتر 1', slug: 'pw-one', ownerName: 'مالك', ownerEmail: 'pw1@center.test' }).expect(201);
    const r2 = await api(app).post('/platform/centers').set(bearer(admin)).send({ name: 'سنتر 2', slug: 'pw-two', ownerName: 'مالك', ownerEmail: 'pw2@center.test' }).expect(201);
    expect(r1.body.temporaryPassword).toHaveLength(12);
    expect(r1.body.temporaryPassword).not.toBe(r2.body.temporaryPassword);
    const user = await withoutTenant(() => prismaOf(app).user.findUniqueOrThrow({ where: { email: 'pw1@center.test' } }));
    expect(user.mustChangePassword).toBe(true);
    expect(user.passwordHash).not.toContain(r1.body.temporaryPassword);
  });

  it('mustChangePassword blocks everything except the password change', async () => {
    const res = await api(app).post('/members').set(inCenter(A.owner, A.centerId)).send({ name: 'جديد', email: 'mustchange@center.test', roles: ['STAFF'] }).expect(201);
    const login = await api(app).post('/auth/login').send({ identifier: 'mustchange@center.test', password: res.body.temporaryPassword }).expect(200);
    const token = { token: login.body.accessToken };
    expect((await api(app).get('/center').set(inCenter(token, A.centerId))).body.code).toBe('PASSWORD_CHANGE_REQUIRED');
    await api(app).get('/auth/me').set(bearer(token)).expect(200);
    const weak = await api(app).post('/auth/change-password').set(bearer(token)).send({ currentPassword: res.body.temporaryPassword, newPassword: 'short' });
    expect(weak.body.code).toBe('PASSWORD_TOO_WEAK');
    const same = await api(app).post('/auth/change-password').set(bearer(token)).send({ currentPassword: res.body.temporaryPassword, newPassword: res.body.temporaryPassword });
    expect(same.body.code).toBe('PASSWORD_REUSED');
    await api(app).post('/auth/change-password').set(bearer(token)).send({ currentPassword: res.body.temporaryPassword, newPassword: NEW_PASSWORD }).expect(204);
    await api(app).get('/center').set(inCenter(token, A.centerId)).expect(200);
  });

  describe('owner 2FA', () => {
    it('an owner without 2FA is blocked until it is set up', async () => {
      const r = await api(app).post('/platform/centers').set(bearer(admin)).send({ name: 'سنتر', slug: 'twofa', ownerName: 'مالك', ownerEmail: 'twofa@center.test' }).expect(201);
      const login = await api(app).post('/auth/login').send({ identifier: 'twofa@center.test', password: r.body.temporaryPassword }).expect(200);
      const t = { token: login.body.accessToken };
      await api(app).post('/auth/change-password').set(bearer(t)).send({ currentPassword: r.body.temporaryPassword, newPassword: NEW_PASSWORD }).expect(204);
      const blocked = await api(app).get('/center').set(inCenter(t, r.body.center.id));
      expect(blocked.body.code).toBe('TWO_FACTOR_SETUP_REQUIRED');
      const setup = await api(app).post('/auth/2fa/setup').set(bearer(t)).expect(200);
      expect(setup.body.otpauthUrl).toMatch(/^otpauth:\/\/totp\//);
      const bad = await api(app).post('/auth/2fa/enable').set(bearer(t)).send({ code: '000000' });
      expect(bad.body.code).toBe('TWO_FACTOR_INVALID_CODE');
      await api(app).post('/auth/2fa/enable').set(bearer(t)).send({ code: authenticator.generate(setup.body.secret) }).expect(204);
      await api(app).get('/center').set(inCenter(t, r.body.center.id)).expect(200);
      const stored = await withoutTenant(() => prismaOf(app).user.findUniqueOrThrow({ where: { email: 'twofa@center.test' } }));
      expect(stored.totpSecretEnc).not.toContain(setup.body.secret);
    });

    it('next login requires the TOTP code before any token is issued', async () => {
      const login = await api(app).post('/auth/login').send({ identifier: A.owner.identifier, password: A.owner.password }).expect(200);
      expect(login.body).toEqual({ status: 'TWO_FACTOR_REQUIRED', challengeToken: expect.any(String) });
      // The challenge token is not an access token.
      expect((await api(app).get('/auth/me').set({ Authorization: `Bearer ${login.body.challengeToken}` })).status).toBe(401);
      const wrong = await api(app).post('/auth/2fa/verify').send({ challengeToken: login.body.challengeToken, code: '123456' });
      expect(wrong.body.code).toBe('TWO_FACTOR_INVALID_CODE');
      const ok = await api(app).post('/auth/2fa/verify').send({ challengeToken: login.body.challengeToken, code: authenticator.generate(A.owner.totpSecret!) }).expect(200);
      await api(app).get('/center').set(inCenter({ token: ok.body.accessToken }, A.centerId)).expect(200);
    });

    it('a member promoted to OWNER must set up 2FA before continuing', async () => {
      const m = await addMember(app, A, ['STAFF']);
      await api(app).get('/center').set(inCenter(m, A.centerId)).expect(200);
      await withoutTenant(() => prismaOf(app).membership.update({ where: { id: m.membershipId }, data: { roles: ['STAFF', 'OWNER'] } }));
      expect((await api(app).get('/center').set(inCenter(m, A.centerId))).body.code).toBe('TWO_FACTOR_SETUP_REQUIRED');
    });

    it('2FA cannot be set up twice', async () => {
      expect((await api(app).post('/auth/2fa/setup').set(bearer(A.owner))).body.code).toBe('TWO_FACTOR_ALREADY_ENABLED');
    });
  });

  describe('login protection', () => {
    it('wrong password and unknown accounts get the same answer', async () => {
      const a = await api(app).post('/auth/login').send({ identifier: 'nobody@center.test', password: 'whatever123' });
      const b = await api(app).post('/auth/login').send({ identifier: A.owner.identifier, password: 'wrong-password-1' });
      expect(a.status).toBe(401);
      expect(a.body).toEqual(b.body);
      expect(a.body.code).toBe('INVALID_CREDENTIALS');
    });

    it('locks the account after repeated failures, even for the right password', async () => {
      const m = await addMember(app, A, ['TEACHER']);
      for (let i = 0; i < 4; i++) {
        expect((await api(app).post('/auth/login').send({ identifier: m.identifier, password: `bad-password-${i}` })).body.code).toBe('INVALID_CREDENTIALS');
      }
      expect((await api(app).post('/auth/login').send({ identifier: m.identifier, password: 'bad-password-5' })).body.code).toBe('ACCOUNT_LOCKED');
      const right = await api(app).post('/auth/login').send({ identifier: m.identifier, password: m.password });
      expect(right.status).toBe(429);
      expect(right.body.code).toBe('ACCOUNT_LOCKED');
    });

    it('validates input and rejects unknown fields', async () => {
      const res = await api(app).post('/auth/login').send({ identifier: 'a@b.co', password: 'x', isPlatformAdmin: true });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
    });

    it('returns translated messages (Arabic default, English on request)', async () => {
      const ar = await api(app).post('/auth/login').send({ identifier: 'nobody@x.test', password: 'whatever123' });
      const en = await api(app).post('/auth/login').set('Accept-Language', 'en').send({ identifier: 'nobody@x.test', password: 'whatever123' });
      expect(ar.body.message).toMatch(/[؀-ۿ]/);
      expect(en.body.message).toBe('Incorrect email, phone or password.');
    });
  });

  describe('sessions', () => {
    it('refresh rotates the token; the old one stops working', async () => {
      const m = await addMember(app, A, ['STAFF']);
      const r1 = await api(app).post('/auth/refresh').send({ refreshToken: m.refreshToken }).expect(200);
      expect((await api(app).post('/auth/refresh').send({ refreshToken: m.refreshToken })).body.code).toBe('SESSION_EXPIRED');
      await api(app).get('/auth/me').set(bearer({ token: r1.body.accessToken })).expect(200);
    });

    it('logout revokes the session immediately (access token too)', async () => {
      const m = await addMember(app, A, ['STAFF']);
      await api(app).post('/auth/logout').set(bearer(m)).expect(204);
      expect((await api(app).get('/auth/me').set(bearer(m))).body.code).toBe('SESSION_EXPIRED');
      expect((await api(app).post('/auth/refresh').send({ refreshToken: m.refreshToken })).body.code).toBe('SESSION_EXPIRED');
    });

    it('changing the password signs out other sessions', async () => {
      const m = await addMember(app, A, ['STAFF']);
      const other = await api(app).post('/auth/login').send({ identifier: m.identifier, password: m.password }).expect(200);
      await api(app).post('/auth/change-password').set(bearer(m)).send({ currentPassword: m.password, newPassword: 'AnotherPass2027' }).expect(204);
      expect((await api(app).get('/auth/me').set(bearer({ token: other.body.accessToken }))).body.code).toBe('SESSION_EXPIRED');
      await api(app).get('/auth/me').set(bearer(m)).expect(200);
    });

    it('logs in by Egyptian mobile number too', async () => {
      const res = await api(app).post('/members').set(inCenter(A.owner, A.centerId)).send({ name: 'موبايل', phone: '+20 100 111 2233', roles: ['TEACHER'] }).expect(201);
      await api(app).post('/auth/login').send({ identifier: '01001112233', password: res.body.temporaryPassword }).expect(200);
    });
  });

  describe('device limit (solo plan = two devices per account)', () => {
    let S: CenterFixture;
    const login = (m: Actor) => api(app).post('/auth/login').send({ identifier: m.identifier, password: m.password }).expect(200).then((r) => r.body);
    const me = (token: string) => api(app).get('/auth/me').set(bearer({ token }));
    const openSessions = (userId: string) =>
      withoutTenant(() => prismaOf(app).session.count({ where: { userId, revokedAt: null } }));

    beforeAll(async () => {
      S = await createCenter(app, admin, 'solo-devices');
      await withoutTenant(() => prismaOf(app).center.update({ where: { id: S.centerId }, data: { plan: 'solo' } }));
    });

    it('a third sign-in closes the oldest session at once, with a clear reason', async () => {
      const m = await addMember(app, S, ['STAFF']); // its own first session counts as device 1
      const second = await login(m);
      const third = await login(m);
      const old = await me(m.token);
      expect([old.status, old.body.code]).toEqual([401, 'SESSION_REPLACED']);
      expect((await api(app).post('/auth/refresh').send({ refreshToken: m.refreshToken })).body.code).toBe('SESSION_REPLACED');
      await me(second.accessToken).expect(200);
      await me(third.accessToken).expect(200);
      expect(await openSessions(m.userId)).toBe(2);
    });

    it('closes the least recently used session, not simply the oldest', async () => {
      const m = await addMember(app, S, ['STAFF']);
      const second = await login(m);
      // The first device keeps working (refresh) → the idle second device is the one that goes.
      const refreshed = await api(app).post('/auth/refresh').send({ refreshToken: m.refreshToken }).expect(200);
      await login(m);
      await me(refreshed.body.accessToken).expect(200);
      expect((await me(second.accessToken)).body.code).toBe('SESSION_REPLACED');
    });

    it('concurrent sign-ins never leave more than two devices open', async () => {
      const m = await addMember(app, S, ['STAFF']);
      await Promise.all([1, 2, 3, 4, 5].map(() => login(m)));
      expect(await openSessions(m.userId)).toBe(2);
    });

    it('the limit follows the strictest center; other plans are unlimited', async () => {
      const free = await addMember(app, A, ['STAFF']); // A is not on the solo plan
      await login(free);
      await login(free);
      await me(free.token).expect(200);
      expect(await openSessions(free.userId)).toBe(3);
    });

    it('a normal sign-out still reads as an ended session, not a replaced one', async () => {
      const m = await addMember(app, S, ['STAFF']);
      await api(app).post('/auth/logout').set(bearer(m)).expect(204);
      expect((await me(m.token)).body.code).toBe('SESSION_EXPIRED');
    });
  });
});

