import { INestApplication } from '@nestjs/common';
import {
  Actor, CenterFixture, addMember, api, createApp, createCenter, createPlatformAdmin, inCenter, prismaOf, resetDb,
} from './helpers';
import { withTenant, withoutTenant } from '../src/common/tenancy/tenant-context';

/** Slice 3: center settings, branches and rooms — limits, roles, branch scope and isolation. */
describe('center, branches and rooms', () => {
  let app: INestApplication;
  let admin: Actor;
  let A: CenterFixture;
  let B: CenterFixture;
  let staff: Actor & { membershipId: string };
  let teacher: Actor & { membershipId: string };
  let accountant: Actor & { membershipId: string };

  const as = (actor: Actor, center: CenterFixture = A) => inCenter(actor, center.centerId);
  const setPlan = (center: CenterFixture, plan: string) =>
    withoutTenant(() => prismaOf(app).center.update({ where: { id: center.centerId }, data: { plan } }));
  const auditCount = (center: CenterFixture, action: string) =>
    withTenant(center.centerId, () => prismaOf(app).auditLog.count({ where: { action } }));

  beforeAll(async () => {
    app = await createApp();
    await resetDb(app);
    admin = await createPlatformAdmin(app);
    A = await createCenter(app, admin, 'loc-a');
    B = await createCenter(app, admin, 'loc-b');
    staff = await addMember(app, A, ['STAFF']);
    teacher = await addMember(app, A, ['TEACHER']);
    accountant = await addMember(app, A, ['ACCOUNTANT']);
  });
  afterAll(() => app.close());

  describe('center settings', () => {
    it('owner updates name, locale and numerals; the change is audited', async () => {
      const res = await api(app).patch('/center').set(as(A.owner)).send({ name: '  سنتر   النخبة ', defaultLocale: 'en', numeralSystem: 'ARABIC_INDIC' }).expect(200);
      expect(res.body).toMatchObject({ id: A.centerId, name: 'سنتر النخبة', defaultLocale: 'en', numeralSystem: 'ARABIC_INDIC' });
      expect(await auditCount(A, 'center.update')).toBe(1);
      const other = await api(app).get('/center').set(as(B.owner, B)).expect(200);
      expect(other.body.name).not.toBe('سنتر النخبة');
    });

    it('rejects platform-only and unknown fields', async () => {
      for (const body of [{ plan: 'network' }, { slug: 'x' }, { timezone: 'UTC' }, { numeralSystem: 'ROMAN' }, { defaultLocale: 'fr' }]) {
        const res = await api(app).patch('/center').set(as(A.owner)).send(body);
        expect({ body, code: res.body.code }).toEqual({ body, code: 'VALIDATION_FAILED' });
      }
    });

    it.each([['STAFF', () => staff], ['TEACHER', () => teacher], ['ACCOUNTANT', () => accountant]] as const)('%s cannot change settings', async (_r, actor) => {
      expect((await api(app).patch('/center').set(as(actor())).send({ name: 'x x' })).body.code).toBe('FORBIDDEN');
    });
  });

  describe('branches', () => {
    let second: string;

    it('owner adds a branch; the center becomes multi-branch', async () => {
      const res = await api(app).post('/branches').set(as(A.owner)).send({ name: 'فرع المعادي', address: 'شارع 9', phone: '0225250000' }).expect(201);
      second = res.body.id;
      expect(res.body).toMatchObject({ name: 'فرع المعادي', active: true, activeRooms: 0 });
      const center = await api(app).get('/center').set(as(A.owner)).expect(200);
      expect(center.body.multiBranch).toBe(true);
      expect(await auditCount(A, 'branch.create')).toBe(1);
    });

    it('edit clears address and phone with empty strings; a bad phone is refused', async () => {
      const bad = await api(app).patch(`/branches/${second}`).set(as(A.owner)).send({ phone: 'call me' });
      expect([bad.status, bad.body.code]).toEqual([400, 'VALIDATION_FAILED']);
      const res = await api(app).patch(`/branches/${second}`).set(as(A.owner)).send({ address: '', phone: '' }).expect(200);
      expect(res.body).toMatchObject({ address: null, phone: null });
      await api(app).patch(`/branches/${second}`).set(as(A.owner)).send({ address: 'شارع 9', phone: '0225250000' }).expect(200);
    });

    it('enforces the plan branch limit (trial = 2 active)', async () => {
      const res = await api(app).post('/branches').set(as(A.owner)).send({ name: 'فرع تالت' });
      expect([res.status, res.body.code]).toEqual([403, 'PLAN_LIMIT_REACHED']);
    });

    it('concurrent creates never overshoot the limit', async () => {
      await setPlan(A, 'center'); // 3 branches → exactly one slot left
      const results = await Promise.all(
        [1, 2, 3, 4].map((i) => api(app).post('/branches').set(as(A.owner)).send({ name: `فرع متوازي ${i}` })),
      );
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      expect(results.filter((r) => r.body.code === 'PLAN_LIMIT_REACHED')).toHaveLength(3);
      expect(await withTenant(A.centerId, () => prismaOf(app).branch.count({ where: { active: true } }))).toBe(3);
    });

    it('rejects a duplicate name (spaces and case ignored)', async () => {
      await setPlan(A, 'network');
      const res = await api(app).post('/branches').set(as(A.owner)).send({ name: ' فرع   المعادي ' });
      expect([res.status, res.body.code]).toEqual([409, 'NAME_TAKEN']);
      const renamed = await api(app).patch(`/branches/${second}`).set(as(A.owner)).send({ name: 'Main' });
      expect(renamed.status).toBe(200);
      const clash = await api(app).post('/branches').set(as(A.owner)).send({ name: 'MAIN' });
      expect(clash.body.code).toBe('NAME_TAKEN');
    });

    it('a name used by another center is fine', async () => {
      await api(app).post('/branches').set(as(B.owner, B)).send({ name: 'Main' }).expect(201);
    });

    it('re-activation is also bounded by the plan', async () => {
      await setPlan(A, 'center');
      const list = await api(app).get('/branches').set(as(A.owner)).expect(200);
      const active = list.body.filter((b: any) => b.active);
      expect(active).toHaveLength(3);
      await api(app).post(`/branches/${second}/deactivate`).set(as(A.owner)).expect(200);
      await api(app).post('/branches').set(as(A.owner)).send({ name: 'فرع بديل' }).expect(201);
      const again = await api(app).post(`/branches/${second}/activate`).set(as(A.owner));
      expect(again.body.code).toBe('PLAN_LIMIT_REACHED');
      await setPlan(A, 'network');
      await api(app).post(`/branches/${second}/activate`).set(as(A.owner)).expect(200);
    });

    it('the last active branch cannot be deactivated', async () => {
      const res = await api(app).post(`/branches/${B.branchId}/deactivate`).set(as(B.owner, B)).expect(200);
      expect(res.body.active).toBe(false);
      const list = await api(app).get('/branches').set(as(B.owner, B)).expect(200);
      const last = list.body.find((b: any) => b.active);
      const blocked = await api(app).post(`/branches/${last.id}/deactivate`).set(as(B.owner, B));
      expect([blocked.status, blocked.body.code]).toEqual([400, 'LAST_ACTIVE_BRANCH']);
      await api(app).post(`/branches/${B.branchId}/activate`).set(as(B.owner, B)).expect(200);
    });

    it('only the owner manages branches; staff can read them', async () => {
      await api(app).get('/branches').set(as(staff)).expect(200);
      for (const actor of [staff, teacher, accountant]) {
        expect((await api(app).post('/branches').set(as(actor)).send({ name: 'x x' })).body.code).toBe('FORBIDDEN');
        expect((await api(app).patch(`/branches/${second}`).set(as(actor)).send({ name: 'x x' })).body.code).toBe('FORBIDDEN');
        expect((await api(app).post(`/branches/${second}/deactivate`).set(as(actor))).body.code).toBe('FORBIDDEN');
      }
      expect((await api(app).get('/branches').set(as(teacher))).body.code).toBe('FORBIDDEN');
    });

    it('cannot read or change another center branch by id', async () => {
      const patch = await api(app).patch(`/branches/${B.branchId}`).set(as(A.owner)).send({ name: 'hacked' });
      expect([patch.status, patch.body.code]).toEqual([404, 'NOT_FOUND']);
      const deact = await api(app).post(`/branches/${B.branchId}/deactivate`).set(as(A.owner));
      expect(deact.status).toBe(404);
      const list = await api(app).get('/branches').set(as(A.owner)).expect(200);
      expect(list.body.map((b: any) => b.id)).not.toContain(B.branchId);
      const branchB = await withTenant(B.centerId, () => prismaOf(app).branch.findUniqueOrThrow({ where: { id: B.branchId } }));
      expect(branchB.name).not.toBe('hacked');
      expect(branchB.active).toBe(true);
    });

    it('rejects a centerId smuggled into the body', async () => {
      const res = await api(app).post('/branches').set(as(A.owner)).send({ name: 'تسلل', centerId: B.centerId });
      expect(res.body.code).toBe('VALIDATION_FAILED');
    });
  });

  describe('rooms', () => {
    let room1: string;

    it('staff adds rooms; names are unique per branch only', async () => {
      const res = await api(app).post('/rooms').set(as(staff)).send({ branchId: A.branchId, name: 'قاعة 1', capacity: 40 }).expect(201);
      room1 = res.body.id;
      expect(res.body).toMatchObject({ branchId: A.branchId, name: 'قاعة 1', capacity: 40, active: true });
      const dup = await api(app).post('/rooms').set(as(staff)).send({ branchId: A.branchId, name: 'قاعة  1', capacity: 10 });
      expect([dup.status, dup.body.code]).toEqual([409, 'NAME_TAKEN']);
      const list = await api(app).get('/branches').set(as(A.owner)).expect(200);
      const other = list.body.find((b: any) => b.id !== A.branchId && b.active).id;
      await api(app).post('/rooms').set(as(staff)).send({ branchId: other, name: 'قاعة 1', capacity: 25 }).expect(201);
      expect(list.body.find((b: any) => b.id === A.branchId).activeRooms).toBe(1);
    });

    it.each([0, -5, 1001, 12.5, 'كتير'])('rejects capacity %p', async (capacity) => {
      const res = await api(app).post('/rooms').set(as(A.owner)).send({ branchId: A.branchId, name: 'قاعة غلط', capacity });
      expect(res.body.code).toBe('VALIDATION_FAILED');
    });

    it('the database refuses an invalid capacity even if a bug skips the DTO', async () => {
      await expect(
        withTenant(A.centerId, () => prismaOf(app).room.create({ data: { centerId: A.centerId, branchId: A.branchId, name: 'bug', capacity: 0 } })),
      ).rejects.toBeDefined();
    });

    it('edits and deactivates a room; teachers read, but cannot manage', async () => {
      const upd = await api(app).patch(`/rooms/${room1}`).set(as(staff)).send({ capacity: 45 }).expect(200);
      expect(upd.body.capacity).toBe(45);
      const read = await api(app).get(`/rooms?branchId=${A.branchId}`).set(as(teacher)).expect(200);
      expect(read.body.map((r: any) => r.id)).toContain(room1);
      expect((await api(app).post('/rooms').set(as(teacher)).send({ branchId: A.branchId, name: 'x', capacity: 5 })).body.code).toBe('FORBIDDEN');
      expect((await api(app).patch(`/rooms/${room1}`).set(as(teacher)).send({ capacity: 1 })).body.code).toBe('FORBIDDEN');
      expect((await api(app).get('/rooms').set(as(accountant))).body.code).toBe('FORBIDDEN');
      await api(app).post(`/rooms/${room1}/deactivate`).set(as(staff)).expect(200);
      expect(await auditCount(A, 'room.deactivate')).toBe(1);
      await api(app).post(`/rooms/${room1}/activate`).set(as(staff)).expect(200);
    });

    it('enforces the plan room limit per branch, including re-activation (solo = one room)', async () => {
      await setPlan(A, 'solo');
      const active = (await api(app).get(`/rooms?branchId=${A.branchId}`).set(as(A.owner)).expect(200)).body.filter((r: any) => r.active);
      expect(active).toHaveLength(1);
      const over = await api(app).post('/rooms').set(as(A.owner)).send({ branchId: A.branchId, name: 'قاعة 2', capacity: 30 });
      expect([over.status, over.body.code]).toEqual([403, 'PLAN_LIMIT_REACHED']);
      await api(app).post(`/rooms/${active[0].id}/deactivate`).set(as(A.owner)).expect(200);
      const swapped = await api(app).post('/rooms').set(as(A.owner)).send({ branchId: A.branchId, name: 'قاعة 2', capacity: 30 }).expect(201);
      expect((await api(app).post(`/rooms/${active[0].id}/activate`).set(as(A.owner))).body.code).toBe('PLAN_LIMIT_REACHED');
      await setPlan(A, 'network');
      await api(app).post(`/rooms/${active[0].id}/activate`).set(as(A.owner)).expect(200);
      expect(swapped.body.active).toBe(true);
    });

    it('no rooms in an inactive branch', async () => {
      const br = await api(app).post('/branches').set(as(A.owner)).send({ name: 'فرع مقفول' }).expect(201);
      const r = await api(app).post('/rooms').set(as(A.owner)).send({ branchId: br.body.id, name: 'قاعة', capacity: 10 }).expect(201);
      await api(app).post(`/branches/${br.body.id}/deactivate`).set(as(A.owner)).expect(200);
      expect((await api(app).post('/rooms').set(as(A.owner)).send({ branchId: br.body.id, name: 'قاعة 2', capacity: 10 })).body.code).toBe('BRANCH_INACTIVE');
      await api(app).post(`/rooms/${r.body.id}/deactivate`).set(as(A.owner)).expect(200);
      expect((await api(app).post(`/rooms/${r.body.id}/activate`).set(as(A.owner))).body.code).toBe('BRANCH_INACTIVE');
    });

    describe('branch scope', () => {
      let scoped: Actor & { membershipId: string };
      let otherBranch: string;
      let otherRoom: string;

      beforeAll(async () => {
        scoped = await addMember(app, A, ['STAFF'], { allBranches: false, branchIds: [A.branchId] });
        const br = await api(app).post('/branches').set(as(A.owner)).send({ name: 'فرع بعيد' }).expect(201);
        otherBranch = br.body.id;
        otherRoom = (await api(app).post('/rooms').set(as(A.owner)).send({ branchId: otherBranch, name: 'قاعة بعيدة', capacity: 20 }).expect(201)).body.id;
      });

      it('sees only rooms and branches of their own branches', async () => {
        const rooms = await api(app).get('/rooms').set(as(scoped)).expect(200);
        expect(rooms.body.length).toBeGreaterThan(0);
        expect(rooms.body.every((r: any) => r.branchId === A.branchId)).toBe(true);
        expect((await api(app).get(`/rooms?branchId=${otherBranch}`).set(as(scoped)).expect(200)).body).toEqual([]);
        const branches = await api(app).get('/branches').set(as(scoped)).expect(200);
        expect(branches.body.map((b: any) => b.id)).toEqual([A.branchId]);
      });

      it('cannot create, edit or toggle rooms in another branch', async () => {
        expect((await api(app).post('/rooms').set(as(scoped)).send({ branchId: otherBranch, name: 'x', capacity: 5 })).status).toBe(404);
        expect((await api(app).patch(`/rooms/${otherRoom}`).set(as(scoped)).send({ capacity: 1 })).status).toBe(404);
        expect((await api(app).post(`/rooms/${otherRoom}/deactivate`).set(as(scoped))).status).toBe(404);
        const room = await withTenant(A.centerId, () => prismaOf(app).room.findUniqueOrThrow({ where: { id: otherRoom } }));
        expect(room).toMatchObject({ capacity: 20, active: true });
      });
    });

    it('cannot reach another center rooms or create rooms in its branches', async () => {
      const roomB = (await api(app).post('/rooms').set(as(B.owner, B)).send({ branchId: B.branchId, name: 'قاعة B', capacity: 10 }).expect(201)).body.id;
      expect((await api(app).post('/rooms').set(as(A.owner)).send({ branchId: B.branchId, name: 'x', capacity: 5 })).status).toBe(404);
      expect((await api(app).patch(`/rooms/${roomB}`).set(as(A.owner)).send({ capacity: 1 })).status).toBe(404);
      expect((await api(app).post(`/rooms/${roomB}/deactivate`).set(as(A.owner))).status).toBe(404);
      expect((await api(app).get(`/rooms?branchId=${B.branchId}`).set(as(A.owner)).expect(200)).body).toEqual([]);
      const room = await withTenant(B.centerId, () => prismaOf(app).room.findUniqueOrThrow({ where: { id: roomB } }));
      expect(room).toMatchObject({ capacity: 10, active: true });
    });

    it('composite FK blocks a room pointing at another center branch at the DB level', async () => {
      await expect(
        withoutTenant(() => prismaOf(app).room.create({ data: { centerId: A.centerId, branchId: B.branchId, name: 'cross', capacity: 5 } })),
      ).rejects.toMatchObject({ code: 'P2003' });
    });
  });

  describe('plan limit: teachers (solo = one teacher account)', () => {
    afterAll(() => setPlan(A, 'network'));

    it('blocks a second active teacher, on create and on re-activation; other roles are free', async () => {
      await setPlan(A, 'solo'); // A already has one active teacher
      const add = (roles: string[], tag: string) =>
        api(app).post('/members').set(as(A.owner)).send({ name: `مدرس ${tag}`, email: `limit-${tag}@center.test`, roles });
      const over = await add(['TEACHER'], 'one');
      expect([over.status, over.body.code]).toEqual([403, 'PLAN_LIMIT_REACHED']);
      const mixed = await add(['STAFF', 'TEACHER'], 'mixed');
      expect(mixed.body.code).toBe('PLAN_LIMIT_REACHED');
      await add(['STAFF'], 'staff').expect(201);

      await api(app).post(`/members/${teacher.membershipId}/deactivate`).set(as(A.owner)).expect(200);
      await add(['TEACHER'], 'two').expect(201);
      const back = await api(app).post(`/members/${teacher.membershipId}/activate`).set(as(A.owner));
      expect([back.status, back.body.code]).toEqual([403, 'PLAN_LIMIT_REACHED']);
    });

    it('concurrent teacher invites never overshoot the limit', async () => {
      await setPlan(A, 'solo');
      const teachers = (await api(app).get('/members').set(as(A.owner)).expect(200)).body.filter((m: any) => m.active && m.roles.includes('TEACHER'));
      for (const m of teachers) await api(app).post(`/members/${m.id}/deactivate`).set(as(A.owner)).expect(200);
      const results = await Promise.all(
        [1, 2, 3, 4].map((i) => api(app).post('/members').set(as(A.owner)).send({ name: `سباق ${i}`, email: `race-${i}@center.test`, roles: ['TEACHER'] })),
      );
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      expect(results.filter((r) => r.body.code === 'PLAN_LIMIT_REACHED')).toHaveLength(3);
    });
  });
});
