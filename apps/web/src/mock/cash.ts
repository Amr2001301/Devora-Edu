/**
 * In-memory cash drawer + expenses for the W9 / expenses wireframes (slice 7b API rules): one drawer per
 * branch, a close takes in everything since the previous one, is final and carries the change over; a
 * void after a close is a reversing entry in the open drawer. Built on the finance mock's receipts, same
 * frozen clock (Monday 21 Dec 2026, 17:40 Cairo). The drawer started on 1 Dec (older receipts are outside it).
 */
import { EXPENSE_BACKDATE_DAYS, addDays, type ErrorCode, type ExpenseCategory, type PaymentMethod } from '@devora/shared';
import type {
  CashViewer, CloseInput, ClosesList, ClosesQuery, DrawerCloseDetail, DrawerCloseSummary, DrawerReceipt, Expense, ExpenseInput,
  ExpensesList, ExpensesQuery, OpenDrawer, ReversalItem, Result,
} from '@/components/cash/types';
import type { ReceiptSummary } from '@/components/finance/types';
import { TEAM } from './data';
import { MOCK_TODAY } from './attendance';
import { GROUP_BRANCHES } from './groups';
import { financeStore, type FinanceRole } from './finance';

const NOW = Date.parse('2026-12-21T15:40:00.000Z');
const STARTED = '2026-12-01';
const MAX_RANGE_DAYS = 93;
/** Center time (Cairo, UTC+2 in December) → ISO. */
const at = (day: string, minute: number) => new Date(Date.parse(`${day}T00:00:00.000Z`) - 2 * 3600_000 + minute * 60_000).toISOString();
const dayOf = (iso: string) => new Date(Date.parse(iso) + 2 * 3600_000).toISOString().slice(0, 10);

interface ExpenseRec {
  id: string; branchId: string; category: ExpenseCategory; amount: number; method: PaymentMethod; reference: string | null; description: string;
  spentOn: string; fromDrawer: boolean; createdAt: string; createdById: string; voidedAt: string | null; voidedById: string | null; voidReason: string | null;
}
type CloseRec = Omit<DrawerCloseSummary, 'branchName' | 'closedBy'>;

const VIEWERS: Record<FinanceRole, CashViewer & { branchIds: string[] | null }> = {
  owner: { userId: 'u1', privileged: true, branchIds: null },
  staff: { userId: 'u5', privileged: false, branchIds: ['b1'] },
  accountant: { userId: 'u7', privileged: true, branchIds: null },
};

/** [day, branch, category, pounds, method, fromDrawer, by, minute, description, void?] */
const SEED: [string, string, ExpenseCategory, number, PaymentMethod, boolean, string, number, string, [string, string, string]?][] = [
  ['2026-12-01', 'b1', 'RENT', 12000, 'INSTAPAY', false, 'u1', 11 * 60, 'إيجار ديسمبر — فرع مدينة نصر'],
  ['2026-12-01', 'b2', 'RENT', 8500, 'INSTAPAY', false, 'u1', 11 * 60 + 5, 'إيجار ديسمبر — فرع المعادي'],
  ['2026-12-03', 'b1', 'SUPPLIES', 180, 'CASH', true, 'u5', 20 * 60, 'أقلام سبورة وورق تصوير'],
  ['2026-12-05', 'b1', 'UTILITIES', 640, 'CASH', false, 'u7', 13 * 60, 'فاتورة الكهربا — نوفمبر'],
  ['2026-12-08', 'b2', 'MAINTENANCE', 250, 'CASH', true, 'u6', 19 * 60, 'تصليح باب قاعة 2'],
  ['2026-12-10', 'b1', 'MARKETING', 1500, 'WALLET', false, 'u1', 12 * 60, 'إعلانات فيسبوك — الترم التاني'],
  ['2026-12-11', 'b1', 'SUPPLIES', 90, 'CASH', true, 'u5', 17 * 60, 'مية وأكواب'],
  ['2026-12-15', 'b2', 'SUPPLIES', 120, 'CASH', true, 'u6', 16 * 60, 'حبر طابعة'],
  ['2026-12-15', 'b1', 'MAINTENANCE', 200, 'CASH', true, 'u5', 20 * 60, 'صيانة تكييف قاعة 1', ['2026-12-21T10:00:00.000Z', 'u7', 'اتدفعت من حساب المالك، مش من الخزنة']],
  ['2026-12-19', 'b1', 'SALARIES', 4000, 'INSTAPAY', false, 'u7', 14 * 60, 'مرتب عامل النظافة — ديسمبر'],
  ['2026-12-15', 'b2', 'OTHER', 50, 'CASH', true, 'u6', 18 * 60, 'مواصلات مشوار البنك', ['2026-12-15T16:10:00.000Z', 'u6', 'اتسجّل مرتين بالغلط']],
  ['2026-12-21', 'b1', 'SUPPLIES', 60, 'CASH', true, 'u5', 16 * 60 + 5, 'شاي وقهوة للمدرسين'],
  ['2026-12-21', 'b1', 'UTILITIES', 450, 'INSTAPAY', false, 'u1', 12 * 60 + 30, 'باقة النت — ديسمبر'],
];
/** Counted ≠ expected on two evenings: [branch, day, piasters, reason]. */
const DIFFS: [string, string, number, string][] = [
  ['b1', '2026-12-09', -1500, 'فكة ناقصة، اتراجعت مع الإيصالات ومش لاقيين الفرق'],
  ['b2', '2026-12-15', 2000, 'ولي أمر ساب الباقي وقال يتحسب الشهر الجاي'],
];
/** The desk keeps about 1,000 EGP of change in the drawer and hands over the rest. */
const CARRY = 100_000;

