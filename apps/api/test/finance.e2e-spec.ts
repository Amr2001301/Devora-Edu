import { INestApplication } from '@nestjs/common';
import { addDays, addMonths, dayIn, monthOf } from '@devora/shared';
import { Actor, CenterFixture, addMember, api, createApp, createCenter, createPlatformAdmin, inCenter, prismaOf, resetDb } from './helpers';
import { withTenant } from '../src/common/tenancy/tenant-context';
import { BillingService } from '../src/modules/billing/billing.service';
import { MockNotificationChannel, NOTIFICATION_CHANNEL } from '../src/modules/notifications/notification-channel';
import { NotificationsService } from '../src/modules/notifications/notifications.service';

type Member = Actor & { membershipId: string };
type Charge = { id: string; kind: string; groupId: string; remaining: number; amount: number; discount: number; paid: number; dueDate: string; installmentNo: number | null };
const H = (h: number, m = 0) => h * 60 + m;
const ALL_WEEK = [0, 1, 2, 3, 4, 5, 6];
const EGP = (n: number) => n * 100;

describe('fees, charges & receipts', () => {
  let app: INestApplication;
  let A: CenterFixture;
  let B: CenterFixture;
  let staff: Member;
  let staff2: Member;
  let accountant: Member;
  let teacher: Member;
  let room: string;
  let gm: string; // monthly 400
  let gs: string; // per session 50, meets every day 15:00
  let gc: string; // course 900 in 3
  let gf: string; // free (for now)
  let s1: string;
  let s2: string;
  let s3: string;
  let billing: BillingService;
  let channel: MockNotificationChannel;

  const today = () => dayIn(new Date(), 'Africa/Cairo');
  const as = (actor: Actor, center = A) => inCenter(actor, center.centerId);
  const db = <T>(fn: () => Promise<T>) => withTenant(A.centerId, fn);
  const dues = async (studentId: string, actor: Actor = staff) => (await api(app).get(`/finance/students/${studentId}/dues`).set(as(actor)).expect(200)).body;
  const chargesOf = async (studentId: string, groupId?: string): Promise<Charge[]> =>
    (await dues(studentId)).charges.filter((c: Charge) => !groupId || c.groupId === groupId);
  const collect = (actor: Actor, studentId: string, lines: { chargeId: string; amount: number }[], method = 'CASH', reference?: string) =>
    api(app).post('/finance/receipts').set(as(actor)).send({ studentId, method, reference, lines });
  const newStudent = async (name: string, phone: string) =>
    (await api(app).post('/students').set(as(staff)).send({ name, grade: 'SECONDARY_3', branchId: A.branchId, consent: true,
      guardians: [{ name: `ولي أمر ${name}`, phone, relation: 'MOTHER' }] }).expect(201)).body.id as string;
  const group = async (name: string, startMin: number, fee: Record<string, unknown>) =>
    (await api(app).post('/groups').set(as(staff)).send({
      name, subject: 'رياضيات', grade: 'SECONDARY_3', branchId: A.branchId, teacherId: teacher.membershipId, capacity: 30,
      slots: ALL_WEEK.map((weekday) => ({ weekday, startMin, endMin: startMin + 60, roomId: room })), ...fee,
    }).expect(201)).body.id as string;
  const enroll = (groupId: string, studentId: string) => api(app).post(`/groups/${groupId}/students`).set(as(staff)).send({ studentId }).expect(201);

  beforeAll(async () => {
    app = await createApp();
    await resetDb(app);
    billing = app.get(BillingService);
    channel = app.get(NOTIFICATION_CHANNEL);
    const admin = await createPlatformAdmin(app);
    A = await createCenter(app, admin, 'a');
    B = await createCenter(app, admin, 'b');
    await prismaOf(app).center.update({ where: { id: A.centerId }, data: { plan: 'center' } });
    staff = await addMember(app, A, ['STAFF']);
    staff2 = await addMember(app, A, ['STAFF']);
    accountant = await addMember(app, A, ['ACCOUNTANT']);
    teacher = await addMember(app, A, ['TEACHER']);
    room = (await api(app).post('/rooms').set(as(A.owner)).send({ branchId: A.branchId, name: 'قاعة 1', capacity: 40 }).expect(201)).body.id;
    gm = await group('شهري', H(10), { feeType: 'MONTHLY', feeAmount: EGP(400) });
    gs = await group('بالحصة', H(15), { feeType: 'PER_SESSION', feeAmount: EGP(50) });
    gc = await group('كورس', H(17), { feeType: 'COURSE', feeAmount: EGP(900), installments: 3 });
    gf = await group('مجاني', H(19), {});
    s1 = await newStudent('يوسف محمود', '01033330001');
    s2 = await newStudent('سلمى أحمد', '01033330002');
    s3 = await newStudent('مريم علي', '01033330003');
  });
  afterAll(() => app.close());

  describe('group fees', () => {
    it('stores the fee on the group; a fee type needs an amount; installments only for a course', async () => {
      const g = (await api(app).get(`/groups/${gc}`).set(as(staff)).expect(200)).body;
      expect(g).toMatchObject({ feeType: 'COURSE', feeAmount: EGP(900), installments: 3 });
      expect((await api(app).get(`/groups/${gm}`).set(as(staff)).expect(200)).body).toMatchObject({ feeType: 'MONTHLY', installments: 1 });
      expect((await api(app).get(`/groups/${gf}`).set(as(staff)).expect(200)).body).toMatchObject({ feeType: null, feeAmount: 0 });
      const bad = await api(app).patch(`/groups/${gf}`).set(as(staff)).send({ feeType: 'MONTHLY' }).expect(400);
      expect(bad.body.details.fields.feeAmount).toEqual(['required']);
      await api(app).patch(`/groups/${gf}`).set(as(staff)).send({ feeType: 'MONTHLY', feeAmount: 10.5 }).expect(400);
      await api(app).patch(`/groups/${gf}`).set(as(staff)).send({ feeType: 'COURSE', feeAmount: 100, installments: 13 }).expect(400);
    });

    it('teachers see no money', async () => {
      await api(app).get(`/finance/students/${s1}/dues`).set(as(teacher)).expect(403);
      await api(app).get('/finance/receipts').set(as(teacher)).expect(403);
      await api(app).get('/finance/overdue').set(as(teacher)).expect(403);
      await collect(teacher, s1, [{ chargeId: s1, amount: 1 }]).expect(403);
    });
  });

  describe('charges', () => {
    it('joining a monthly group owes the full current month, once', async () => {
      await enroll(gm, s1);
      const [c] = await chargesOf(s1, gm);
      expect(c).toMatchObject({ kind: 'MONTHLY', branchId: A.branchId, branchName: expect.any(String), period: monthOf(today()), amount: EGP(400), discount: 0, paid: 0, remaining: EGP(400), dueDate: today(), overdue: false });
      // Leaving and coming back the same month does not charge twice.
      await api(app).delete(`/groups/${gm}/students/${s1}`).set(as(staff)).expect(200);
      await enroll(gm, s1);
      expect(await chargesOf(s1, gm)).toHaveLength(1);
    });

    it('joining a course owes its installments, monthly from today, adding up to the total', async () => {
      await enroll(gc, s1);
      const inst = await chargesOf(s1, gc);
      expect(inst.map((c) => [c.installmentNo, c.amount, c.dueDate])).toEqual([
        [1, EGP(300), today()], [2, EGP(300), addMonths(today(), 1)], [3, EGP(300), addMonths(today(), 2)],
      ]);
      const d = await dues(s1);
      expect(d.totals).toEqual({ open: EGP(1300), due: EGP(700), overdue: 0, upcoming: EGP(600) });
      expect(d.charges.map((c: Charge) => c.dueDate)).toEqual([...d.charges.map((c: Charge) => c.dueDate)].sort());
    });

    it('the monthly sweep charges active students of monthly groups, idempotently', async () => {
      await enroll(gf, s3);
      expect(await chargesOf(s3)).toHaveLength(0);
      await api(app).patch(`/groups/${gf}`).set(as(staff)).send({ feeType: 'MONTHLY', feeAmount: EGP(200) }).expect(200);
      expect(await chargesOf(s3)).toHaveLength(0); // price changes only affect what is charged from now on
      expect(await billing.ensureCurrentMonth()).toBeGreaterThanOrEqual(1);
      const [c] = await chargesOf(s3, gf);
      expect(c).toMatchObject({ kind: 'MONTHLY', amount: EGP(200), dueDate: `${monthOf(today())}-01` });
      expect(await billing.ensureCurrentMonth()).toBe(0);
    });

    it('per session: everyone on the roster owes a held session, absent included; excused does not; guests who attend do', async () => {
      await enroll(gs, s1);
      await enroll(gs, s2);
      const save = (marks: { studentId: string; status: string; guest?: boolean }[]) =>
        api(app).put('/attendance/session').set(as(staff)).send({ groupId: gs, date: today(), startMin: H(15), marks }).expect(200);
      await save([{ studentId: s1, status: 'ABSENT' }, { studentId: s2, status: 'EXCUSED' }, { studentId: s3, status: 'PRESENT', guest: true }]);
      expect((await chargesOf(s1, gs)).map((c) => [c.kind, c.amount])).toEqual([['SESSION', EGP(50)]]);
      expect(await chargesOf(s2, gs)).toHaveLength(0);
      expect(await chargesOf(s3, gs)).toHaveLength(1);
      // Corrections follow: s2 came after all, s1 was excused.
      await save([{ studentId: s2, status: 'PRESENT' }, { studentId: s1, status: 'EXCUSED' }]);
      expect(await chargesOf(s2, gs)).toHaveLength(1);
      expect(await chargesOf(s1, gs)).toHaveLength(0);
      const cancelled = await db(() => prismaOf(app).charge.findFirstOrThrow({ where: { studentId: s1, groupId: gs } }));
      expect(cancelled).toMatchObject({ cancelReason: 'EXCUSED' });
      // A paid session stays charged even if marked excused later.
      const [c2] = await chargesOf(s2, gs);
      await collect(staff, s2, [{ chargeId: c2!.id, amount: EGP(50) }]).expect(201);
      await save([{ studentId: s2, status: 'EXCUSED' }]);
      expect(await db(() => prismaOf(app).charge.findFirstOrThrow({ where: { studentId: s2, groupId: gs } }))).toMatchObject({ cancelledAt: null });
      await save([{ studentId: s1, status: 'PRESENT' }]);
      expect(await chargesOf(s1, gs)).toHaveLength(1);
    });
  });

  describe('receipts', () => {
    it('collects over several charges, numbered per branch; no overpaying', async () => {
      const [monthly] = await chargesOf(s1, gm);
      const [inst1] = await chargesOf(s1, gc);
      const before = (await db(() => prismaOf(app).branch.findUniqueOrThrow({ where: { id: A.branchId } }))).receiptSeq;
      const r = (await collect(staff, s1, [{ chargeId: monthly!.id, amount: EGP(400) }, { chargeId: inst1!.id, amount: EGP(100) }]).expect(201)).body;
      expect(r).toMatchObject({ number: before + 1, code: String(before + 1), amount: EGP(500), method: 'CASH', reference: null, voided: false, student: { id: s1 } });
      expect(r.lines.map((l: { groupName: string; amount: number }) => [l.groupName, l.amount])).toEqual([['شهري', EGP(400)], ['كورس', EGP(100)]]);
      expect(await chargesOf(s1, gm)).toHaveLength(0); // fully paid
      expect((await chargesOf(s1, gc))[0]).toMatchObject({ id: inst1!.id, paid: EGP(100), remaining: EGP(200) });

      const over = await collect(staff, s1, [{ chargeId: inst1!.id, amount: EGP(201) }]).expect(409);
      expect(over.body).toMatchObject({ code: 'AMOUNT_EXCEEDS_DUE', details: { remaining: EGP(200) } });
      expect((await collect(staff, s1, [{ chargeId: monthly!.id, amount: 1 }]).expect(409)).body.code).toBe('CHARGE_NOT_OPEN');
      await collect(staff, s1, [{ chargeId: inst1!.id, amount: 1 }, { chargeId: inst1!.id, amount: 1 }]).expect(400);
      await collect(staff, s1, [{ chargeId: inst1!.id, amount: 0 }]).expect(400);
      await collect(staff, s1, [{ chargeId: inst1!.id, amount: 1.5 }]).expect(400);
      // A wallet / InstaPay payment needs its transaction reference.
      expect((await collect(staff, s1, [{ chargeId: inst1!.id, amount: 1 }], 'WALLET').expect(400)).body.details.fields.reference).toEqual(['required']);
      const w = (await collect(staff, s1, [{ chargeId: inst1!.id, amount: EGP(50) }], 'INSTAPAY', ' TX-99812 ').expect(201)).body;
      expect(w).toMatchObject({ method: 'INSTAPAY', reference: 'TX-99812', number: before + 2 });
      // Someone else's charge cannot be put on this student's receipt.
      const [other] = await chargesOf(s3, gf);
      await collect(staff, s1, [{ chargeId: other!.id, amount: 1 }]).expect(404);
    });

    it('two desks paying the same balance at once: one wins, numbers stay unique and gap-free', async () => {
      const [inst1] = await chargesOf(s1, gc);
      const results = await Promise.all([1, 2, 3].map(() => collect(staff, s1, [{ chargeId: inst1!.id, amount: inst1!.remaining }])));
      expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
      const numbers = (await db(() => prismaOf(app).receipt.findMany({ where: { branchId: A.branchId }, orderBy: { number: 'asc' } }))).map((r) => r.number);
      expect(numbers).toEqual(numbers.map((_, i) => i + 1));
    });

    it('the front desk voids its own receipt the same day; not someone else’s; the accountant and the owner any time', async () => {
      const [inst2] = (await chargesOf(s1, gc)).filter((c) => c.installmentNo === 2);
      const mine = (await collect(staff, s1, [{ chargeId: inst2!.id, amount: EGP(100) }]).expect(201)).body;
      expect((await api(app).post(`/finance/receipts/${mine.id}/void`).set(as(staff2)).send({ reason: 'غلط في المبلغ' }).expect(403)).body.code).toBe('VOID_NOT_ALLOWED');
      await api(app).post(`/finance/receipts/${mine.id}/void`).set(as(staff)).send({ reason: 'x' }).expect(400); // reason too short
      const v = (await api(app).post(`/finance/receipts/${mine.id}/void`).set(as(staff)).send({ reason: 'غلط في المبلغ' }).expect(200)).body;
      expect(v).toMatchObject({ voided: true, voidReason: 'غلط في المبلغ', voidedBy: expect.any(String) });
      expect((await api(app).post(`/finance/receipts/${mine.id}/void`).set(as(A.owner)).send({ reason: 'مرة تانية' }).expect(409)).body.code).toBe('RECEIPT_ALREADY_VOIDED');
      // The money no longer counts.
      expect((await chargesOf(s1, gc)).find((c) => c.id === inst2!.id)).toMatchObject({ paid: 0, remaining: EGP(300) });

      // Yesterday's receipt: the desk cannot void it any more; the accountant can.
      const old = (await collect(staff, s1, [{ chargeId: inst2!.id, amount: EGP(100) }]).expect(201)).body;
      await db(() => prismaOf(app).receipt.update({ where: { id: old.id }, data: { createdAt: new Date(Date.now() - 2 * 86_400_000) } }));
      await api(app).post(`/finance/receipts/${old.id}/void`).set(as(staff)).send({ reason: 'غلط في المبلغ' }).expect(403);
      await api(app).post(`/finance/receipts/${old.id}/void`).set(as(accountant)).send({ reason: 'مراجعة الحسابات' }).expect(200);
      const audit = await db(() => prismaOf(app).auditLog.findMany({ where: { action: 'receipt.void' } }));
      expect(audit).toHaveLength(2);
    });

    it('lists receipts of a period with totals per method; void ones are shown but not counted', async () => {
      const list = (await api(app).get('/finance/receipts').set(as(accountant)).expect(200)).body;
      expect(list).toMatchObject({ from: today(), to: today() });
      const valid = list.items.filter((r: { voided: boolean }) => !r.voided);
      const sum = valid.reduce((a: number, r: { amount: number }) => a + r.amount, 0);
      expect(list.totals.amount).toBe(sum);
      expect(list.totals.byMethod.INSTAPAY).toBe(EGP(50));
      expect(list.totals.byMethod.CASH + list.totals.byMethod.WALLET + list.totals.byMethod.INSTAPAY).toBe(sum);
      expect(list.totals.voided).toBe(1); // the other void one was issued two days ago
      expect(list.items[0].createdBy).toEqual(expect.any(String));
      const voids = (await api(app).get('/finance/receipts?status=void').set(as(accountant)).expect(200)).body;
      expect(voids.items.every((r: { voided: boolean }) => r.voided)).toBe(true);
      const insta = (await api(app).get('/finance/receipts?method=INSTAPAY').set(as(accountant)).expect(200)).body;
      expect(insta.items).toHaveLength(1);
      await api(app).get(`/finance/receipts?from=${today()}&to=${addDays(today(), -1)}`).set(as(accountant)).expect(400);
      await api(app).get(`/finance/receipts?from=${addDays(today(), -100)}&to=${today()}`).set(as(accountant)).expect(400);
      const week = (await api(app).get(`/finance/receipts?from=${addDays(today(), -7)}&to=${today()}`).set(as(accountant)).expect(200)).body;
      expect(week.totals.voided).toBe(2);
    });

    it('exporting receipts is audited: who, which period and filters, how many', async () => {
      const from = addDays(today(), -7);
      const out = (await api(app).post('/finance/receipts/export').set(as(accountant)).send({ from, to: today(), status: 'valid' }).expect(200)).body;
      expect(out.items.length).toBeGreaterThan(0);
      expect(out.items.every((r: { voided: boolean }) => !r.voided)).toBe(true);
      const log = await db(() => prismaOf(app).auditLog.findFirstOrThrow({ where: { action: 'receipts.export' }, orderBy: { createdAt: 'desc' } }));
      expect(log).toMatchObject({ actorUserId: accountant.userId, entity: 'Receipt', after: { from, to: today(), status: 'valid', count: out.items.length } });
      await api(app).post('/finance/receipts/export').set(as(accountant)).send({ from: today(), to: addDays(today(), -1) }).expect(400);
      await api(app).post('/finance/receipts/export').set(as(teacher)).send({}).expect(403);
    });
  });

  describe('finding who pays', () => {
    it('by code (first), Arabic-tolerant name, or a guardian mobile; the accountant too; not teachers', async () => {
      const code = (await dues(s1)).student.code as number;
      const byCode = (await api(app).get(`/finance/payers?q=${code}`).set(as(accountant)).expect(200)).body;
      expect(byCode[0]).toMatchObject({ id: s1, code, name: 'يوسف محمود', active: true, branchName: expect.any(String) });
      const byName = (await api(app).get(`/finance/payers?q=${encodeURIComponent('سلمي')}`).set(as(staff)).expect(200)).body;
      expect(byName.map((s: { id: string }) => s.id)).toEqual([s2]);
      const byPhone = (await api(app).get('/finance/payers?q=01033330003').set(as(A.owner)).expect(200)).body;
      expect(byPhone.map((s: { id: string }) => s.id)).toEqual([s3]);
      await api(app).get('/finance/payers?q=').set(as(staff)).expect(400);
      await api(app).get(`/finance/payers?q=${'x'.repeat(61)}`).set(as(staff)).expect(400);
      await api(app).get(`/finance/payers?q=${code}`).set(as(teacher)).expect(403);
    });
  });

  describe('discounts', () => {
    it('the owner and the accountant set a discount with a reason; never below what is paid', async () => {
      const [inst3] = (await chargesOf(s1, gc)).filter((c) => c.installmentNo === 3);
      await api(app).patch(`/finance/charges/${inst3!.id}/discount`).set(as(staff)).send({ discount: EGP(50), reason: 'أخوات' }).expect(403);
      const c = (await api(app).patch(`/finance/charges/${inst3!.id}/discount`).set(as(accountant)).send({ discount: EGP(50), reason: 'أخوات' }).expect(200)).body;
      expect(c).toMatchObject({ discount: EGP(50), discountReason: 'أخوات', remaining: EGP(250) });
      await collect(staff, s1, [{ chargeId: inst3!.id, amount: EGP(200) }]).expect(201);
      const tooMuch = await api(app).patch(`/finance/charges/${inst3!.id}/discount`).set(as(A.owner)).send({ discount: EGP(150), reason: 'خصم' }).expect(409);
      expect(tooMuch.body.code).toBe('AMOUNT_EXCEEDS_DUE');
      await api(app).patch(`/finance/charges/${inst3!.id}/discount`).set(as(A.owner)).send({ discount: EGP(100), reason: 'خصم كامل الباقي' }).expect(200);
      expect((await chargesOf(s1, gc)).find((x) => x.id === inst3!.id)).toBeUndefined(); // nothing left to pay
      expect(await db(() => prismaOf(app).auditLog.count({ where: { action: 'charge.discount' } }))).toBe(2);
    });
  });

  describe('leaving', () => {
    it('leaving a group drops what is not due yet and not paid; what is due stays owed', async () => {
      await enroll(gc, s2);
      const [, inst2] = await chargesOf(s2, gc);
      await collect(staff, s2, [{ chargeId: inst2!.id, amount: EGP(10) }]).expect(201); // paid ahead: kept
      await api(app).delete(`/groups/${gc}/students/${s2}`).set(as(staff)).expect(200);
      expect((await chargesOf(s2, gc)).map((c) => c.installmentNo)).toEqual([1, 2]);
      const third = await db(() => prismaOf(app).charge.findFirstOrThrow({ where: { studentId: s2, groupId: gc, installmentNo: 3 } }));
      expect(third).toMatchObject({ cancelReason: 'LEFT_GROUP' });
    });

    it('deactivating a student does the same for every group', async () => {
      const s4 = await newStudent('عمر حسن', '01033330004');
      await enroll(gc, s4);
      await api(app).post(`/students/${s4}/deactivate`).set(as(staff)).expect(200);
      expect((await chargesOf(s4)).map((c) => c.installmentNo)).toEqual([1]);
    });
  });

  describe('arrears and reminders', () => {
    it('lists students with overdue balances, oldest first per student, filterable by group', async () => {
      await db(() => prismaOf(app).charge.updateMany({ where: { studentId: { in: [s2, s3] }, groupId: { in: [gc, gf] } }, data: { dueDate: new Date(`${addDays(today(), -10)}T00:00:00Z`) } }));
      const list = (await api(app).get('/finance/overdue').set(as(staff)).expect(200)).body;
      const row = (id: string) => list.items.find((i: { student: { id: string } }) => i.student.id === id);
      expect(row(s2)).toMatchObject({ amount: EGP(300 + 290), charges: 2, daysLate: 10, guardian: { phone: '01033330002' }, lastReminder: null });
      expect(row(s3)).toMatchObject({ amount: EGP(200), groups: [{ id: gf, name: 'مجاني' }] });
      expect(row(s1)).toBeUndefined();
      expect(list.totals.amount).toBe(list.items.reduce((a: number, i: { amount: number }) => a + i.amount, 0));
      const byGroup = (await api(app).get(`/finance/overdue?groupId=${gf}`).set(as(staff)).expect(200)).body;
      expect(byGroup.items.map((i: { student: { id: string } }) => i.student.id)).toEqual([s3]);
      expect((await dues(s2)).totals.overdue).toBe(EGP(590));
    });

    it('sends a fee reminder to the primary guardian, at most once a day', async () => {
      const r = (await api(app).post(`/finance/students/${s2}/remind`).set(as(staff)).expect(200)).body;
      expect(r).toMatchObject({ amount: EGP(590), reminder: { status: 'PENDING' } });
      expect((await api(app).post(`/finance/students/${s2}/remind`).set(as(accountant)).expect(429)).body.code).toBe('REMINDER_TOO_SOON');
      const nothing = await api(app).post(`/finance/students/${s1}/remind`).set(as(staff)).expect(400);
      expect(nothing.body.details).toEqual({ reason: 'nothingOverdue' });
      channel.sent.length = 0;
      await app.get(NotificationsService).dispatchDue();
      expect(channel.sent).toHaveLength(1);
      expect(channel.sent[0]).toMatchObject({ data: { kind: 'FEE_REMINDER', studentId: s2 }, body: expect.stringContaining('590 ج.م') });
      const list = (await api(app).get('/finance/overdue').set(as(staff)).expect(200)).body;
      expect(list.items.find((i: { student: { id: string } }) => i.student.id === s2).lastReminder).toMatchObject({ status: 'SENT' });
    });
  });

  describe('money invariants', () => {
    it('receipts == their lines == what charges show as paid; no charge is paid past its amount', async () => {
      const receipts = await db(() => prismaOf(app).receipt.findMany({ include: { lines: true } }));
      for (const r of receipts) expect(r.lines.reduce((a, l) => a + l.amount, 0)).toBe(r.amount);
      const valid = receipts.filter((r) => !r.voidedAt);
      const collected = valid.reduce((a, r) => a + r.amount, 0);
      const charges = await db(() => prismaOf(app).charge.findMany({ include: { lines: { include: { receipt: true } } } }));
      let paid = 0;
      for (const c of charges) {
        const p = c.lines.filter((l) => !l.receipt.voidedAt).reduce((a, l) => a + l.amount, 0);
        expect(p + c.discount).toBeLessThanOrEqual(c.amount);
        if (c.cancelledAt) expect(p).toBe(0);
        paid += p;
      }
      expect(paid).toBe(collected);
    });

    it('receipt lines are append-only; charges and receipts are never hard-deleted', async () => {
      await expect(db(() => prismaOf(app).receiptLine.updateMany({ data: { amount: 1 } }))).rejects.toThrow(/append-only/);
      await expect(db(() => prismaOf(app).receipt.deleteMany({}))).rejects.toThrow();
      await expect(db(() => prismaOf(app).charge.deleteMany({}))).rejects.toThrow();
    });

    it('the database refuses negative or inconsistent money', async () => {
      const c = await db(() => prismaOf(app).charge.findFirstOrThrow({ where: { studentId: s3 } }));
      await expect(db(() => prismaOf(app).charge.update({ where: { id: c.id }, data: { discount: c.amount + 1 } }))).rejects.toThrow();
      const r = await db(() => prismaOf(app).receipt.findFirstOrThrow({ where: { voidedAt: null } }));
      await expect(db(() => prismaOf(app).receipt.update({ where: { id: r.id }, data: { voidedAt: new Date() } }))).rejects.toThrow();
    });
  });

  describe('scope', () => {
    it('a member limited to another branch sees none of this branch’s money', async () => {
      const b2 = (await api(app).post('/branches').set(as(A.owner)).send({ name: 'فرع المعادي' }).expect(201)).body.id;
      const desk = await addMember(app, A, ['STAFF'], { allBranches: false, branchIds: [b2] });
      await api(app).get(`/finance/students/${s1}/dues`).set(as(desk)).expect(404);
      const anyReceipt = await db(() => prismaOf(app).receipt.findFirstOrThrow());
      await api(app).get(`/finance/receipts/${anyReceipt.id}`).set(as(desk)).expect(404);
      await api(app).post(`/finance/receipts/${anyReceipt.id}/void`).set(as(desk)).send({ reason: 'محاولة' }).expect(404);
      expect((await api(app).get('/finance/receipts').set(as(desk)).expect(200)).body.items).toEqual([]);
      expect((await api(app).get('/finance/overdue').set(as(desk)).expect(200)).body.items).toEqual([]);
      await api(app).get(`/finance/receipts?branchId=${A.branchId}`).set(as(desk)).expect(404);
      expect((await api(app).get('/finance/payers?q=01033330001').set(as(desk)).expect(200)).body).toEqual([]);
      expect((await api(app).post('/finance/receipts/export').set(as(desk)).send({}).expect(200)).body.items).toEqual([]);
    });

    it('center B can never reach center A money, even with A ids', async () => {
      const r = await db(() => prismaOf(app).receipt.findFirstOrThrow());
      const c = await db(() => prismaOf(app).charge.findFirstOrThrow({ where: { cancelledAt: null } }));
      await api(app).get(`/finance/receipts/${r.id}`).set(as(B.owner, B)).expect(404);
      await api(app).post(`/finance/receipts/${r.id}/void`).set(as(B.owner, B)).send({ reason: 'محاولة' }).expect(404);
      await api(app).patch(`/finance/charges/${c.id}/discount`).set(as(B.owner, B)).send({ discount: 1, reason: 'محاولة' }).expect(404);
      await api(app).get(`/finance/students/${s1}/dues`).set(as(B.owner, B)).expect(404);
      await api(app).post(`/finance/students/${s2}/remind`).set(as(B.owner, B)).expect(404);
      await api(app).post('/finance/receipts').set(as(B.owner, B)).send({ studentId: s1, method: 'CASH', lines: [{ chargeId: c.id, amount: 1 }] }).expect(404);
      expect((await api(app).get('/finance/receipts').set(as(B.owner, B)).expect(200)).body.items).toEqual([]);
      expect((await api(app).get('/finance/overdue').set(as(B.owner, B)).expect(200)).body.items).toEqual([]);
      expect((await api(app).get('/finance/payers?q=01033330001').set(as(B.owner, B)).expect(200)).body).toEqual([]);
      expect((await api(app).post('/finance/receipts/export').set(as(B.owner, B)).send({}).expect(200)).body.items).toEqual([]);
      expect(await db(() => prismaOf(app).receipt.findFirst({ where: { voidedAt: { not: null }, voidReason: 'محاولة' } }))).toBeNull();
    });
  });
});
