import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { TenantViolationError } from '../src/common/tenancy/tenant.extension';
import { withTenant, withoutTenant, runWithContext } from '../src/common/tenancy/tenant-context';
import {
  Actor, CenterFixture, addMember, api, bearer, call, collectRoutes, createApp, createCenter,
  createPlatformAdmin, inCenter, prismaOf, resetDb,
} from './helpers';

/**
 * THE most important suite: center A must never read or change center B's data,
 * through any endpoint or any Prisma query. Never weaken these assertions.
 */
describe('tenant isolation', () => {
  let app: INestApplication;
  let admin: Actor;
  let A: CenterFixture;
  let B: CenterFixture;
  let staffB: Actor & { membershipId: string };

  beforeAll(async () => {
    app = await createApp();
    await resetDb(app);
    admin = await createPlatformAdmin(app);
    A = await createCenter(app, admin, 'a');
    B = await createCenter(app, admin, 'b');
    staffB = await addMember(app, B, ['STAFF']);
    await addMember(app, A, ['TEACHER']);
  });
  afterAll(() => app.close());

  describe('HTTP', () => {
    it('every center-scoped route rejects a member of A asking for center B', async () => {
      const routes = collectRoutes(app).filter((r) => r.rule?.kind === 'roles');
      expect(routes.length).toBeGreaterThan(0);
      for (const route of routes) {
        const res = await call(app, route, staffB.membershipId).set(inCenter(A.owner, B.centerId)).send({});
        expect({ route: `${route.method} ${route.path}`, status: res.status, code: res.body.code }).toEqual({
          route: `${route.method} ${route.path}`,
          status: 403,
          code: 'CENTER_ACCESS_DENIED',
        });
      }
    });

    it('rejects unknown, malformed and missing center ids', async () => {
      expect((await api(app).get('/members').set(inCenter(A.owner, randomUUID()))).body.code).toBe('CENTER_ACCESS_DENIED');
      expect((await api(app).get('/members').set(inCenter(A.owner, "x' OR 1=1 --"))).body.code).toBe('CENTER_ACCESS_DENIED');
      expect((await api(app).get('/members').set(bearer(A.owner))).body.code).toBe('CENTER_REQUIRED');
    });

    it('lists only the own center members', async () => {
      const res = await api(app).get('/members').set(inCenter(A.owner, A.centerId)).expect(200);
      const userIds = res.body.map((m: any) => m.user.id);
      expect(userIds).toContain(A.owner.userId);
      expect(userIds).not.toContain(B.owner.userId);
      expect(userIds).not.toContain(staffB.userId);
    });

    it('cannot mutate a center B record by id while acting in center A', async () => {
      const res = await api(app).post(`/members/${staffB.membershipId}/deactivate`).set(inCenter(A.owner, A.centerId));
      expect(res.status).toBe(404);
      expect(res.body.code).toBe('NOT_FOUND');
      // B's staff is untouched and still works.
      await api(app).get('/members').set(inCenter(staffB, B.centerId)).expect(200);
    });

    it('GET /center returns only the current center and its branches', async () => {
      const res = await api(app).get('/center').set(inCenter(A.owner, A.centerId)).expect(200);
      expect(res.body.id).toBe(A.centerId);
      expect(res.body.branches.map((b: any) => b.id)).toEqual([A.branchId]);
      expect(res.body.multiBranch).toBe(false);
    });

    it('cannot attach a center B branch to a center A member', async () => {
      const res = await api(app)
        .post('/members')
        .set(inCenter(A.owner, A.centerId))
        .send({ name: 'عضو', email: 'cross-branch@center.test', roles: ['STAFF'], allBranches: false, branchIds: [B.branchId] });
      expect(res.status).toBe(404);
    });
  });

  describe('Prisma extension', () => {
    const db = () => prismaOf(app);

    it('throws on tenant models when there is no center in context', async () => {
      await expect(db().membership.findMany()).rejects.toThrow(TenantViolationError);
      await expect(runWithContext({}, () => db().branch.count())).rejects.toThrow(TenantViolationError);
    });

    it('scopes reads to the context center', async () => {
      const rows = await withTenant(A.centerId, () => db().membership.findMany());
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((r) => r.centerId === A.centerId)).toBe(true);
      const foreign = await withTenant(A.centerId, () => db().membership.findUnique({ where: { id: staffB.membershipId } }));
      expect(foreign).toBeNull();
      expect(await withTenant(A.centerId, () => db().branch.count({ where: { id: B.branchId } }))).toBe(0);
    });

    it('refuses explicit filters, creates and updates that target another center', async () => {
      await expect(withTenant(A.centerId, () => db().branch.findMany({ where: { centerId: B.centerId } }))).rejects.toThrow(TenantViolationError);
      await expect(withTenant(A.centerId, () => db().branch.create({ data: { centerId: B.centerId, name: 'x' } }))).rejects.toThrow(TenantViolationError);
      await expect(
        withTenant(A.centerId, () => db().branch.update({ where: { id: A.branchId }, data: { centerId: B.centerId } })),
      ).rejects.toThrow(TenantViolationError);
    });

    it('update/delete of a foreign row affects nothing', async () => {
      await expect(withTenant(A.centerId, () => db().branch.update({ where: { id: B.branchId }, data: { name: 'hacked' } }))).rejects.toMatchObject({ code: 'P2025' });
      const r = await withTenant(A.centerId, () => db().membership.updateMany({ where: { id: staffB.membershipId }, data: { active: false } }));
      expect(r.count).toBe(0);
      const branchB = await withTenant(B.centerId, () => db().branch.findUniqueOrThrow({ where: { id: B.branchId } }));
      expect(branchB.name).not.toBe('hacked');
    });

    it('injects centerId on create', async () => {
      const branch = await withTenant(A.centerId, () => db().branch.create({ data: { name: 'فرع جديد' } as any }));
      expect(branch.centerId).toBe(A.centerId);
    });

    it('global models cannot reach tenant rows through relations outside withoutTenant()', async () => {
      await expect(
        withTenant(A.centerId, () => db().user.findUnique({ where: { id: B.owner.userId }, include: { memberships: true } })),
      ).rejects.toThrow(TenantViolationError);
      await expect(
        withTenant(A.centerId, () => db().center.findUnique({ where: { id: B.centerId }, select: { branches: true } })),
      ).rejects.toThrow(TenantViolationError);
      await expect(
        withTenant(A.centerId, () => db().membership.findMany({ include: { user: { include: { memberships: true } } } })),
      ).rejects.toThrow(TenantViolationError);
    });

    it('audit log is append-only, even outside tenant enforcement', async () => {
      const log = await withTenant(A.centerId, () => db().auditLog.findFirstOrThrow());
      await expect(withTenant(A.centerId, () => db().auditLog.update({ where: { id: log.id }, data: { action: 'x' } }))).rejects.toThrow(TenantViolationError);
      await expect(withoutTenant(() => db().auditLog.deleteMany())).rejects.toThrow(TenantViolationError);
    });

    it('composite foreign keys block cross-center references at the database level', async () => {
      const membershipA = await withTenant(A.centerId, () => db().membership.findFirstOrThrow());
      await expect(
        withoutTenant(() => db().membershipBranch.create({ data: { centerId: A.centerId, membershipId: membershipA.id, branchId: B.branchId } })),
      ).rejects.toMatchObject({ code: 'P2003' });
    });
  });
});
