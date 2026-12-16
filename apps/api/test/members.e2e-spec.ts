import { INestApplication } from '@nestjs/common';
import {
  Actor, CenterFixture, addMember, api, bearer, createApp, createCenter, createPlatformAdmin, inCenter, prismaOf, resetDb,
} from './helpers';
import { withTenant, withoutTenant } from '../src/common/tenancy/tenant-context';

/** Team management: edit roles/branch scope and owner-issued password resets. */
describe('team (members)', () => {
  let app: INestApplication;
  let admin: Actor;
  let A: CenterFixture;
  let B: CenterFixture;

  const as = (actor: Actor, center: CenterFixture = A) => inCenter(actor, center.centerId);
  const ownerMembership = async (c: CenterFixture) =>
    (await api(app).get('/members').set(as(c.owner, c)).expect(200)).body.find((m: any) => m.user.id === c.owner.userId).id as string;

  beforeAll(async () => {
    app = await createApp();
    await resetDb(app);
    admin = await createPlatformAdmin(app);
    A = await createCenter(app, admin, 'team-a');
    B = await createCenter(app, admin, 'team-b');
  });
  afterAll(() => app.close());

  describe('edit roles and branch scope', () => {
    it('a new role works on the member\'s very next request; the change is audited', async () => {
      const m = await addMember(app, A, ['ACCOUNTANT']);
      expect((await api(app).get('/members').set(as(m))).body.code).toBe('FORBIDDEN');
      const res = await api(app).patch(`/members/${m.membershipId}`).set(as(A.owner)).send({ roles: ['STAFF'] }).expect(200);
      expect(res.body.roles).toEqual(['STAFF']);
      await api(app).get('/members').set(as(m)).expect(200);
      const logs = await withTenant(A.centerId, () => prismaOf(app).auditLog.findMany({ where: { action: 'member.update', entityId: m.membershipId } }));
      expect(logs).toHaveLength(1);
      expect((logs[0]!.before as any).roles).toEqual(['ACCOUNTANT']);
    });

    it('limits a member to chosen branches; refuses empty scopes and other centers\' branches', async () => {
      const m = await addMember(app, A, ['STAFF']);
      const empty = await api(app).patch(`/members/${m.membershipId}`).set(as(A.owner)).send({ allBranches: false, branchIds: [] });
      expect(empty.body.code).toBe('VALIDATION_FAILED');
      const foreign = await api(app).patch(`/members/${m.membershipId}`).set(as(A.owner)).send({ allBranches: false, branchIds: [B.branchId] });
      expect(foreign.status).toBe(404);
      const ok = await api(app).patch(`/members/${m.membershipId}`).set(as(A.owner)).send({ allBranches: false, branchIds: [A.branchId] }).expect(200);
      expect(ok.body).toMatchObject({ allBranches: false, branches: [{ branchId: A.branchId }] });
      const back = await api(app).patch(`/members/${m.membershipId}`).set(as(A.owner)).send({ allBranches: true }).expect(200);
      expect(back.body.branches).toEqual([]);
    });

    it('owners always cover every branch', async () => {
      const m = await addMember(app, A, ['STAFF']);
      const res = await api(app).patch(`/members/${m.membershipId}`).set(as(A.owner)).send({ roles: ['OWNER'], allBranches: false, branchIds: [A.branchId] });
      expect(res.body.code).toBe('VALIDATION_FAILED');
      const create = await api(app).post('/members').set(as(A.owner)).send({ name: 'مالك فرع', email: 'scoped-owner@center.test', roles: ['OWNER'], allBranches: false, branchIds: [A.branchId] });
      expect(create.body.code).toBe('VALIDATION_FAILED');
    });

    it('nobody changes their own roles', async () => {
      const id = await ownerMembership(A);
      const res = await api(app).patch(`/members/${id}`).set(as(A.owner)).send({ roles: ['OWNER', 'TEACHER'] });
      expect([res.status, res.body.code]).toEqual([400, 'CANNOT_CHANGE_OWN_ROLES']);
    });

    it('two owners demoting each other at once can never leave the center without an owner', async () => {
      // Either the loser is stopped inside the locked transaction (LAST_OWNER) or, if the winner
      // committed first, by the guard re-reading its now-demoted role (FORBIDDEN). Never both succeed.
      for (let round = 0; round < 3; round++) {
        const C = await createCenter(app, admin, `team-race-${round}`);
        const second = await addMember(app, C, ['OWNER']);
        const firstId = await ownerMembership(C);
        const [r1, r2] = await Promise.all([
          api(app).patch(`/members/${second.membershipId}`).set(as(C.owner, C)).send({ roles: ['STAFF'] }),
          api(app).patch(`/members/${firstId}`).set(as(second, C)).send({ roles: ['STAFF'] }),
        ]);
        expect([r1.status, r2.status].filter((s) => s === 200)).toHaveLength(1);
        expect(['LAST_OWNER', 'FORBIDDEN']).toContain([r1, r2].find((r) => r.status !== 200)!.body.code);
        const owners = await withTenant(C.centerId, () => prismaOf(app).membership.count({ where: { active: true, roles: { has: 'OWNER' } } }));
        expect(owners).toBe(1);
      }
    });

    it('solo plan: adding the teacher role counts against the one-teacher limit', async () => {
      const S = await createCenter(app, admin, 'team-solo');
      await withoutTenant(() => prismaOf(app).center.update({ where: { id: S.centerId }, data: { plan: 'solo' } }));
      await addMember(app, S, ['TEACHER']);
      const m = await addMember(app, S, ['STAFF']);
      const res = await api(app).patch(`/members/${m.membershipId}`).set(as(S.owner, S)).send({ roles: ['STAFF', 'TEACHER'] });
      expect([res.status, res.body.code]).toEqual([403, 'PLAN_LIMIT_REACHED']);
    });

    it('only owners edit members; never across centers', async () => {
      const staff = await addMember(app, A, ['STAFF']);
      const target = await addMember(app, A, ['TEACHER']);
      expect((await api(app).patch(`/members/${target.membershipId}`).set(as(staff)).send({ roles: ['STAFF'] })).body.code).toBe('FORBIDDEN');
      const other = await addMember(app, B, ['STAFF']);
      expect((await api(app).patch(`/members/${other.membershipId}`).set(as(A.owner)).send({ roles: ['ACCOUNTANT'] })).status).toBe(404);
    });
  });

  describe('password reset by the owner', () => {
    it('issues a one-time password, ends the member\'s sessions and forces a change', async () => {
      const m = await addMember(app, A, ['TEACHER']);
      const res = await api(app).post(`/members/${m.membershipId}/reset-password`).set(as(A.owner)).expect(200);
      expect(res.body.temporaryPassword).toEqual(expect.any(String));
      expect((await api(app).get('/auth/me').set(bearer(m))).body.code).toBe('SESSION_EXPIRED');
      expect((await api(app).post('/auth/login').send({ identifier: m.identifier, password: m.password })).body.code).toBe('INVALID_CREDENTIALS');
      const login = await api(app).post('/auth/login').send({ identifier: m.identifier, password: res.body.temporaryPassword }).expect(200);
      expect((await api(app).get('/rooms').set(inCenter({ token: login.body.accessToken }, A.centerId))).body.code).toBe('PASSWORD_CHANGE_REQUIRED');
      const logs = await withTenant(A.centerId, () => prismaOf(app).auditLog.findMany({ where: { action: 'member.resetPassword' } }));
      expect(logs.length).toBeGreaterThan(0);
      expect(JSON.stringify(logs)).not.toContain(res.body.temporaryPassword);
      expect(JSON.stringify(logs)).not.toMatch(/passwordHash|argon2/);
    });

    it('is refused for an account that also belongs to another center (no cross-center takeover)', async () => {
      const shared = await addMember(app, A, ['STAFF']);
      // B's owner adds the same person (existing account) to B.
      const inB = await api(app).post('/members').set(as(B.owner, B)).send({ name: 'مشترك', email: shared.identifier, roles: ['TEACHER'] }).expect(201);
      expect(inB.body.temporaryPassword).toBeNull();
      const fromA = await api(app).post(`/members/${shared.membershipId}/reset-password`).set(as(A.owner));
      expect([fromA.status, fromA.body.code]).toEqual([409, 'MEMBER_IN_OTHER_CENTER']);
      const fromB = await api(app).post(`/members/${inB.body.member.id}/reset-password`).set(as(B.owner, B));
      expect(fromB.body.code).toBe('MEMBER_IN_OTHER_CENTER');
      // The account still works with its own password.
      await api(app).get('/auth/me').set(bearer(shared)).expect(200);
    });

    it('not for yourself, not for staff, not across centers', async () => {
      expect((await api(app).post(`/members/${await ownerMembership(A)}/reset-password`).set(as(A.owner))).body.code).toBe('FORBIDDEN');
      const staff = await addMember(app, A, ['STAFF']);
      const target = await addMember(app, A, ['TEACHER']);
      expect((await api(app).post(`/members/${target.membershipId}/reset-password`).set(as(staff))).body.code).toBe('FORBIDDEN');
      const other = await addMember(app, B, ['TEACHER']);
      expect((await api(app).post(`/members/${other.membershipId}/reset-password`).set(as(A.owner))).status).toBe(404);
    });
  });
});
