import { INestApplication } from '@nestjs/common';
import { addDays, dayIn, weekdayOf } from '@devora/shared';
import { Actor, CenterFixture, addMember, api, createApp, createCenter, createPlatformAdmin, inCenter, prismaOf, resetDb } from './helpers';
import { withTenant } from '../src/common/tenancy/tenant-context';
import { MockNotificationChannel, NOTIFICATION_CHANNEL } from '../src/modules/notifications/notification-channel';
import { NotificationsService } from '../src/modules/notifications/notifications.service';

type Member = Actor & { membershipId: string };
const H = (h: number, m = 0) => h * 60 + m;
const ALL_WEEK = [0, 1, 2, 3, 4, 5, 6];

describe('attendance & absence notices', () => {
  let app: INestApplication;
  let A: CenterFixture;
  let B: CenterFixture;
  let staff: Member;
  let mona: Member; // teaches g
  let karim: Member; // teaches nothing here
  let room: string;
  let g: string; // meets every day 10:00–11:30, so today, yesterday and tomorrow all have a meeting
  let other: string; // another group, for guests
  let students: { id: string; code: number; name: string }[] = [];
  let outsider: { id: string; code: number; name: string };
  let channel: MockNotificationChannel;
  let notifications: NotificationsService;

  const today = () => dayIn(new Date(), 'Africa/Cairo');
  const as = (actor: Actor, center = A) => inCenter(actor, center.centerId);
  const meeting = (date = today()) => ({ groupId: g, date, startMin: H(10) });
  const qs = (m: Record<string, unknown>) => new URLSearchParams(Object.entries(m).map(([k, v]) => [k, String(v)])).toString();
  const roster = (actor: Actor, m = meeting()) => api(app).get(`/attendance/session?${qs(m)}`).set(as(actor));
  const save = (actor: Actor, marks: { studentId: string; status: string; guest?: boolean }[], m = meeting()) =>
    api(app).put('/attendance/session').set(as(actor)).send({ ...m, marks });
  const notices = () => withTenant(A.centerId, () => prismaOf(app).notification.findMany({ orderBy: { createdAt: 'asc' } }));
  const newStudent = async (name: string, phone: string) => {
    const res = await api(app).post('/students').set(as(staff)).send({ name, grade: 'SECONDARY_3', branchId: A.branchId, consent: true,
      guardians: [{ name: `ولي أمر ${name}`, phone, relation: 'MOTHER' }] }).expect(201);
    return { id: res.body.id as string, code: res.body.code as number, name };
  };

  beforeAll(async () => {
    app = await createApp();
    await resetDb(app);
    channel = app.get(NOTIFICATION_CHANNEL);
    notifications = app.get(NotificationsService);
    const admin = await createPlatformAdmin(app);
    A = await createCenter(app, admin, 'a');
    B = await createCenter(app, admin, 'b');
    await prismaOf(app).center.update({ where: { id: A.centerId }, data: { plan: 'center' } });
    staff = await addMember(app, A, ['STAFF']);
    mona = await addMember(app, A, ['TEACHER']);
    karim = await addMember(app, A, ['TEACHER']);
    room = (await api(app).post('/rooms').set(as(A.owner)).send({ branchId: A.branchId, name: 'قاعة 1', capacity: 40 }).expect(201)).body.id;
    const room2 = (await api(app).post('/rooms').set(as(A.owner)).send({ branchId: A.branchId, name: 'قاعة 2', capacity: 40 }).expect(201)).body.id;
    g = (await api(app).post('/groups').set(as(staff)).send({
      name: 'فيزياء 3ث', subject: 'فيزياء', grade: 'SECONDARY_3', branchId: A.branchId, teacherId: mona.membershipId, capacity: 30,
      slots: ALL_WEEK.map((weekday) => ({ weekday, startMin: H(10), endMin: H(11, 30), roomId: room })),
    }).expect(201)).body.id;
    other = (await api(app).post('/groups').set(as(staff)).send({
      name: 'كيمياء 3ث', subject: 'كيمياء', grade: 'SECONDARY_3', branchId: A.branchId, teacherId: karim.membershipId, capacity: 30,
      slots: [{ weekday: weekdayOf(today()), startMin: H(13), endMin: H(14), roomId: room2 }],
    }).expect(201)).body.id;
    students = [await newStudent('يوسف محمود', '01022220001'), await newStudent('سلمى أحمد', '01022220002'), await newStudent('مريم علي', '01022220003')];
    outsider = await newStudent('عمر حسن', '01022220004');
    for (const s of students) await api(app).post(`/groups/${g}/students`).set(as(staff)).send({ studentId: s.id }).expect(201);
    await api(app).post(`/groups/${other}/students`).set(as(staff)).send({ studentId: outsider.id }).expect(201);
    // Enrolled since last month, so past meetings have them on the roster.
    await withTenant(A.centerId, () => prismaOf(app).enrollment.updateMany({ data: { joinedAt: new Date(Date.now() - 40 * 86_400_000) } }));
  });
  afterAll(() => app.close());

  describe('day and roster', () => {
    it("lists today's meetings in scope; a teacher sees only their own groups", async () => {
      const day = (await api(app).get('/attendance/day').set(as(staff)).expect(200)).body;
      expect(day).toMatchObject({ date: today(), weekday: weekdayOf(today()), isToday: true, editable: true });
      expect(day.sessions.map((s: { groupName: string }) => s.groupName)).toEqual(['فيزياء 3ث', 'كيمياء 3ث']);
      expect(day.sessions[0]).toMatchObject({ groupId: g, startMin: H(10), endMin: H(11, 30), roomName: 'قاعة 1', enrolled: 3, sessionId: null, counts: null });

      const mine = (await api(app).get('/attendance/day').set(as(mona)).expect(200)).body;
      expect(mine.sessions.map((s: { groupId: string }) => s.groupId)).toEqual([g]);
    });

    it('a roster lists enrolled students, unmarked; unknown meetings and other teachers get 404', async () => {
      const r = (await roster(staff).expect(200)).body;
      expect(r).toMatchObject({ sessionId: null, isToday: true, editable: true, timezone: 'Africa/Cairo', roomName: 'قاعة 1', counts: { unmarked: 3 } });
      expect(r.students.map((s: { name: string; status: unknown }) => [s.name, s.status])).toEqual([['سلمى أحمد', null], ['مريم علي', null], ['يوسف محمود', null]]);
      await roster(staff, { ...meeting(), startMin: H(9) }).expect(404);
      await roster(karim).expect(404);
      await api(app).get('/attendance/session?groupId=x&date=2026-13-01&startMin=600').set(as(staff)).expect(400);
    });
  });

  describe('taking attendance', () => {
    it('all present, then exceptions; the meeting is created once and audited', async () => {
      const all = await save(staff, students.map((s) => ({ studentId: s.id, status: 'PRESENT' }))).expect(200);
      expect(all.body.counts).toMatchObject({ present: 3, unmarked: 0 });
      const r = await save(mona, [{ studentId: students[1]!.id, status: 'LATE' }, { studentId: students[2]!.id, status: 'EXCUSED' }]).expect(200);
      expect(r.body.counts).toEqual({ present: 1, absent: 0, late: 1, excused: 1, unmarked: 0 });
      const sessions = await withTenant(A.centerId, () => prismaOf(app).classSession.findMany({ where: { groupId: g } }));
      expect(sessions).toHaveLength(1);
      const logs = await withTenant(A.centerId, () => prismaOf(app).auditLog.findMany({ where: { entityId: sessions[0]!.id }, orderBy: { createdAt: 'asc' } }));
      expect(logs.map((l) => l.action)).toEqual(['attendance.save', 'attendance.save']);
      expect(logs[1]!.after).toMatchObject({ marks: { [students[1]!.id]: 'LATE' } });

      const day = (await api(app).get('/attendance/day').set(as(staff)).expect(200)).body;
      expect(day.sessions[0]).toMatchObject({ sessionId: sessions[0]!.id, counts: { present: 1, late: 1, excused: 1, unmarked: 0 } });
    });

    it('a teacher cannot mark another teacher’s group, and duplicates are refused', async () => {
      await save(karim, [{ studentId: students[0]!.id, status: 'ABSENT' }]).expect(404);
      const dup = await save(staff, [{ studentId: students[0]!.id, status: 'ABSENT' }, { studentId: students[0]!.id, status: 'PRESENT' }]);
      expect(dup.body.code).toBe('VALIDATION_FAILED');
    });

    it('two desks saving a new meeting at the same moment make one meeting with both marks', async () => {
      const m = { groupId: other, date: today(), startMin: H(13) };
      const [a, b] = await Promise.all([
        save(staff, [{ studentId: outsider.id, status: 'PRESENT' }], m),
        save(karim, [{ studentId: outsider.id, status: 'LATE' }], m),
      ]);
      expect([a.status, b.status]).toEqual([200, 200]);
      const rows = await withTenant(A.centerId, () => prismaOf(app).classSession.findMany({ where: { groupId: other } }));
      expect(rows).toHaveLength(1);
    });
  });

  describe('guests and codes', () => {
    it('someone outside the group needs "guest", and a guest is only present or late', async () => {
      const refused = await save(staff, [{ studentId: outsider.id, status: 'PRESENT' }]);
      expect(refused.status).toBe(409);
      expect(refused.body).toMatchObject({ code: 'NOT_IN_GROUP', details: { studentIds: [outsider.id] } });
      expect((await save(staff, [{ studentId: outsider.id, status: 'ABSENT', guest: true }])).body.code).toBe('VALIDATION_FAILED');
      const ok = await save(staff, [{ studentId: outsider.id, status: 'PRESENT', guest: true }]).expect(200);
      expect(ok.body.students.find((s: { id: string }) => s.id === outsider.id)).toMatchObject({ guest: true, enrolled: false, status: 'PRESENT' });
    });

    it('code + Enter marks present; unknown codes and outsiders are explained', async () => {
      const byCode = (body: Record<string, unknown>) => api(app).post('/attendance/session/code').set(as(staff)).send({ ...meeting(), ...body });
      const ok = await byCode({ code: students[2]!.code }).expect(200);
      expect(ok.body.student).toMatchObject({ id: students[2]!.id, name: 'مريم علي' });
      expect(ok.body.roster.students.find((s: { id: string }) => s.id === students[2]!.id).status).toBe('PRESENT');
      expect((await byCode({ code: 99999 })).status).toBe(404);

      const m = { groupId: other, date: today(), startMin: H(13) };
      const out = await api(app).post('/attendance/session/code').set(as(staff)).send({ ...m, code: students[0]!.code });
      expect(out.body).toMatchObject({ code: 'NOT_IN_GROUP', details: { student: { id: students[0]!.id, name: 'يوسف محمود', code: students[0]!.code } } });
      await api(app).post('/attendance/session/code').set(as(staff)).send({ ...m, code: students[0]!.code, guest: true, status: 'LATE' }).expect(200);
    });
  });

  describe('absence notices', () => {
    it('an absence queues a notice after the center delay; correcting it in time cancels it', async () => {
      const before = Date.now();
      await save(staff, [{ studentId: students[0]!.id, status: 'ABSENT' }]).expect(200);
      let [n] = await notices();
      expect(n).toMatchObject({ kind: 'ABSENCE', status: 'PENDING', studentId: students[0]!.id });
      expect(n!.sendAfter.getTime()).toBeGreaterThanOrEqual(before + 15 * 60_000 - 1000);
      const r = (await roster(staff).expect(200)).body;
      expect(r.students.find((s: { id: string }) => s.id === students[0]!.id).notice).toMatchObject({ status: 'PENDING' });

      expect(await notifications.dispatchDue(new Date())).toMatchObject({ sent: 0 }); // not due yet
      await save(staff, [{ studentId: students[0]!.id, status: 'PRESENT' }]).expect(200);
      [n] = await notices();
      expect(n!.status).toBe('CANCELLED');
      expect((await notifications.dispatchDue(new Date(Date.now() + 60 * 60_000))).sent).toBe(0);
    });

    it('when due, the main contact gets one message; later corrections never send twice', async () => {
      await save(staff, [{ studentId: students[0]!.id, status: 'ABSENT' }]).expect(200);
      const [n] = await notices();
      expect(n!.status).toBe('PENDING'); // the same row, queued again
      const sentBefore = channel.sent.length;
      expect((await notifications.dispatchDue(new Date(Date.now() + 16 * 60_000))).sent).toBe(1);
      const msg = channel.sent.at(-1)!;
      expect(channel.sent.length).toBe(sentBefore + 1);
      expect(msg.body).toContain('يوسف محمود');
      expect(msg.body).toContain('فيزياء 3ث');
      expect(msg.to).toMatchObject({ name: 'ولي أمر يوسف محمود', phone: '01022220001' });
      const [sent] = await notices();
      expect(sent).toMatchObject({ status: 'SENT', channel: 'mock', title: expect.stringContaining('غياب') });

      await save(staff, [{ studentId: students[0]!.id, status: 'PRESENT' }]).expect(200);
      await save(staff, [{ studentId: students[0]!.id, status: 'ABSENT' }]).expect(200);
      expect((await notifications.dispatchDue(new Date(Date.now() + 60 * 60_000))).sent).toBe(0);
      expect((await notices())[0]!.status).toBe('SENT');
    });

    it('a failing channel is retried with backoff, then marked failed', async () => {
      await api(app).patch('/center').set(as(A.owner)).send({ absenceNoticeDelayMin: 0 }).expect(200);
      await save(staff, [{ studentId: students[1]!.id, status: 'ABSENT' }]).expect(200);
      channel.failNext = 3;
      let t = Date.now() + 1000;
      for (let i = 0; i < 3; i++) {
        await notifications.dispatchDue(new Date(t));
        t += 10 * 60_000;
      }
      const n = (await notices()).find((x) => x.studentId === students[1]!.id)!;
      expect(n).toMatchObject({ status: 'FAILED', attempts: 3, lastError: 'mock failure' });
      await api(app).patch('/center').set(as(A.owner)).send({ absenceNoticeDelayMin: 15 }).expect(200);
    });

    it('only the owner sets the delay, within 0–240 minutes', async () => {
      await api(app).patch('/center').set(as(staff)).send({ absenceNoticeDelayMin: 5 }).expect(403);
      expect((await api(app).patch('/center').set(as(A.owner)).send({ absenceNoticeDelayMin: 241 })).body.code).toBe('VALIDATION_FAILED');
      expect((await api(app).get('/center').set(as(staff)).expect(200)).body.absenceNoticeDelayMin).toBe(15);
    });
  });

  describe('edit window', () => {
    it('yesterday: closed for the desk and teachers, open for the owner without notices', async () => {
      const y = meeting(addDays(today(), -1));
      expect((await save(staff, [{ studentId: students[0]!.id, status: 'ABSENT' }], y)).body).toMatchObject({ code: 'ATTENDANCE_LOCKED', details: { reason: 'closed' } });
      expect((await roster(staff, y).expect(200)).body).toMatchObject({ editable: false, lockReason: 'closed', isToday: false });
      const count = (await notices()).length;
      await save(A.owner, [{ studentId: students[0]!.id, status: 'ABSENT' }], y).expect(200);
      expect((await notices()).length).toBe(count); // no "absent today" message about another day
    });

    it('the future is never open, not even for the owner', async () => {
      const res = await save(A.owner, [{ studentId: students[0]!.id, status: 'PRESENT' }], meeting(addDays(today(), 1)));
      expect(res.body).toMatchObject({ code: 'ATTENDANCE_LOCKED', details: { reason: 'future' } });
    });

    it('a paused group has no new meetings, but its held ones stay readable', async () => {
      await api(app).post(`/groups/${other}/deactivate`).set(as(staff)).expect(200);
      await roster(staff, { groupId: other, date: today(), startMin: H(13) }).expect(200);
      const day = (await api(app).get('/attendance/day').set(as(staff)).expect(200)).body;
      expect(day.sessions.find((s: { groupId: string }) => s.groupId === other)).toMatchObject({ active: false });
      await roster(staff, { groupId: other, date: addDays(today(), -7), startMin: H(13) }).expect(404);
      await api(app).post(`/groups/${other}/activate`).set(as(staff)).expect(200);
    });
  });

  describe('student month and access', () => {
    it("the profile month lists the student's meetings with counts", async () => {
      const res = await api(app).get(`/attendance/students/${students[0]!.id}`).set(as(staff)).expect(200);
      expect(res.body.month).toBe(today().slice(0, 7));
      expect(res.body.records.find((r: { date: string; groupId: string }) => r.date === today() && r.groupId === g))
        .toMatchObject({ groupName: 'فيزياء 3ث', status: 'ABSENT', guest: false, startMin: H(10) });
      expect(res.body.records.find((r: { groupId: string }) => r.groupId === other)).toMatchObject({ guest: true, status: 'LATE' });
      expect(res.body.counts.absent).toBeGreaterThanOrEqual(1);
      await api(app).get(`/attendance/students/${students[0]!.id}`).set(as(mona)).expect(403);
      expect((await api(app).get(`/attendance/students/${students[0]!.id}?month=2026-13`).set(as(staff))).body.code).toBe('VALIDATION_FAILED');
    });

    it('another center sees none of it', async () => {
      await roster(B.owner, meeting()).set(as(B.owner, B)).expect(404);
      await api(app).put('/attendance/session').set(as(B.owner, B)).send({ ...meeting(), marks: [{ studentId: students[0]!.id, status: 'ABSENT' }] }).expect(404);
      await api(app).get(`/attendance/students/${students[0]!.id}`).set(as(B.owner, B)).expect(404);
      const day = (await api(app).get('/attendance/day').set(as(B.owner, B)).expect(200)).body;
      expect(day.sessions).toEqual([]);
      const byCode = await api(app).post('/attendance/session/code').set(as(B.owner, B)).send({ ...meeting(), code: students[0]!.code });
      expect(byCode.status).toBe(404);
    });
  });
});
