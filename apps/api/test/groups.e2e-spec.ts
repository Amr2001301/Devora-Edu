import { INestApplication } from '@nestjs/common';
import { Actor, CenterFixture, addMember, api, createApp, createCenter, createPlatformAdmin, inCenter, prismaOf, resetDb } from './helpers';
import { withTenant } from '../src/common/tenancy/tenant-context';

type Member = Actor & { membershipId: string };
const SAT = 6, SUN = 0, TUE = 2;
const at = (weekday: number, start: number, end: number, roomId: string) => ({ weekday, startMin: start, endMin: end, roomId });
const H = (h: number, m = 0) => h * 60 + m;

describe('groups & schedule', () => {
  let app: INestApplication;
  let A: CenterFixture;
  let B: CenterFixture;
  let staff: Member;
  let mona: Member; // teacher
  let karim: Member; // teacher
  let accountant: Member;
  let branch2: string;
  let scoped: Member; // STAFF limited to branch2
  let room1: string;
  let room2: string;
  let roomB2: string; // room in branch2
  let studentIds: string[] = [];

  const as = (actor: Actor, center = A) => inCenter(actor, center.centerId);
  const group = (extra: Record<string, unknown> = {}) => ({
    name: 'رياضيات 3ث - السبت', subject: 'رياضيات', grade: 'SECONDARY_3', branchId: A.branchId, teacherId: mona.membershipId, capacity: 3,
    slots: [at(SAT, H(16), H(17, 30), room1), at(TUE, H(16), H(17, 30), room1)],
    ...extra,
  });
  const newStudent = async (name: string, phone: string, branchId = A.branchId) =>
    (await api(app).post('/students').set(as(staff)).send({ name, grade: 'SECONDARY_3', branchId, consent: true,
      guardians: [{ name: 'ولي أمر', phone, relation: 'FATHER' }] }).expect(201)).body.id as string;

  beforeAll(async () => {
    app = await createApp();
    await resetDb(app);
    const admin = await createPlatformAdmin(app);
    A = await createCenter(app, admin, 'a');
    B = await createCenter(app, admin, 'b');
    await prismaOf(app).center.update({ where: { id: A.centerId }, data: { plan: 'center' } });
    staff = await addMember(app, A, ['STAFF']);
    mona = await addMember(app, A, ['TEACHER']);
    karim = await addMember(app, A, ['TEACHER']);
    accountant = await addMember(app, A, ['ACCOUNTANT']);
    branch2 = (await api(app).post('/branches').set(as(A.owner)).send({ name: 'فرع المعادي' }).expect(201)).body.id;
    scoped = await addMember(app, A, ['STAFF'], { allBranches: false, branchIds: [branch2] });
    room1 = (await api(app).post('/rooms').set(as(A.owner)).send({ branchId: A.branchId, name: 'قاعة 1', capacity: 40 }).expect(201)).body.id;
    room2 = (await api(app).post('/rooms').set(as(A.owner)).send({ branchId: A.branchId, name: 'قاعة 2', capacity: 30 }).expect(201)).body.id;
    roomB2 = (await api(app).post('/rooms').set(as(A.owner)).send({ branchId: branch2, name: 'قاعة المعادي', capacity: 25 }).expect(201)).body.id;
    studentIds = [
      await newStudent('يوسف محمود', '01011110001'),
      await newStudent('سلمى أحمد', '01011110002'),
      await newStudent('مريم علي', '01011110003'),
      await newStudent('عمر حسن', '01011110004'),
    ];
  });
  afterAll(() => app.close());

  let g1: string;

  describe('create', () => {
    it('creates a group with its weekly slots, teacher and audit', async () => {
      const res = await api(app).post('/groups').set(as(staff)).send(group({ name: '  رياضيات   3ث - السبت ' })).expect(201);
      expect(res.body).toMatchObject({
        name: 'رياضيات 3ث - السبت', subject: 'رياضيات', grade: 'SECONDARY_3', capacity: 3, active: true, enrolled: 0,
        branchName: 'الفرع الرئيسي', teacherId: mona.membershipId, students: [],
      });
      expect(res.body.teacherName).toBeTruthy();
      expect(res.body.slots).toEqual([
        expect.objectContaining({ weekday: TUE, startMin: H(16), endMin: H(17, 30), roomName: 'قاعة 1' }),
        expect.objectContaining({ weekday: SAT, startMin: H(16), endMin: H(17, 30), roomName: 'قاعة 1' }),
      ]);
      g1 = res.body.id;
      const logs = await withTenant(A.centerId, () => prismaOf(app).auditLog.findMany({ where: { entityId: g1 } }));
      expect(logs.map((l) => l.action)).toContain('group.create');
    });

    it('validates times, own overlaps, rooms and teacher', async () => {
      const fields = async (body: Record<string, unknown>) => {
        const res = await api(app).post('/groups').set(as(staff)).send(group({ name: 'مجموعة اختبار', ...body }));
        expect(res.body.code).toBe('VALIDATION_FAILED');
        return res.body.details?.fields ?? {};
      };
      expect(await fields({ slots: [at(SUN, H(17), H(16), room1)] })).toHaveProperty(['slots.0.time']);
      expect(await fields({ slots: [at(SUN, H(16), H(16, 10), room1)] })).toHaveProperty(['slots.0.time']);
      expect(await fields({ slots: [at(SUN, H(16), H(17), room1), at(SUN, H(16, 30), H(18), room2)] })).toMatchObject({ 'slots.0.time': ['overlap'], 'slots.1.time': ['overlap'] });
      expect(await fields({ slots: [at(SUN, H(16), H(17), roomB2)] })).toHaveProperty(['slots.0.roomId']); // other branch's room
      expect(await fields({ teacherId: staff.userId })).toHaveProperty('teacherId');
      expect(await fields({ teacherId: accountant.membershipId })).toHaveProperty('teacherId'); // not a teacher
      expect((await api(app).post('/groups').set(as(staff)).send(group({ name: 'x', slots: [] }))).body.code).toBe('VALIDATION_FAILED');
    });

    it('refuses a duplicate name in the same branch', async () => {
      const res = await api(app).post('/groups').set(as(staff)).send(group({ name: 'رياضيات 3ث - السبت', slots: [at(SUN, H(10), H(11), room2)] }));
      expect(res.body.code).toBe('NAME_TAKEN');
    });
  });

  describe('schedule conflicts', () => {
    it('blocks the same room at an overlapping time, whoever teaches', async () => {
      const res = await api(app).post('/groups').set(as(staff)).send(group({ name: 'فيزياء', teacherId: karim.membershipId, slots: [at(SAT, H(17), H(18), room1)] }));
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('SCHEDULE_CONFLICT');
      expect(res.body.details.conflicts).toEqual([expect.objectContaining({ kind: 'room', slot: 0, groupId: g1, groupName: 'رياضيات 3ث - السبت', weekday: SAT })]);
    });

    it('blocks the same teacher at an overlapping time in another room (even another branch)', async () => {
      const res = await api(app).post('/groups').set(as(A.owner)).send(group({ name: 'رياضيات المعادي', branchId: branch2, slots: [at(TUE, H(17), H(18), roomB2)] }));
      expect(res.body.code).toBe('SCHEDULE_CONFLICT');
      expect(res.body.details.conflicts[0]).toMatchObject({ kind: 'teacher', groupId: g1 });
    });

    it('hides the clashing group from staff who cannot see its branch', async () => {
      const res = await api(app).post('/groups').set(as(scoped)).send(group({ name: 'رياضيات المعادي', branchId: branch2, slots: [at(TUE, H(17), H(18), roomB2)] }));
      expect(res.body.code).toBe('SCHEDULE_CONFLICT');
      expect(res.body.details.conflicts[0]).toMatchObject({ kind: 'teacher', groupId: null, groupName: null });
    });

    it('allows back-to-back sessions and other rooms/teachers at the same time', async () => {
      await api(app).post('/groups').set(as(staff)).send(group({ name: 'فيزياء', teacherId: karim.membershipId, slots: [at(SAT, H(17, 30), H(19), room1), at(TUE, H(16), H(17, 30), room2)] })).expect(201);
    });

    it('two concurrent bookings of one room: exactly one wins', async () => {
      const body = (name: string) => group({ name, teacherId: karim.membershipId, slots: [at(SUN, H(20), H(21), room2)] });
      const [r1, r2] = await Promise.all([
        api(app).post('/groups').set(as(staff)).send(body('سباق 1')),
        api(app).post('/groups').set(as(A.owner)).send(body('سباق 2')),
      ]);
      expect([r1.status, r2.status].sort()).toEqual([201, 409]);
    });

    it('editing re-checks clashes but never against the group itself', async () => {
      await api(app).patch(`/groups/${g1}`).set(as(staff)).send({ slots: [at(SAT, H(16), H(17), room1)] }).expect(200);
      const clash = await api(app).patch(`/groups/${g1}`).set(as(staff)).send({ slots: [at(SAT, H(16), H(18), room1)] });
      expect(clash.body.code).toBe('SCHEDULE_CONFLICT'); // runs into فيزياء at 17:30
      const teacherSwap = await api(app).patch(`/groups/${g1}`).set(as(staff)).send({ teacherId: karim.membershipId, slots: [at(TUE, H(16), H(17), room1)] });
      expect(teacherSwap.body.code).toBe('SCHEDULE_CONFLICT'); // karim teaches فيزياء in room 2 then
      const res = await api(app).patch(`/groups/${g1}`).set(as(staff)).send({ slots: [at(SAT, H(16), H(17, 30), room1), at(TUE, H(16), H(17, 30), room1)] }).expect(200);
      expect(res.body.slots).toHaveLength(2);
    });

    it('a paused group frees its times; coming back is refused if they were taken', async () => {
      await api(app).post(`/groups/${g1}/deactivate`).set(as(staff)).expect(200);
      const taker = await api(app).post('/groups').set(as(staff)).send(group({ name: 'كيمياء', teacherId: karim.membershipId, slots: [at(SAT, H(16), H(17), room1)] })).expect(201);
      expect((await api(app).post(`/groups/${g1}/activate`).set(as(staff))).body.code).toBe('SCHEDULE_CONFLICT');
      await api(app).post(`/groups/${taker.body.id}/deactivate`).set(as(staff)).expect(200);
      expect((await api(app).post(`/groups/${g1}/activate`).set(as(staff)).expect(200)).body.active).toBe(true);
    });
  });

  describe('students', () => {
    it('enrolls up to capacity, refuses the next one, and keeps history when a student leaves', async () => {
      for (const id of studentIds.slice(0, 3)) await api(app).post(`/groups/${g1}/students`).set(as(staff)).send({ studentId: id }).expect(201);
      const full = await api(app).post(`/groups/${g1}/students`).set(as(staff)).send({ studentId: studentIds[3] });
      expect(full.status).toBe(409);
      expect(full.body.code).toBe('GROUP_FULL');
      expect((await api(app).post(`/groups/${g1}/students`).set(as(staff)).send({ studentId: studentIds[0] })).body.code).toBe('ALREADY_ENROLLED');

      const left = await api(app).delete(`/groups/${g1}/students/${studentIds[0]}`).set(as(staff)).expect(200);
      expect(left.body.enrolled).toBe(2);
      expect(left.body.students.map((s: any) => s.id)).not.toContain(studentIds[0]);
      const row = await withTenant(A.centerId, () => prismaOf(app).enrollment.findFirst({ where: { groupId: g1, studentId: studentIds[0] } }));
      expect(row).toMatchObject({ active: false });
      expect(row!.leftAt).toBeTruthy();
      // Re-joining reuses the row.
      await api(app).post(`/groups/${g1}/students`).set(as(staff)).send({ studentId: studentIds[0] }).expect(201);
      await api(app).delete(`/groups/${g1}/students/${studentIds[0]}`).set(as(staff)).expect(200);
    });

    it('capacity cannot go below the current enrollment', async () => {
      const res = await api(app).patch(`/groups/${g1}`).set(as(staff)).send({ capacity: 1 });
      expect(res.body.details.fields).toHaveProperty('capacity');
    });

    it('refuses dropped-out students and paused groups', async () => {
      await api(app).post(`/students/${studentIds[3]}/deactivate`).set(as(staff)).expect(200);
      expect((await api(app).post(`/groups/${g1}/students`).set(as(staff)).send({ studentId: studentIds[3] })).body.code).toBe('STUDENT_INACTIVE');
      await api(app).post(`/students/${studentIds[3]}/activate`).set(as(staff)).expect(200);
      const paused = (await api(app).post('/groups').set(as(staff)).send(group({ name: 'مجموعة موقوفة', slots: [at(SUN, H(8), H(9), room1)] })).expect(201)).body.id;
      await api(app).post(`/groups/${paused}/deactivate`).set(as(staff)).expect(200);
      expect((await api(app).post(`/groups/${paused}/students`).set(as(staff)).send({ studentId: studentIds[3] })).body.code).toBe('GROUP_INACTIVE');
    });

    it('two desks taking the last seat: exactly one wins', async () => {
      // g1 has 2 of 3 seats taken.
      const [r1, r2] = await Promise.all([
        api(app).post(`/groups/${g1}/students`).set(as(staff)).send({ studentId: studentIds[0] }),
        api(app).post(`/groups/${g1}/students`).set(as(A.owner)).send({ studentId: studentIds[3] }),
      ]);
      expect([r1.status, r2.status].sort()).toEqual([201, 409]);
      expect((await api(app).get(`/groups/${g1}`).set(as(staff))).body.enrolled).toBe(3);
    });

    it("shows the student's groups with times on the profile", async () => {
      const s = (await api(app).get(`/students/${studentIds[1]}`).set(as(staff)).expect(200)).body;
      expect(s.groups).toEqual([expect.objectContaining({ id: g1, name: 'رياضيات 3ث - السبت', subject: 'رياضيات', branchName: 'الفرع الرئيسي' })]);
      expect(s.groups[0].slots).toHaveLength(2);
      expect(s.groups[0].teacherName).toBeTruthy();
    });
  });

  describe('access', () => {
    it('a teacher reads only their own groups and cannot change anything', async () => {
      const mine = (await api(app).get('/groups').set(as(mona)).expect(200)).body;
      expect(mine.length).toBeGreaterThan(0);
      expect(mine.every((g: any) => g.teacherId === mona.membershipId)).toBe(true);
      expect((await api(app).get(`/groups/${g1}`).set(as(mona)).expect(200)).body.students).toHaveLength(3);
      expect((await api(app).get(`/groups/${g1}`).set(as(karim))).status).toBe(404);
      expect((await api(app).post('/groups').set(as(mona)).send(group({ name: 'من المدرس' }))).status).toBe(403);
      expect((await api(app).patch(`/groups/${g1}`).set(as(mona)).send({ capacity: 50 })).status).toBe(403);
      expect((await api(app).post(`/groups/${g1}/students`).set(as(mona)).send({ studentId: studentIds[1] })).status).toBe(403);
    });

    it('the accountant has no access to groups yet', async () => {
      expect((await api(app).get('/groups').set(as(accountant))).status).toBe(403);
    });

    it('staff limited to a branch see and manage only its groups', async () => {
      expect((await api(app).get('/groups').set(as(scoped)).expect(200)).body).toEqual([]);
      expect((await api(app).get(`/groups/${g1}`).set(as(scoped))).status).toBe(404);
      expect((await api(app).post(`/groups/${g1}/deactivate`).set(as(scoped))).status).toBe(404);
      expect((await api(app).post('/groups').set(as(scoped)).send(group({ name: 'خارج النطاق' }))).status).toBe(404);
      const own = await api(app).post('/groups').set(as(scoped)).send(group({ name: 'إنجليزي المعادي', branchId: branch2, teacherId: karim.membershipId, slots: [at(SUN, H(12), H(13), roomB2)] })).expect(201);
      // A student of another branch is invisible to them, so cannot be enrolled by them.
      expect((await api(app).post(`/groups/${own.body.id}/students`).set(as(scoped)).send({ studentId: studentIds[1] })).status).toBe(404);
      // The owner can enroll that student into a group of another branch (decision 16).
      await api(app).post(`/groups/${own.body.id}/students`).set(as(A.owner)).send({ studentId: studentIds[1] }).expect(201);
    });

    it('filters and forgiving search', async () => {
      const byTeacher = (await api(app).get(`/groups?teacherId=${karim.membershipId}&status=active`).set(as(A.owner)).expect(200)).body;
      expect(byTeacher.every((g: any) => g.teacherId === karim.membershipId && g.active)).toBe(true);
      const search = (await api(app).get(`/groups?q=${encodeURIComponent('رياضيات 3ث')}`).set(as(A.owner)).expect(200)).body;
      expect(search.map((g: any) => g.name)).toEqual(['رياضيات 3ث - السبت']);
      const branch = (await api(app).get(`/groups?branchId=${branch2}`).set(as(A.owner)).expect(200)).body;
      expect(branch.map((g: any) => g.name)).toEqual(['إنجليزي المعادي']);
    });
  });

  describe('isolation', () => {
    it('center B can neither see nor change center A groups, nor use A rooms or teachers', async () => {
      const b = (path: string) => api(app).get(path).set(as(B.owner, B));
      expect((await b('/groups').expect(200)).body).toEqual([]);
      expect((await b(`/groups/${g1}`)).status).toBe(404);
      expect((await api(app).patch(`/groups/${g1}`).set(as(B.owner, B)).send({ capacity: 99 })).status).toBe(404);
      expect((await api(app).post(`/groups/${g1}/deactivate`).set(as(B.owner, B))).status).toBe(404);
      expect((await api(app).post(`/groups/${g1}/students`).set(as(B.owner, B)).send({ studentId: studentIds[1] })).status).toBe(404);
      expect((await api(app).delete(`/groups/${g1}/students/${studentIds[1]}`).set(as(B.owner, B))).status).toBe(404);
      const teacherB = await addMember(app, B, ['TEACHER']);
      const cross = await api(app).post('/groups').set(as(B.owner, B)).send({ ...group(), branchId: B.branchId, teacherId: mona.membershipId });
      expect(cross.body.code).toBe('VALIDATION_FAILED');
      const roomA = await api(app).post('/groups').set(as(B.owner, B)).send({ ...group(), branchId: B.branchId, teacherId: teacherB.membershipId });
      expect(roomA.body.details.fields).toHaveProperty(['slots.0.roomId']);
      // B's own room at A's exact times is fine: schedules never mix across centers.
      const roomBId = (await api(app).post('/rooms').set(as(B.owner, B)).send({ branchId: B.branchId, name: 'قاعة 1', capacity: 20 }).expect(201)).body.id;
      await api(app).post('/groups').set(as(B.owner, B)).send({ ...group(), branchId: B.branchId, teacherId: teacherB.membershipId, slots: [at(SAT, H(16), H(17, 30), roomBId)] }).expect(201);
    });
  });
});
