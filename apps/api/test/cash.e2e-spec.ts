import { INestApplication } from '@nestjs/common';
import { addDays, dayIn } from '@devora/shared';
import { Actor, CenterFixture, addMember, api, createApp, createCenter, createPlatformAdmin, inCenter, prismaOf, resetDb } from './helpers';
import { withTenant } from '../src/common/tenancy/tenant-context';

type Member = Actor & { membershipId: string };
type Drawer = {
  since: string | null; opening: number; cashIn: number; cashOut: number; reversals: number; expected: number; digitalIn: number;
  receipts: { id: string; method: string }[]; expenses: { id: string }[]; reversalItems: { kind: string; amount: number }[];
  lastClose: { id: string; carried: number } | null;
};
const ALL_WEEK = [0, 1, 2, 3, 4, 5, 6];
const EGP = (n: number) => n * 100;

describe('cash drawer & expenses', () => {
  let app: INestApplication;
  let A: CenterFixture;
  let B: CenterFixture;
  let desk: Member;
  let desk2: Member;
  let accountant: Member;
  let teacher: Member;
  let s1: string;
  let s2: string;
  let s3: string;
  let branch: string;
  let firstClose: string;

  const today = () => dayIn(new Date(), 'Africa/Cairo');
  const as = (actor: Actor, center = A) => inCenter(actor, center.centerId);
  const db = <T>(fn: () => Promise<T>) => withTenant(A.centerId, fn);
  const drawer = async (actor: Actor = desk): Promise<Drawer> => (await api(app).get(`/finance/drawer?branchId=${branch}`).set(as(actor)).expect(200)).body;
  const pay = async (actor: Actor, studentId: string, amount: number, method = 'CASH') => {
    const dues = (await api(app).get(`/finance/students/${studentId}/dues`).set(as(actor)).expect(200)).body;
    return (await api(app).post('/finance/receipts').set(as(actor)).send({
      studentId, method, reference: method === 'CASH' ? undefined : 'REF-12345', lines: [{ chargeId: dues.charges[0].id, amount }],
    }).expect(201)).body as { id: string };
  };
  const spend = (actor: Actor, body: Record<string, unknown>) =>
    api(app).post('/finance/expenses').set(as(actor)).send({ branchId: branch, category: 'SUPPLIES', method: 'CASH', description: 'أقلام سبورة', fromDrawer: true, ...body });
  const close = (actor: Actor, body: Record<string, unknown>) => api(app).post('/finance/drawer/close').set(as(actor)).send({ branchId: branch, ...body });

  beforeAll(async () => {
    app = await createApp();
    await resetDb(app);
    const admin = await createPlatformAdmin(app);
    A = await createCenter(app, admin, 'a');
    B = await createCenter(app, admin, 'b');
    branch = A.branchId;
    await prismaOf(app).center.update({ where: { id: A.centerId }, data: { plan: 'center' } });
    desk = await addMember(app, A, ['STAFF']);
    accountant = await addMember(app, A, ['ACCOUNTANT']);
    teacher = await addMember(app, A, ['TEACHER']);
    const b2 = (await api(app).post('/branches').set(as(A.owner)).send({ name: 'فرع تاني' }).expect(201)).body.id;
    desk2 = await addMember(app, A, ['STAFF'], { allBranches: false, branchIds: [b2] });
    const room = (await api(app).post('/rooms').set(as(A.owner)).send({ branchId: branch, name: 'قاعة 1', capacity: 40 }).expect(201)).body.id;
    const group = (await api(app).post('/groups').set(as(desk)).send({
      name: 'شهري', subject: 'رياضيات', grade: 'SECONDARY_3', branchId: branch, teacherId: teacher.membershipId, capacity: 30,
      slots: ALL_WEEK.map((weekday) => ({ weekday, startMin: 600, endMin: 660, roomId: room })), feeType: 'MONTHLY', feeAmount: EGP(1000),
    }).expect(201)).body.id;
    const student = async (name: string, phone: string) => {
      const id = (await api(app).post('/students').set(as(desk)).send({ name, grade: 'SECONDARY_3', branchId: branch, consent: true,
        guardians: [{ name: `ولي أمر ${name}`, phone, relation: 'MOTHER' }] }).expect(201)).body.id as string;
      await api(app).post(`/groups/${group}/students`).set(as(desk)).send({ studentId: id }).expect(201);
      return id;
    };
    s1 = await student('يوسف محمود', '01044440001');
    s2 = await student('سلمى أحمد', '01044440002');
    s3 = await student('مريم علي', '01044440003');
  });
  afterAll(() => app.close());

  it('an empty drawer: nothing in, no close yet; teachers see no money', async () => {
    expect(await drawer()).toMatchObject({ since: null, opening: 0, cashIn: 0, cashOut: 0, reversals: 0, expected: 0, receipts: [], expenses: [], lastClose: null });
    await api(app).get(`/finance/drawer?branchId=${branch}`).set(as(teacher)).expect(403);
    await api(app).get('/finance/expenses').set(as(teacher)).expect(403);
  });

  describe('expenses', () => {
    it('cash in, digital apart; a drawer expense comes out of the drawer, never more than is in it', async () => {
      await pay(desk, s1, EGP(300));
      await pay(desk, s2, EGP(100), 'WALLET');
      const big = await spend(desk, { amount: EGP(301) }).expect(422);
      expect(big.body).toMatchObject({ code: 'DRAWER_INSUFFICIENT', details: { available: EGP(300) } });
      const e = (await spend(desk, { amount: EGP(50) }).expect(201)).body;
      expect(e).toMatchObject({ amount: EGP(50), fromDrawer: true, spentOn: today(), closed: false, voided: false, createdBy: expect.any(String) });
      expect(await drawer()).toMatchObject({ cashIn: EGP(300), digitalIn: EGP(100), cashOut: EGP(50), expected: EGP(250) });
      const log = await db(() => prismaOf(app).auditLog.findFirstOrThrow({ where: { action: 'expense.create', entityId: e.id } }));
      expect(log.actorUserId).toBe(desk.userId);
    });

    it('the desk: cash from today’s drawer only; the owner and the accountant: any method, back-dated, not from the drawer', async () => {
      expect((await spend(desk, { amount: EGP(10), fromDrawer: false }).expect(403)).body.code).toBe('EXPENSE_NOT_ALLOWED');
      expect((await spend(desk, { amount: EGP(10), spentOn: addDays(today(), -1) }).expect(403)).body.code).toBe('EXPENSE_NOT_ALLOWED');
      expect((await spend(A.owner, { amount: EGP(10), method: 'WALLET', reference: 'VF-1' + '0000' }).expect(400)).body.details.fields).toHaveProperty('method');
      expect((await spend(A.owner, { amount: EGP(10), fromDrawer: false, method: 'INSTAPAY' }).expect(400)).body.details.fields).toHaveProperty('reference');
      expect((await spend(A.owner, { amount: EGP(10), fromDrawer: false, spentOn: addDays(today(), 1) }).expect(400)).body.details.fields).toHaveProperty('spentOn');
      expect((await spend(A.owner, { amount: EGP(10), fromDrawer: false, spentOn: addDays(today(), -200) }).expect(400)).body.details.fields).toHaveProperty('spentOn');
      expect((await spend(A.owner, { amount: EGP(10), spentOn: addDays(today(), -1) }).expect(400)).body.details.fields).toHaveProperty('spentOn');
      const rent = (await spend(accountant, { amount: EGP(5000), category: 'RENT', description: 'إيجار ديسمبر', fromDrawer: false, method: 'INSTAPAY', reference: 'IP-99881', spentOn: addDays(today(), -10) }).expect(201)).body;
      expect(rent).toMatchObject({ category: 'RENT', fromDrawer: false, spentOn: addDays(today(), -10), reference: 'IP-99881' });
      expect((await drawer()).expected).toBe(EGP(250)); // not from the drawer: untouched
      await spend(A.owner, { amount: EGP(1), description: 'x' }).expect(400);
      await spend(A.owner, { amount: 0 }).expect(400);
    });

    it('the desk voids its own drawer expense before the close; not someone else’s; never twice', async () => {
      const e = (await spend(desk, { amount: EGP(20), description: 'شاي' }).expect(201)).body;
      const other = await addMember(app, A, ['STAFF']);
      expect((await api(app).post(`/finance/expenses/${e.id}/void`).set(as(other)).send({ reason: 'غلط' }).expect(403)).body.code).toBe('EXPENSE_NOT_ALLOWED');
      await api(app).post(`/finance/expenses/${e.id}/void`).set(as(desk)).send({ reason: 'غ' }).expect(400);
      const v = (await api(app).post(`/finance/expenses/${e.id}/void`).set(as(desk)).send({ reason: 'اتسجّل بالغلط' }).expect(200)).body;
      expect(v).toMatchObject({ voided: true, voidReason: 'اتسجّل بالغلط', voidedBy: expect.any(String) });
      expect((await api(app).post(`/finance/expenses/${e.id}/void`).set(as(A.owner)).send({ reason: 'تاني' }).expect(409)).body.code).toBe('EXPENSE_ALREADY_VOIDED');
      expect((await drawer()).expected).toBe(EGP(250));
    });

    it('lists a period with totals by category; void ones are shown but not counted', async () => {
      const list = (await api(app).get(`/finance/expenses?from=${addDays(today(), -30)}&to=${today()}`).set(as(accountant)).expect(200)).body;
      expect(list.totals).toMatchObject({ count: 2, amount: EGP(5050), fromDrawer: EGP(50), voided: 1, byCategory: { RENT: EGP(5000), SUPPLIES: EGP(50) } });
      expect(list.items).toHaveLength(3);
      const rentOnly = (await api(app).get(`/finance/expenses?from=${addDays(today(), -30)}&category=RENT`).set(as(accountant)).expect(200)).body;
      expect(rentOnly.items).toHaveLength(1);
      const voids = (await api(app).get(`/finance/expenses?from=${addDays(today(), -30)}&status=void`).set(as(accountant)).expect(200)).body;
      expect(voids.items.every((e: { voided: boolean }) => e.voided)).toBe(true);
      await api(app).get(`/finance/expenses?from=${today()}&to=${addDays(today(), -1)}`).set(as(accountant)).expect(400);
      await api(app).get(`/finance/expenses?from=${addDays(today(), -100)}&to=${today()}`).set(as(accountant)).expect(400);
    });
  });

  describe('closing', () => {
    it('refuses a stale screen, a difference without a reason, handing over more than counted', async () => {
      const d = await drawer();
      expect(d.expected).toBe(EGP(250));
      const stale = await close(desk, { lastCloseId: null, expected: EGP(999), counted: EGP(250), handedOver: 0 }).expect(409);
      expect(stale.body).toMatchObject({ code: 'DRAWER_CHANGED', details: { expected: EGP(250), lastCloseId: null } });
      expect((await close(desk, { lastCloseId: null, expected: EGP(250), counted: EGP(240), handedOver: 0 }).expect(400)).body.details.fields).toHaveProperty('differenceReason');
      expect((await close(desk, { lastCloseId: null, expected: EGP(250), counted: EGP(250), handedOver: EGP(251) }).expect(400)).body.details.fields).toHaveProperty('handedOver');
      await close(desk, { lastCloseId: null, expected: EGP(250), counted: -1, handedOver: 0 }).expect(400);
      expect(await db(() => prismaOf(app).drawerClose.count())).toBe(0);
    });

    it('closes with a shortage and its reason; final, the change carries over, and a second click is refused', async () => {
      const c = (await close(desk, { lastCloseId: null, expected: EGP(250), counted: EGP(240), handedOver: EGP(200), differenceReason: 'نقص في الفكة' }).expect(201)).body;
      firstClose = c.id;
      expect(c).toMatchObject({
        number: 1, openedAt: null, opening: 0, cashIn: EGP(300), cashOut: EGP(50), reversals: 0, expected: EGP(250), counted: EGP(240),
        difference: -EGP(10), differenceReason: 'نقص في الفكة', handedOver: EGP(200), carried: EGP(40), digitalIn: EGP(100),
        receiptCount: 2, expenseCount: 2, closedBy: expect.any(String),
      });
      expect(c.receipts).toHaveLength(2);
      expect(c.expenses).toHaveLength(2); // the voided one is listed too, counted as nothing
      const again = await close(desk, { lastCloseId: null, expected: EGP(250), counted: EGP(240), handedOver: EGP(200), differenceReason: 'نقص في الفكة' }).expect(409);
      expect(again.body.code).toBe('DRAWER_CHANGED');
      const d = await drawer();
      expect(d).toMatchObject({ opening: EGP(40), cashIn: 0, cashOut: 0, expected: EGP(40), receipts: [], expenses: [], lastClose: { id: firstClose, carried: EGP(40) } });
      expect(d.since).toEqual(c.closedAt);
      const log = await db(() => prismaOf(app).auditLog.findFirstOrThrow({ where: { action: 'drawer.close', entityId: firstClose } }));
      expect(log.actorUserId).toBe(desk.userId);
    });

    it('after the close the desk can’t void what it took in; the owner can, as a reversing entry in the next close', async () => {
      const closedReceipt = await db(() => prismaOf(app).receipt.findFirstOrThrow({ where: { drawerCloseId: firstClose, method: 'CASH' } }));
      const closedExpense = await db(() => prismaOf(app).expense.findFirstOrThrow({ where: { drawerCloseId: firstClose, voidedAt: null } }));
      expect((await api(app).get(`/finance/receipts/${closedReceipt.id}`).set(as(desk)).expect(200)).body.closed).toBe(true);
      expect((await api(app).post(`/finance/receipts/${closedReceipt.id}/void`).set(as(desk)).send({ reason: 'غلط' }).expect(403)).body.code).toBe('VOID_NOT_ALLOWED');
      expect((await api(app).post(`/finance/expenses/${closedExpense.id}/void`).set(as(desk)).send({ reason: 'غلط' }).expect(403)).body.code).toBe('EXPENSE_NOT_ALLOWED');

      await pay(desk, s3, EGP(500));
      await api(app).post(`/finance/receipts/${closedReceipt.id}/void`).set(as(A.owner)).send({ reason: 'اتدفع مرتين' }).expect(200);
      await api(app).post(`/finance/expenses/${closedExpense.id}/void`).set(as(accountant)).send({ reason: 'اترجعت للمحل' }).expect(200);
      const d = await drawer();
      expect(d).toMatchObject({ opening: EGP(40), cashIn: EGP(500), cashOut: 0, reversals: -EGP(300) + EGP(50), expected: EGP(290) });
      expect(d.reversalItems.map((r) => [r.kind, r.amount]).sort()).toEqual([['EXPENSE', EGP(50)], ['RECEIPT', -EGP(300)]]);

      const c = (await close(accountant, { lastCloseId: firstClose, expected: EGP(290), counted: EGP(290), handedOver: EGP(290) }).expect(201)).body;
      expect(c).toMatchObject({ number: 2, opening: EGP(40), cashIn: EGP(500), reversals: -EGP(250), difference: 0, differenceReason: null, carried: 0, receiptCount: 1 });
      expect(c.reversalItems).toHaveLength(2);
      expect((await drawer()).reversalItems).toEqual([]);
      // The first close is unchanged: final.
      const first = (await api(app).get(`/finance/drawer/closes/${firstClose}`).set(as(A.owner)).expect(200)).body;
      expect(first).toMatchObject({ cashIn: EGP(300), cashOut: EGP(50), expected: EGP(250), carried: EGP(40) });
    });

    it('history: closes of a period with handed-over and difference totals', async () => {
      const list = (await api(app).get('/finance/drawer/closes').set(as(accountant)).expect(200)).body;
      expect(list.items.map((c: { number: number }) => c.number)).toEqual([2, 1]);
      expect(list.totals).toMatchObject({ count: 2, handedOver: EGP(490), shortage: -EGP(10), excess: 0 });
      expect(list.items[0]).toMatchObject({ branchName: expect.any(String), closedBy: expect.any(String) });
      await api(app).get(`/finance/drawer/closes?from=${today()}&to=${addDays(today(), -1)}`).set(as(accountant)).expect(400);
    });
  });

  describe('money invariants', () => {
    it('each close opens with the previous change; closes add up to the receipts and expenses that stayed', async () => {
      const closes = await db(() => prismaOf(app).drawerClose.findMany({ where: { branchId: branch }, orderBy: { number: 'asc' } }));
      for (let i = 1; i < closes.length; i++) expect(closes[i]!.opening).toBe(closes[i - 1]!.carried);
      const receipts = await db(() => prismaOf(app).receipt.findMany({ where: { branchId: branch, method: 'CASH' } }));
      const expenses = await db(() => prismaOf(app).expense.findMany({ where: { branchId: branch, fromDrawer: true } }));
      expect(receipts.every((r) => r.drawerCloseId)).toBe(true);
      const sum = (xs: { amount: number }[]) => xs.reduce((a, x) => a + x.amount, 0);
      const reversedReceipts = sum(receipts.filter((r) => r.voidCloseId && r.voidCloseId !== r.drawerCloseId));
      const reversedExpenses = sum(expenses.filter((e) => e.voidCloseId && e.voidCloseId !== e.drawerCloseId));
      const total = (k: 'cashIn' | 'cashOut' | 'reversals') => closes.reduce((a, c) => a + c[k], 0);
      expect(total('cashIn') - reversedReceipts).toBe(sum(receipts.filter((r) => !r.voidedAt)));
      expect(total('cashOut') - reversedExpenses).toBe(sum(expenses.filter((e) => !e.voidedAt)));
      expect(total('reversals')).toBe(reversedExpenses - reversedReceipts);
    });

    it('a close is final (append-only) and an expense is never deleted; the database refuses inconsistent math', async () => {
      const c = await db(() => prismaOf(app).drawerClose.findFirstOrThrow());
      await expect(db(() => prismaOf(app).drawerClose.update({ where: { id: c.id }, data: { counted: 0 } }))).rejects.toThrow();
      await expect(db(() => prismaOf(app).drawerClose.delete({ where: { id: c.id } }))).rejects.toThrow();
      const e = await db(() => prismaOf(app).expense.findFirstOrThrow());
      await expect(db(() => prismaOf(app).expense.delete({ where: { id: e.id } }))).rejects.toThrow();
      await expect(db(() => prismaOf(app).drawerClose.create({ data: {
        centerId: A.centerId, branchId: branch, number: 99, closedById: desk.userId, opening: 0, cashIn: 100, cashOut: 0, reversals: 0, expected: 50,
        counted: 50, difference: 0, handedOver: 0, carried: 50, digitalIn: 0, receiptCount: 0, expenseCount: 0,
      } }))).rejects.toThrow();
      await expect(db(() => prismaOf(app).expense.create({ data: {
        centerId: A.centerId, branchId: branch, category: 'OTHER', amount: 100, method: 'WALLET', description: 'x', spentOn: new Date(), fromDrawer: true, createdById: desk.userId,
      } }))).rejects.toThrow();
    });
  });

  describe('scope', () => {
    it('a desk limited to another branch sees none of this branch’s drawer or expenses', async () => {
      await api(app).get(`/finance/drawer?branchId=${branch}`).set(as(desk2)).expect(404);
      await close(desk2, { lastCloseId: null, expected: 0, counted: 0, handedOver: 0 }).expect(404);
      await spend(desk2, { amount: EGP(1) }).expect(404);
      await api(app).get(`/finance/drawer/closes/${firstClose}`).set(as(desk2)).expect(404);
      expect((await api(app).get('/finance/drawer/closes').set(as(desk2)).expect(200)).body.items).toEqual([]);
      expect((await api(app).get(`/finance/expenses?from=${addDays(today(), -30)}`).set(as(desk2)).expect(200)).body.items).toEqual([]);
      const e = await db(() => prismaOf(app).expense.findFirstOrThrow({ where: { voidedAt: null } }));
      await api(app).get(`/finance/expenses/${e.id}`).set(as(desk2)).expect(404);
      await api(app).post(`/finance/expenses/${e.id}/void`).set(as(desk2)).send({ reason: 'محاولة' }).expect(404);
    });

    it('center B can never reach center A’s drawer or expenses, even with A ids', async () => {
      const e = await db(() => prismaOf(app).expense.findFirstOrThrow({ where: { voidedAt: null } }));
      await api(app).get(`/finance/drawer?branchId=${branch}`).set(as(B.owner, B)).expect(404);
      await api(app).post('/finance/drawer/close').set(as(B.owner, B)).send({ branchId: branch, lastCloseId: null, expected: 0, counted: 0, handedOver: 0 }).expect(404);
      await api(app).get(`/finance/drawer/closes/${firstClose}`).set(as(B.owner, B)).expect(404);
      await api(app).get(`/finance/expenses/${e.id}`).set(as(B.owner, B)).expect(404);
      await api(app).post(`/finance/expenses/${e.id}/void`).set(as(B.owner, B)).send({ reason: 'محاولة' }).expect(404);
      await api(app).post('/finance/expenses').set(as(B.owner, B)).send({ branchId: branch, category: 'OTHER', amount: 1, method: 'CASH', description: 'محاولة', fromDrawer: false }).expect(404);
      expect((await api(app).get('/finance/drawer/closes').set(as(B.owner, B)).expect(200)).body.items).toEqual([]);
      expect((await api(app).get(`/finance/expenses?from=${addDays(today(), -30)}`).set(as(B.owner, B)).expect(200)).body.items).toEqual([]);
      expect(await db(() => prismaOf(app).expense.findFirst({ where: { voidReason: 'محاولة' } }))).toBeNull();
    });
  });
});