export function createCashStore(role: FinanceRole = 'owner') {
  const fin = financeStore(role);
  const viewer = VIEWERS[role];
  const inScope = (branchId: string) => !viewer.branchIds || viewer.branchIds.includes(branchId);
  const nameOf = (id: string | null) => (id ? TEAM.find((m) => m.userId === id)?.name ?? null : null);
  const branchName = (id: string) => GROUP_BRANCHES.find((b) => b.id === id)?.name ?? '—';
  const receipts = () => fin.cashReceipts();
  const expenses: ExpenseRec[] = [];
  const closes: CloseRec[] = [];
  const rClose = new Map<string, string>();
  const rVoidClose = new Map<string, string>();
  const eClose = new Map<string, string>();
  const eVoidClose = new Map<string, string>();
  let seq = 0;
  fin.setClosedOver((id) => rClose.has(id));

  // Older receipts are outside the drawer (it started on 1 Dec).
  for (const r of receipts()) if (dayOf(r.createdAt) < STARTED) rClose.set(r.id, 'before');
  for (const [day, branchId, category, pounds, method, fromDrawer, by, minute, description, v] of SEED) {
    expenses.push({
      id: `e-${++seq}`, branchId, category, amount: pounds * 100, method, fromDrawer, description, spentOn: day, createdAt: at(day, minute), createdById: by,
      reference: method === 'CASH' ? null : `${method === 'WALLET' ? 'VF' : 'IP'}${String(31_000_000 + seq * 7919).padStart(9, '0')}`,
      voidedAt: v?.[0] ?? null, voidedById: v?.[1] ?? null, voidReason: v?.[2] ?? null,
    });
  }

  const lastOf = (branchId: string) => closes.filter((c) => c.branchId === branchId).sort((a, b) => b.number - a.number)[0] ?? null;
  const voidedBy = (iso: string | null, t: number) => !!iso && Date.parse(iso) <= t;

  /** What is in the drawer at time `t` (now by default): everything not yet taken in by a close. */
  function open(branchId: string, t = Infinity) {
    const last = lastOf(branchId);
    const rs = receipts().filter((r) => r.branchId === branchId && Date.parse(r.createdAt) <= t);
    const es = expenses.filter((e) => e.branchId === branchId && e.fromDrawer && Date.parse(e.createdAt) <= t);
    const inR = rs.filter((r) => !rClose.has(r.id));
    const inE = es.filter((e) => !eClose.has(e.id));
    const vR = rs.filter((r) => rClose.has(r.id) && rClose.get(r.id) !== 'before' && voidedBy(r.voidedAt, t) && !rVoidClose.has(r.id) && r.method === 'CASH');
    const vE = es.filter((e) => eClose.has(e.id) && voidedBy(e.voidedAt, t) && !eVoidClose.has(e.id));
    const live = (x: { voidedAt: string | null }) => !voidedBy(x.voidedAt, t);
    const opening = last?.carried ?? 0;
    const cashIn = inR.filter((r) => live(r) && r.method === 'CASH').reduce((a, r) => a + r.amount, 0);
    const digitalIn = inR.filter((r) => live(r) && r.method !== 'CASH').reduce((a, r) => a + r.amount, 0);
    const cashOut = inE.filter(live).reduce((a, e) => a + e.amount, 0);
    const reversals = vE.reduce((a, e) => a + e.amount, 0) - vR.reduce((a, r) => a + r.amount, 0);
    return { last, opening, cashIn, digitalIn, cashOut, reversals, expected: opening + cashIn - cashOut + reversals, inR, inE, vR, vE, live };
  }

  function doClose(branchId: string, closedAt: string, by: string, counted: number, handedOver: number, reason: string | null, note: string | null, t = Infinity) {
    const d = open(branchId, t);
    const c: CloseRec = {
      id: `dc-${branchId}-${(d.last?.number ?? 0) + 1}`, branchId, number: (d.last?.number ?? 0) + 1, openedAt: d.last?.closedAt ?? null, closedAt, closedById: by,
      opening: d.opening, cashIn: d.cashIn, cashOut: d.cashOut, reversals: d.reversals, expected: d.expected, counted, difference: counted - d.expected,
      differenceReason: counted !== d.expected ? reason : null, handedOver, carried: counted - handedOver, digitalIn: d.digitalIn,
      receiptCount: d.inR.length, expenseCount: d.inE.length, note,
    };
    closes.push(c);
    for (const r of d.inR) { rClose.set(r.id, c.id); if (!d.live(r)) rVoidClose.set(r.id, c.id); }
    for (const e of d.inE) { eClose.set(e.id, c.id); if (!d.live(e)) eVoidClose.set(e.id, c.id); }
    for (const r of d.vR) rVoidClose.set(r.id, c.id);
    for (const e of d.vE) eVoidClose.set(e.id, c.id);
    return c;
  }

  // ── Seed: every evening the branch had money moving, closed at 21:30 by its desk ──
  for (const b of GROUP_BRANCHES) {
    for (let day = STARTED; day < MOCK_TODAY; day = addDays(day, 1)) {
      const closedAt = at(day, 21 * 60 + 30);
      const t = Date.parse(closedAt);
      const d = open(b.id, t);
      // A desk counts the drawer on evenings cash moved (digital-only days roll into the next close).
      if (!d.inR.some((r) => r.method === 'CASH') && !d.inE.length && !d.vR.length && !d.vE.length) continue;
      const diff = DIFFS.find((x) => x[0] === b.id && x[1] === day);
      const counted = Math.max(0, d.expected + (diff?.[2] ?? 0));
      doClose(b.id, closedAt, b.id === 'b1' ? 'u5' : 'u6', counted, Math.max(0, counted - CARRY), diff?.[3] ?? null, null, t);
    }
  }

  // ── Presenters (API shapes) ────────────────────────────────
  const drawerReceipt = (r: ReceiptSummary): DrawerReceipt => ({
    id: r.id, code: r.code, student: r.student, amount: r.amount, method: r.method, createdAt: r.createdAt, createdBy: r.createdBy, voided: r.voided, voidReason: r.voidReason,
  });
  const expense = (e: ExpenseRec): Expense => ({
    id: e.id, branchId: e.branchId, branchName: branchName(e.branchId), category: e.category, amount: e.amount, method: e.method, reference: e.reference,
    description: e.description, spentOn: e.spentOn, fromDrawer: e.fromDrawer, closed: eClose.has(e.id), createdAt: e.createdAt, createdById: e.createdById,
    createdBy: nameOf(e.createdById), voided: !!e.voidedAt, voidedAt: e.voidedAt, voidedBy: nameOf(e.voidedById), voidReason: e.voidReason,
  });
  const summary = (c: CloseRec): DrawerCloseSummary => ({ ...c, branchName: branchName(c.branchId), closedBy: nameOf(c.closedById) });
  const reversalOf = (rs: ReceiptSummary[], es: ExpenseRec[]): ReversalItem[] => [
    ...rs.map((r) => ({ kind: 'RECEIPT' as const, id: r.id, label: r.code, amount: -r.amount, reason: r.voidReason })),
    ...es.map((e) => ({ kind: 'EXPENSE' as const, id: e.id, label: e.description, amount: e.amount, reason: e.voidReason })),
  ];
  function drawer(branchId: string): OpenDrawer | null {
    if (!inScope(branchId) || !GROUP_BRANCHES.some((b) => b.id === branchId)) return null;
    const d = open(branchId);
    return {
      branch: { id: branchId, name: branchName(branchId) }, since: d.last?.closedAt ?? null,
      opening: d.opening, cashIn: d.cashIn, cashOut: d.cashOut, reversals: d.reversals, expected: d.expected, digitalIn: d.digitalIn,
      receipts: d.inR.map(drawerReceipt), expenses: d.inE.map(expense), reversalItems: reversalOf(d.vR, d.vE), lastClose: d.last ? summary(d.last) : null,
    };
  }
  function detail(id: string): DrawerCloseDetail | null {
    const c = closes.find((x) => x.id === id);
    if (!c || !inScope(c.branchId)) return null;
    const rs = receipts();
    return {
      ...summary(c),
      receipts: rs.filter((r) => rClose.get(r.id) === id).map(drawerReceipt),
      expenses: expenses.filter((e) => eClose.get(e.id) === id).map(expense),
      reversalItems: reversalOf(rs.filter((r) => rVoidClose.get(r.id) === id && rClose.get(r.id) !== id && r.method === 'CASH'), expenses.filter((e) => eVoidClose.get(e.id) === id && eClose.get(e.id) !== id)),
    };
  }
  function closesList(q: ClosesQuery = {}): Result<ClosesList> {
    const to = q.to ?? MOCK_TODAY;
    const from = q.from ?? addDays(to, -30);
    if (to < from) return { ok: false, code: 'VALIDATION_FAILED', fields: { to: ['range'] } };
    if (addDays(from, MAX_RANGE_DAYS) < to) return { ok: false, code: 'VALIDATION_FAILED', fields: { to: ['tooLong'] } };
    if (q.branchId && !inScope(q.branchId)) return { ok: false, code: 'NOT_FOUND' };
    const rows = closes.filter((c) => inScope(c.branchId) && (!q.branchId || c.branchId === q.branchId) && dayOf(c.closedAt) >= from && dayOf(c.closedAt) <= to)
      .sort((a, b) => b.closedAt.localeCompare(a.closedAt) || b.number - a.number);
    return { ok: true, data: { from, to, items: rows.map(summary), totals: {
      count: rows.length, handedOver: rows.reduce((a, c) => a + c.handedOver, 0),
      shortage: rows.reduce((a, c) => a + Math.min(0, c.difference), 0), excess: rows.reduce((a, c) => a + Math.max(0, c.difference), 0),
    } } };
  }
  function expensesList(q: ExpensesQuery = {}): Result<ExpensesList> {
    const from = q.from ?? `${MOCK_TODAY.slice(0, 7)}-01`;
    const to = q.to ?? MOCK_TODAY;
    if (to < from) return { ok: false, code: 'VALIDATION_FAILED', fields: { to: ['range'] } };
    if (addDays(from, MAX_RANGE_DAYS) < to) return { ok: false, code: 'VALIDATION_FAILED', fields: { to: ['tooLong'] } };
    if (q.branchId && !inScope(q.branchId)) return { ok: false, code: 'NOT_FOUND' };
    const rows = expenses.filter((e) => inScope(e.branchId) && e.spentOn >= from && e.spentOn <= to && (!q.branchId || e.branchId === q.branchId)
      && (!q.category || e.category === q.category) && (q.status === 'valid' ? !e.voidedAt : q.status === 'void' ? !!e.voidedAt : true))
      .sort((a, b) => b.spentOn.localeCompare(a.spentOn) || b.createdAt.localeCompare(a.createdAt));
    const valid = rows.filter((e) => !e.voidedAt);
    const byCategory: Partial<Record<ExpenseCategory, number>> = {};
    for (const e of valid) byCategory[e.category] = (byCategory[e.category] ?? 0) + e.amount;
    return { ok: true, data: { from, to, today: MOCK_TODAY, items: rows.map(expense), truncated: false, totals: {
      count: valid.length, amount: valid.reduce((a, e) => a + e.amount, 0), fromDrawer: valid.filter((e) => e.fromDrawer).reduce((a, e) => a + e.amount, 0), byCategory, voided: rows.length - valid.length,
    } } };
  }

  const later = <T,>(v: T) => new Promise<T>((res) => setTimeout(() => res(v), 200));
  const fail = <T,>(code: ErrorCode, extra: { fields?: Record<string, string[]>; details?: Record<string, unknown> } = {}): Promise<Result<T>> => later({ ok: false, code, ...extra });
  const nowIso = () => new Date(NOW).toISOString();

  return {
    role,
    viewer: { userId: viewer.userId, privileged: viewer.privileged } as CashViewer,
    today: MOCK_TODAY,
    branches: GROUP_BRANCHES.filter((b) => inScope(b.id)),
    peekDrawer: drawer,
    peekClose: detail,
    peekCloses: closesList,
    peekExpenses: expensesList,
    drawer: (branchId: string): Promise<Result<OpenDrawer>> => { const d = drawer(branchId); return d ? later({ ok: true, data: d }) : fail('NOT_FOUND'); },
    closes: (q: ClosesQuery = {}) => later(closesList(q)),
    close(d: CloseInput): Promise<Result<DrawerCloseDetail>> {
      if (!inScope(d.branchId)) return fail('NOT_FOUND');
      const o = open(d.branchId);
      if ((o.last?.id ?? null) !== d.lastCloseId || o.expected !== d.expected) return fail('DRAWER_CHANGED', { details: { expected: o.expected, lastCloseId: o.last?.id ?? null } });
      const reason = d.differenceReason?.trim() || null;
      const fields: Record<string, string[]> = {};
      if (d.counted !== o.expected && (!reason || reason.length < 3)) fields.differenceReason = ['required'];
      if (d.handedOver > d.counted) fields.handedOver = ['exceedsCounted'];
      if (Object.keys(fields).length) return fail('VALIDATION_FAILED', { fields });
      const c = doClose(d.branchId, nowIso(), viewer.userId, d.counted, d.handedOver, reason, d.note?.trim() || null);
      return later({ ok: true, data: detail(c.id)! });
    },
    closeDetail: (id: string): Promise<Result<DrawerCloseDetail>> => { const c = detail(id); return c ? later({ ok: true, data: c }) : fail('NOT_FOUND'); },
    expenses: (q: ExpensesQuery = {}) => later(expensesList(q)),
    /** Same checks as the API, in the same order. */
    addExpense(d: ExpenseInput): Promise<Result<Expense>> {
      const spentOn = d.spentOn ?? MOCK_TODAY;
      if (!viewer.privileged && (!d.fromDrawer || spentOn !== MOCK_TODAY)) return fail('EXPENSE_NOT_ALLOWED');
      const fields: Record<string, string[]> = {};
      if (spentOn > MOCK_TODAY) fields.spentOn = ['future'];
      else if (spentOn < addDays(MOCK_TODAY, -EXPENSE_BACKDATE_DAYS)) fields.spentOn = ['tooOld'];
      if (d.fromDrawer && d.method !== 'CASH') fields.method = ['cashOnly'];
      if (d.fromDrawer && spentOn !== MOCK_TODAY) fields.spentOn = ['drawerToday'];
      if (d.method !== 'CASH' && (d.reference?.trim().length ?? 0) < 3) fields.reference = ['required'];
      if (d.description.trim().length < 2) fields.description = ['minLength'];
      if (Object.keys(fields).length) return fail('VALIDATION_FAILED', { fields });
      if (!inScope(d.branchId)) return fail('NOT_FOUND');
      if (d.fromDrawer) {
        const available = open(d.branchId).expected;
        if (d.amount > available) return fail('DRAWER_INSUFFICIENT', { details: { available: Math.max(0, available) } });
      }
      const e: ExpenseRec = {
        id: `e-${++seq}`, branchId: d.branchId, category: d.category, amount: d.amount, method: d.method, reference: d.method === 'CASH' ? null : d.reference!.trim(),
        description: d.description.trim(), spentOn, fromDrawer: d.fromDrawer, createdAt: nowIso(), createdById: viewer.userId, voidedAt: null, voidedById: null, voidReason: null,
      };
      expenses.push(e);
      return later({ ok: true, data: expense(e) });
    },
    voidExpense(id: string, reason: string): Promise<Result<Expense>> {
      const e = expenses.find((x) => x.id === id);
      if (!e || !inScope(e.branchId)) return fail('NOT_FOUND');
      if (reason.trim().length < 3) return fail('VALIDATION_FAILED', { fields: { reason: ['minLength'] } });
      if (e.voidedAt) return fail('EXPENSE_ALREADY_VOIDED');
      if (!viewer.privileged && (e.createdById !== viewer.userId || dayOf(e.createdAt) !== MOCK_TODAY || eClose.has(e.id))) return fail('EXPENSE_NOT_ALLOWED');
      Object.assign(e, { voidedAt: nowIso(), voidedById: viewer.userId, voidReason: reason.trim() });
      return later({ ok: true, data: expense(e) });
    },
  };
}

export type CashStore = ReturnType<typeof createCashStore>;

const shared = new Map<FinanceRole, CashStore>();
/** One store per role per tab, so close → history → detail keeps what was done. */
export function cashStore(role: FinanceRole = 'owner'): CashStore {
  if (!shared.has(role)) shared.set(role, createCashStore(role));
  return shared.get(role)!;
}
