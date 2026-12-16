import { INestApplication } from '@nestjs/common';
import { Actor, CenterFixture, addMember, api, createApp, createCenter, createPlatformAdmin, inCenter, prismaOf, resetDb } from './helpers';
import { withTenant } from '../src/common/tenancy/tenant-context';

const guardian = (phone: string, extra: Record<string, unknown> = {}) => ({ name: 'محمود عبد العزيز', phone, relation: 'FATHER', ...extra });
const student = (branchId: string, extra: Record<string, unknown> = {}) => ({
  name: 'يوسف محمود',
  grade: 'SECONDARY_3',
  branchId,
  guardians: [guardian('01001234567')],
  consent: true,
  ...extra,
});

describe('students & guardians', () => {
  let app: INestApplication;
  let admin: Actor;
  let A: CenterFixture;
  let B: CenterFixture;
  let staff: Actor;
  let teacher: Actor;
  let accountant: Actor;
  let branch2: string;
  let scoped: Actor; // STAFF limited to branch2

  const as = (actor: Actor, center = A) => ({ ...inCenter(actor, center.centerId) });

  beforeAll(async () => {
    app = await createApp();
    await resetDb(app);
    admin = await createPlatformAdmin(app);
    A = await createCenter(app, admin, 'a');
    B = await createCenter(app, admin, 'b');
    // The "center" plan allows 3 active branches: main + branch2 + one to switch off below.
    await prismaOf(app).center.update({ where: { id: A.centerId }, data: { plan: 'center' } });
    staff = await addMember(app, A, ['STAFF']);
    teacher = await addMember(app, A, ['TEACHER']);
    accountant = await addMember(app, A, ['ACCOUNTANT']);
    branch2 = (await api(app).post('/branches').set(as(A.owner)).send({ name: 'فرع المعادي' }).expect(201)).body.id;
    scoped = await addMember(app, A, ['STAFF'], { allBranches: false, branchIds: [branch2] });
  });
  afterAll(() => app.close());

  describe('create', () => {
    it('creates a student with a code, consent record, primary guardian, and audit', async () => {
      const res = await api(app).post('/students').set(as(staff)).send(student(A.branchId, { phone: '+20 111 222 3344', school: '  مدرسة   النصر ' })).expect(201);
      expect(res.body).toMatchObject({
        name: 'يوسف محمود',
        grade: 'SECONDARY_3',
        code: 1001,
        phone: '01112223344',
        school: 'مدرسة النصر',
        active: true,
        branchName: 'الفرع الرئيسي',
        guardians: [{ name: 'محمود عبد العزيز', phone: '01001234567', relation: 'FATHER', primary: true }],
        siblings: [],
      });
      expect(res.body.consentAt).toBeTruthy();
      expect(res.body.consentBy).toBeTruthy();
      expect(res.body).not.toHaveProperty('nameSearch');
      const logs = await withTenant(A.centerId, () => prismaOf(app).auditLog.findMany({ where: { entityId: res.body.id } }));
      expect(logs.map((l) => l.action)).toContain('student.create');
    });

    it('refuses without guardian consent', async () => {
      const res = await api(app).post('/students').set(as(staff)).send(student(A.branchId, { name: 'طالب بلا موافقة', consent: false }));
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('CONSENT_REQUIRED');
    });

    it('validates grade, guardians and phone numbers', async () => {
      const bad = async (body: Record<string, unknown>) => (await api(app).post('/students').set(as(staff)).send(student(A.branchId, body))).body;
      expect((await bad({ grade: 'GRADE_99' })).code).toBe('VALIDATION_FAILED');
      expect((await bad({ guardians: [] })).code).toBe('VALIDATION_FAILED');
      expect((await bad({ guardians: [guardian('0225250000')] })).details.fields).toHaveProperty(['guardians.0.phone']);
      expect((await bad({ guardians: [guardian('01001234567'), guardian('+201001234567', { relation: 'MOTHER' })] })).details.fields).toHaveProperty('guardians');
      const four = ['01000000001', '01000000002', '01000000003', '01000000004'].map((p) => guardian(p));
      expect((await bad({ guardians: four })).code).toBe('VALIDATION_FAILED');
      expect((await bad({ phone: '12345' })).details.fields).toHaveProperty('phone');
    });

    it('warns about a likely duplicate (same folded name + guardian phone) unless confirmed', async () => {
      const dup = await api(app).post('/students').set(as(staff)).send(student(A.branchId, { name: 'يوسف  محمود' }));
      expect(dup.status).toBe(409);
      expect(dup.body.code).toBe('POSSIBLE_DUPLICATE_STUDENT');
      expect(dup.body.details).toMatchObject({ code: 1001, name: 'يوسف محمود' });
      await api(app).post('/students').set(as(staff)).send(student(A.branchId, { name: 'يوسف محمود', allowDuplicate: true })).expect(201);
    });

    it('siblings share one guardian record (same phone), whose recorded name is kept', async () => {
      const res = await api(app)
        .post('/students')
        .set(as(staff))
        .send(student(A.branchId, { name: 'مريم محمود', grade: 'PREP_2', guardians: [guardian('٠١٠٠١٢٣٤٥٦٧', { name: 'اسم تاني' }), guardian('01223334455', { name: 'سعاد', relation: 'MOTHER', primary: true })] }))
        .expect(201);
      expect(res.body.guardians).toEqual([
        expect.objectContaining({ name: 'سعاد', relation: 'MOTHER', primary: true }),
        expect.objectContaining({ name: 'محمود عبد العزيز', phone: '01001234567', primary: false }),
      ]);
      expect(res.body.siblings.map((s: any) => s.name)).toContain('يوسف محمود');
      const count = await withTenant(A.centerId, () => prismaOf(app).guardian.count({ where: { phone: '01001234567' } }));
      expect(count).toBe(1);
    });

    it('rejects an inactive branch and a branch outside the caller scope', async () => {
      const off = (await api(app).post('/branches').set(as(A.owner)).send({ name: 'فرع مؤقت' }).expect(201)).body.id;
      await api(app).post(`/branches/${off}/deactivate`).set(as(A.owner)).expect(200);
      expect((await api(app).post('/students').set(as(staff)).send(student(off, { name: 'طالب فرع مقفول' }))).body.code).toBe('BRANCH_INACTIVE');
      const res = await api(app).post('/students').set(as(scoped)).send(student(A.branchId, { name: 'طالب فرع تاني' }));
      expect(res.status).toBe(404);
      expect((await api(app).post('/students').set(as(staff)).send(student(B.branchId, { name: 'طالب سنتر تاني' }))).status).toBe(404);
    });

    it('hands out unique codes under concurrency', async () => {
      const results = await Promise.all(
        Array.from({ length: 8 }, (_, i) =>
          api(app).post('/students').set(as(staff)).send(student(A.branchId, { name: `طالب متزامن ${i}`, guardians: [guardian(`0109000000${i}`)] })),
        ),
      );
      const codes = results.map((r) => r.body.code);
      expect(results.every((r) => r.status === 201)).toBe(true);
      expect(new Set(codes).size).toBe(8);
    });
  });

  describe('list & search', () => {
    beforeAll(async () => {
      await api(app).post('/students').set(as(scoped)).send(student(branch2, { name: 'أحمد إبراهيم', grade: 'PREP_3', guardians: [guardian('01555666777', { name: 'إبراهيم' })] })).expect(201);
    });

    const list = (actor: Actor, query: Record<string, string> = {}) => api(app).get('/students').query(query).set(as(actor)).expect(200);

    it('paginates with counts, and sorts', async () => {
      const res = await list(staff, { pageSize: '3', sort: 'code', dir: 'desc' });
      expect(res.body.items).toHaveLength(3);
      expect(res.body.total).toBe(res.body.counts.all);
      expect(res.body.counts.newThisMonth).toBe(res.body.counts.all); // all created just now
      expect(res.body.items[0].code).toBeGreaterThan(res.body.items[1].code);
      expect(res.body.items[0]).toHaveProperty('primaryGuardian.phone');
    });

    it('finds by folded Arabic name, code, and guardian phone (Arabic digits too)', async () => {
      expect((await list(staff, { q: 'احمد ابراهيم' })).body.items.map((s: any) => s.name)).toEqual(['أحمد إبراهيم']);
      expect((await list(staff, { q: '1001' })).body.items.map((s: any) => s.code)).toContain(1001);
      expect((await list(staff, { q: '٠١٥٥٥٦' })).body.items.map((s: any) => s.name)).toEqual(['أحمد إبراهيم']);
      expect((await list(staff, { q: '+20 1555 666' })).body.items.map((s: any) => s.name)).toEqual(['أحمد إبراهيم']);
      expect((await list(staff, { grade: 'PREP_2' })).body.items.map((s: any) => s.name)).toEqual(['مريم محمود']);
    });

    it('limited-scope staff only see their branch students, by list, id or search', async () => {
      const mine = await list(scoped);
      expect(mine.body.items.map((s: any) => s.name)).toEqual(['أحمد إبراهيم']);
      const other = (await list(staff, { q: 'مريم' })).body.items[0];
      expect((await api(app).get(`/students/${other.id}`).set(as(scoped))).status).toBe(404);
      expect((await api(app).patch(`/students/${other.id}`).set(as(scoped)).send({ name: 'تعديل' })).status).toBe(404);
      expect((await list(scoped, { q: '01001234567' })).body.items).toEqual([]);
      // Moving one of their students to a branch they cannot see is refused.
      const own = mine.body.items[0];
      expect((await api(app).patch(`/students/${own.id}`).set(as(scoped)).send({ branchId: A.branchId })).status).toBe(404);
    });

    it('only OWNER and STAFF can reach students', async () => {
      for (const actor of [teacher, accountant]) {
        const res = await api(app).get('/students').set(as(actor));
        expect(res.status).toBe(403);
        expect((await api(app).post('/students').set(as(actor)).send(student(A.branchId, { name: 'ممنوع' }))).status).toBe(403);
      }
      await list(A.owner);
    });

    it('validates query params', async () => {
      expect((await api(app).get('/students').query({ pageSize: '500' }).set(as(staff))).status).toBe(400);
      expect((await api(app).get('/students').query({ sort: 'passwordHash' }).set(as(staff))).status).toBe(400);
    });
  });

  describe('update, status, guardians', () => {
    let id: string;
    let fatherId: string;
    beforeAll(async () => {
      const res = await api(app).post('/students').set(as(staff)).send(student(A.branchId, { name: 'زياد حسن', guardians: [guardian('01011112222', { name: 'حسن' })] })).expect(201);
      id = res.body.id;
      fatherId = res.body.guardians[0].id;
    });

    it('edits the profile; empty strings clear optional fields; audited with before/after', async () => {
      await api(app).patch(`/students/${id}`).set(as(staff)).send({ phone: '01099998888', notes: 'حساسية من الفول السوداني' }).expect(200);
      const res = await api(app).patch(`/students/${id}`).set(as(staff)).send({ name: 'زياد  حسن علي', grade: 'SECONDARY_2', phone: '', branchId: branch2 }).expect(200);
      expect(res.body).toMatchObject({ name: 'زياد حسن علي', grade: 'SECONDARY_2', phone: null, notes: 'حساسية من الفول السوداني', branchName: 'فرع المعادي' });
      expect((await api(app).get('/students').query({ q: 'زياد حسن علي' }).set(as(scoped)).expect(200)).body.items).toHaveLength(1);
      const log = await withTenant(A.centerId, () => prismaOf(app).auditLog.findFirst({ where: { entityId: id, action: 'student.update' }, orderBy: { createdAt: 'desc' } }));
      expect(log?.before).toMatchObject({ name: 'زياد حسن' });
    });

    it('deactivates and re-activates (never deletes)', async () => {
      const off = await api(app).post(`/students/${id}/deactivate`).set(as(staff)).expect(200);
      expect(off.body.active).toBe(false);
      const res = await api(app).get('/students').query({ status: 'inactive' }).set(as(staff)).expect(200);
      expect(res.body.items.map((s: any) => s.id)).toContain(id);
      expect((await api(app).get('/students').query({ status: 'active' }).set(as(staff)).expect(200)).body.items.map((s: any) => s.id)).not.toContain(id);
      await api(app).post(`/students/${id}/activate`).set(as(staff)).expect(200);
    });

    it('links, re-ranks and unlinks guardians, keeping exactly one primary and at least one guardian', async () => {
      let res = await api(app).post(`/students/${id}/guardians`).set(as(staff)).send(guardian('01277778888', { name: 'هدى', relation: 'MOTHER', primary: true })).expect(201);
      const mother = res.body.guardians.find((g: any) => g.name === 'هدى');
      expect(res.body.guardians.filter((g: any) => g.primary).map((g: any) => g.id)).toEqual([mother.id]);
      expect((await api(app).post(`/students/${id}/guardians`).set(as(staff)).send(guardian('01277778888'))).status).toBe(409);
      await api(app).post(`/students/${id}/guardians`).set(as(staff)).send(guardian('01277779999', { relation: 'OTHER' })).expect(201);
      expect((await api(app).post(`/students/${id}/guardians`).set(as(staff)).send(guardian('01277770000'))).body.code).toBe('GUARDIAN_LIMIT');

      res = await api(app).patch(`/students/${id}/guardians/${fatherId}`).set(as(staff)).send({ primary: true }).expect(200);
      expect(res.body.guardians.filter((g: any) => g.primary).map((g: any) => g.id)).toEqual([fatherId]);

      res = await api(app).delete(`/students/${id}/guardians/${fatherId}`).set(as(staff)).expect(200);
      expect(res.body.guardians).toHaveLength(2);
      expect(res.body.guardians.filter((g: any) => g.primary)).toHaveLength(1);
      const remaining = res.body.guardians.map((g: any) => g.id);
      await api(app).delete(`/students/${id}/guardians/${remaining[0]}`).set(as(staff)).expect(200);
      const last = await api(app).delete(`/students/${id}/guardians/${remaining[1]}`).set(as(staff));
      expect(last.body.code).toBe('GUARDIAN_REQUIRED');
    });

    it('edits a guardian record; a phone that belongs to another guardian is refused', async () => {
      const s = (await api(app).get(`/students/${id}`).set(as(staff)).expect(200)).body;
      const g = s.guardians[0];
      const res = await api(app).patch(`/guardians/${g.id}`).set(as(staff)).send({ name: 'اسم مصحّح', phone: '+201277771111' }).expect(200);
      expect(res.body).toMatchObject({ name: 'اسم مصحّح', phone: '01277771111' });
      const taken = await api(app).patch(`/guardians/${g.id}`).set(as(staff)).send({ phone: '01001234567' });
      expect(taken.body.code).toBe('GUARDIAN_PHONE_TAKEN');
    });

    it('guardian lookup returns only students the caller may see', async () => {
      const full = await api(app).get('/guardians/lookup').query({ phone: '01001234567' }).set(as(staff)).expect(200);
      expect(full.body.guardian.students.map((s: any) => s.name).sort()).toEqual(['مريم محمود', 'يوسف محمود', 'يوسف محمود'].sort());
      const limited = await api(app).get('/guardians/lookup').query({ phone: '01001234567' }).set(as(scoped)).expect(200);
      expect(limited.body.guardian.students).toEqual([]);
      expect((await api(app).get('/guardians/lookup').query({ phone: '01099990000' }).set(as(staff)).expect(200)).body.guardian).toBeNull();
      // Scoped staff cannot edit a guardian whose students are all outside their branches.
      expect((await api(app).patch(`/guardians/${full.body.guardian.id}`).set(as(scoped)).send({ name: 'x y' })).status).toBe(404);
    });
  });

  describe('isolation', () => {
    it('center B can neither see nor change center A students or guardians', async () => {
      const a = (await api(app).get('/students').set(as(staff)).expect(200)).body.items[0];
      const g = a.primaryGuardian;
      const bOwner = (path: string) => api(app).get(path).set(inCenter(B.owner, B.centerId));
      expect((await bOwner('/students').expect(200)).body.items).toEqual([]);
      expect((await bOwner(`/students/${a.id}`)).status).toBe(404);
      expect((await api(app).patch(`/students/${a.id}`).set(inCenter(B.owner, B.centerId)).send({ name: 'مخترق' })).status).toBe(404);
      expect((await api(app).post(`/students/${a.id}/deactivate`).set(inCenter(B.owner, B.centerId))).status).toBe(404);
      expect((await api(app).post(`/students/${a.id}/guardians`).set(inCenter(B.owner, B.centerId)).send(guardian('01033334444'))).status).toBe(404);
      expect((await api(app).delete(`/students/${a.id}/guardians/${g.id}`).set(inCenter(B.owner, B.centerId))).status).toBe(404);
      expect((await api(app).patch(`/guardians/${g.id}`).set(inCenter(B.owner, B.centerId)).send({ name: 'مخترق' })).status).toBe(404);
      expect((await bOwner(`/guardians/lookup?phone=${g.phone}`).expect(200)).body.guardian).toBeNull();
      // The same phone in center B is a separate guardian record; codes are per center.
      const own = await api(app).post('/students').set(inCenter(B.owner, B.centerId)).send(student(B.branchId, { guardians: [guardian(g.phone)] })).expect(201);
      expect(own.body.code).toBe(1001);
      expect(own.body.siblings).toEqual([]);
      expect(own.body.guardians[0].id).not.toBe(g.id);
    });
  });
});
