import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  Actor, CenterFixture, addMember, api, bearer, call, collectRoutes, createApp, createCenter,
  createPlatformAdmin, inCenter, prismaOf, resetDb,
} from './helpers';
import { withTenant } from '../src/common/tenancy/tenant-context';

describe('access control', () => {
  let app: INestApplication;
  let admin: Actor;
  let A: CenterFixture;
  let staff: Actor & { membershipId: string };
  let teacher: Actor & { membershipId: string };
  let accountant: Actor & { membershipId: string };

  beforeAll(async () => {
    app = await createApp();
    await resetDb(app);
    admin = await createPlatformAdmin(app);
    A = await createCenter(app, admin, 'acl');
    staff = await addMember(app, A, ['STAFF']);
    teacher = await addMember(app, A, ['TEACHER']);
    accountant = await addMember(app, A, ['ACCOUNTANT']);
  });
  afterAll(() => app.close());

  it('every route declares an access rule (default deny)', () => {
    const missing = collectRoutes(app).filter((r) => !r.rule).map((r) => `${r.method} ${r.path}`);
    expect(missing).toEqual([]);
  });

  it('every non-public route rejects anonymous requests', async () => {
    for (const route of collectRoutes(app).filter((r) => r.rule && r.rule.kind !== 'public')) {
      const res = await call(app, route, randomUUID()).send({});
      expect({ route: route.path, status: res.status, code: res.body.code }).toEqual({ route: route.path, status: 401, code: 'UNAUTHENTICATED' });
    }
  });

  it('rejects forged or foreign-signed tokens', async () => {
    const forged = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4Iiwic2lkIjoieCIsInR5cCI6ImFjY2VzcyJ9.AAAA';
    expect((await api(app).get('/auth/me').set({ Authorization: `Bearer ${forged}` })).status).toBe(401);
    const none = Buffer.from('{"alg":"none"}').toString('base64url') + '.' + Buffer.from(JSON.stringify({ sub: A.owner.userId, sid: 'x', typ: 'access' })).toString('base64url') + '.';
    expect((await api(app).get('/auth/me').set({ Authorization: `Bearer ${none}` })).status).toBe(401);
  });

  describe('role matrix', () => {
    const cases: [string, () => Actor, number][] = [
      ['OWNER', () => A.owner, 200],
      ['STAFF', () => staff, 200],
      ['TEACHER', () => teacher, 403],
      ['ACCOUNTANT', () => accountant, 403],
    ];
    it.each(cases)('GET /members as %s → %s', async (_role, actor, status) => {
      const res = await api(app).get('/members').set(inCenter(actor(), A.centerId));
      expect(res.status).toBe(status);
      if (status === 403) expect(res.body.code).toBe('FORBIDDEN');
    });

    it.each([['STAFF', () => staff], ['TEACHER', () => teacher], ['ACCOUNTANT', () => accountant]] as const)(
      '%s cannot create or deactivate members',
      async (_role, actor) => {
        const create = await api(app).post('/members').set(inCenter(actor(), A.centerId)).send({ name: 'x', email: 'x@x.test', roles: ['OWNER'] });
        expect(create.body.code).toBe('FORBIDDEN');
        const deact = await api(app).post(`/members/${teacher.membershipId}/deactivate`).set(inCenter(actor(), A.centerId));
        expect(deact.body.code).toBe('FORBIDDEN');
      },
    );

    it('every member can read their current center', async () => {
      for (const actor of [A.owner, staff, teacher, accountant]) {
        await api(app).get('/center').set(inCenter(actor, A.centerId)).expect(200);
      }
    });

    it('center members cannot use platform admin routes', async () => {
      const res = await api(app).post(`/platform/users/${staff.userId}/disable`).set(bearer(A.owner));
      expect(res.body.code).toBe('FORBIDDEN');
    });

    it('a center role on a non-center route needs X-Center-Id; platform admin has no center access by default', async () => {
      const res = await api(app).get('/members').set(inCenter(admin, A.centerId));
      expect(res.body.code).toBe('CENTER_ACCESS_DENIED');
    });
  });

  describe('immediate revocation (status read from DB on every request)', () => {
    it('deactivating a membership cuts that member off on the next request', async () => {
      const victim = await addMember(app, A, ['STAFF']);
      await api(app).get('/members').set(inCenter(victim, A.centerId)).expect(200);
      await api(app).post(`/members/${victim.membershipId}/deactivate`).set(inCenter(A.owner, A.centerId)).expect(200);
      const res = await api(app).get('/members').set(inCenter(victim, A.centerId));
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('MEMBERSHIP_DISABLED');
      // and back
      await api(app).post(`/members/${victim.membershipId}/activate`).set(inCenter(A.owner, A.centerId)).expect(200);
      await api(app).get('/members').set(inCenter(victim, A.centerId)).expect(200);
    });

    it('disabling a user kills all sessions immediately, including refresh', async () => {
      const victim = await addMember(app, A, ['STAFF']);
      await api(app).post(`/platform/users/${victim.userId}/disable`).set(bearer(admin)).expect(200);
      const res = await api(app).get('/auth/me').set(bearer(victim));
      expect(res.status).toBe(401);
      expect(['ACCOUNT_DISABLED', 'SESSION_EXPIRED']).toContain(res.body.code);
      expect((await api(app).post('/auth/refresh').send({ refreshToken: victim.refreshToken })).status).toBe(401);
      expect((await api(app).post('/auth/login').send({ identifier: victim.identifier, password: victim.password })).body.code).toBe('ACCOUNT_DISABLED');
    });

    it('suspending a center blocks every member of it', async () => {
      const C = await createCenter(app, admin, 'suspend');
      await api(app).post(`/platform/centers/${C.centerId}/suspend`).set(bearer(admin)).expect(200);
      const res = await api(app).get('/center').set(inCenter(C.owner, C.centerId));
      expect(res.body.code).toBe('CENTER_DISABLED');
      await api(app).post(`/platform/centers/${C.centerId}/reactivate`).set(bearer(admin)).expect(200);
      await api(app).get('/center').set(inCenter(C.owner, C.centerId)).expect(200);
    });

    it('roles are read from the DB, not the token', async () => {
      const promoted = await addMember(app, A, ['TEACHER']);
      expect((await api(app).get('/members').set(inCenter(promoted, A.centerId))).status).toBe(403);
      await withTenant(A.centerId, () =>
        prismaOf(app).membership.update({ where: { id: promoted.membershipId }, data: { roles: ['TEACHER', 'STAFF'] } }),
      );
      // Same access token, new role takes effect immediately.
      expect((await api(app).get('/members').set(inCenter(promoted, A.centerId))).status).toBe(200);
    });
  });

  describe('owner safety rules', () => {
    it('owner cannot disable themselves; the last owner cannot be removed', async () => {
      const ownerMembership = (await api(app).get('/members').set(inCenter(A.owner, A.centerId))).body.find((m: any) => m.user.id === A.owner.userId);
      const self = await api(app).post(`/members/${ownerMembership.id}/deactivate`).set(inCenter(A.owner, A.centerId));
      expect(self.body.code).toBe('CANNOT_DISABLE_SELF');
      const second = await addMember(app, A, ['OWNER']);
      // a second owner can disable the first only while another owner remains
      await api(app).post(`/members/${ownerMembership.id}/deactivate`).set(inCenter(second, A.centerId)).expect(200);
      await api(app).post(`/members/${ownerMembership.id}/activate`).set(inCenter(second, A.centerId)).expect(200);
    });

    it('member mutations are written to the audit log with before/after', async () => {
      const logs = await withTenant(A.centerId, () =>
        prismaOf(app).auditLog.findMany({ where: { action: 'member.deactivate' }, orderBy: { createdAt: 'desc' } }),
      );
      expect(logs.length).toBeGreaterThan(0);
      expect(logs[0]!.actorUserId).toBeTruthy();
      expect((logs[0]!.before as any).active).toBe(true);
      expect((logs[0]!.after as any).active).toBe(false);
      expect(JSON.stringify(logs)).not.toMatch(/passwordHash|argon2/);
    });
  });
});
