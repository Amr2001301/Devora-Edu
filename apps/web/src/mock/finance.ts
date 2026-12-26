/**
 * In-memory money store for the W6/W7/W8 wireframes and the dues card in the student profile.
 * Follows the slice 7a API rules (charges from group prices, receipts numbered per branch, explicit
 * allocations with no overpaying, voids: owner/accountant any time, the desk its own the same day,
 * discounts for owner/accountant, one fee reminder per 20 hours) on top of the groups, students and
 * attendance mocks. Same frozen clock as attendance: Monday 21 Dec 2026, 17:40 Cairo.
 */
import {
  REMINDER_GAP_HOURS, addDays, addMonths, foldArabic, remainingOf,
  type ChargeKind, type ErrorCode, type PaymentMethod,
} from '@devora/shared';
import type {
  CollectInput, DueCharge, FinanceStudent, FinanceViewer, OverdueList, OverdueRow, PayerPick, ReceiptDetail, ReceiptList,
  ReceiptQuery, ReceiptSummary, Result, StudentDues,
} from '@/components/finance/types';
import { TEAM } from './data';
import { MOCK_TODAY, attendanceStore } from './attendance';
import { groupStore } from './groups';
import { studentStore } from './students';

export type FinanceRole = 'owner' | 'staff' | 'accountant';

/** 17:40 Cairo on the mock day. */
const NOW = Date.parse('2026-12-21T15:40:00.000Z');
/** A center-time moment on a day, as an ISO string (Cairo is UTC+2 in winter). */
const at = (day: string, minute: number) => new Date(Date.parse(`${day}T00:00:00.000Z`) - 2 * 3600_000 + minute * 60_000).toISOString();
/** Center-time day of an ISO moment. */
const dayOf = (iso: string) => new Date(Date.parse(iso) + 2 * 3600_000).toISOString().slice(0, 10);
const PREFIX: Record<string, string> = { b1: 'NSR', b2: 'MAD' };
const MAX_RANGE_DAYS = 93;

function roll(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

interface Charge {
  id: string; kind: ChargeKind; groupId: string; studentId: string; branchId: string;
  period: string | null; sessionDate: string | null; sessionStartMin: number | null; installmentNo: number | null; installmentOf: number | null;
  dueDate: string; amount: number; discount: number; discountReason: string | null; cancelled: boolean;
}
interface Receipt {
  id: string; number: number; branchId: string; studentId: string; amount: number; method: PaymentMethod; reference: string | null;
  createdAt: string; createdById: string; voidedAt: string | null; voidedById: string | null; voidReason: string | null;
  lines: { chargeId: string; amount: number }[];
}

const VIEWERS: Record<FinanceRole, FinanceViewer & { branchIds: string[] | null }> = {
  owner: { userId: 'u1', canDiscount: true, canVoidAny: true, branchIds: null },
  staff: { userId: 'u5', canDiscount: false, canVoidAny: false, branchIds: ['b1'] },
  accountant: { userId: 'u7', canDiscount: true, canVoidAny: true, branchIds: null },
};

export function createFinanceStore(role: FinanceRole = 'owner') {
  const groups = groupStore();
  const students = studentStore();
  const attendance = attendanceStore('owner');
  const viewer = VIEWERS[role];
  const inScope = (branchId: string) => !viewer.branchIds || viewer.branchIds.includes(branchId);
  const nameOf = (userId: string | null) => (userId ? TEAM.find((m) => m.userId === userId)?.name ?? null : null);
  const charges: Charge[] = [];
  const receipts: Receipt[] = [];
  const seq: Record<string, number> = { b1: 1000, b2: 400 };
  const reminders = new Map<string, { createdAt: string; status: 'PENDING' | 'SENT' }>();
  // Set by the cash mock: a receipt the branch drawer already closed over (the desk can't void it then).
  let closedOver: (receiptId: string) => boolean = () => false;

  // ── Seed charges from the group prices ─────────────────────
  for (const item of groups.items()) {
    const g = groups.get(item.id)!;
    if (!g.feeType) continue;
    for (const s of g.students) {
      const base = { groupId: g.id, studentId: s.id, branchId: g.branchId, discount: 0, discountReason: null, cancelled: false, period: null, sessionDate: null, sessionStartMin: null, installmentNo: null, installmentOf: null };
      if (g.feeType === 'MONTHLY') {
        for (const month of ['2026-11', '2026-12']) charges.push({ ...base, id: `c-${s.id}-${g.id}-${month}`, kind: 'MONTHLY', period: month, dueDate: `${month}-01`, amount: g.feeAmount });
      } else if (g.feeType === 'COURSE') {
        const each = g.feeAmount / g.installments;
        for (let n = 1; n <= g.installments; n++) {
          charges.push({ ...base, id: `c-${s.id}-${g.id}-i${n}`, kind: 'INSTALLMENT', installmentNo: n, installmentOf: g.installments, dueDate: addMonths('2026-11-15', n - 1), amount: each });
        }
      } else {
        for (const r of attendance.month(s.id, '2026-12').records.filter((x) => x.groupId === g.id && x.status !== 'EXCUSED')) {
          charges.push({ ...base, id: `c-${s.id}-${g.id}-${r.date}`, kind: 'SESSION', sessionDate: r.date, sessionStartMin: r.startMin, dueDate: r.date, amount: g.feeAmount });
        }
      }
    }
  }

  // ── Seed payments: who paid what, when ─────────────────────
  const pays = new Map<string, { day: string; minute: number; studentId: string; branchId: string; lines: { chargeId: string; amount: number }[] }>();
  const pay = (c: Charge, amount: number, day: string, minute: number) => {
    const k = `${day}|${c.studentId}|${c.branchId}`;
    const p = pays.get(k) ?? { day, minute, studentId: c.studentId, branchId: c.branchId, lines: [] };
    p.lines.push({ chargeId: c.id, amount });
    pays.set(k, p);
  };
  for (const c of charges) {
    const r = roll(c.studentId);
    const minute = 15 * 60 + Math.floor(roll(`${c.studentId}m`) * 240);
    if (c.kind === 'MONTHLY' && c.period === '2026-11' && r < 0.9) pay(c, c.amount, `2026-11-0${1 + Math.floor(r * 9)}`, minute);
    if (c.kind === 'MONTHLY' && c.period === '2026-12') {
      const day = `2026-12-${String(1 + Math.floor(roll(`${c.studentId}d`) * 12)).padStart(2, '0')}`;
      if (r < 0.55) pay(c, c.amount, day, minute);
      else if (r < 0.7) pay(c, c.amount / 2, day, minute);
    }
    if (c.kind === 'SESSION' && c.sessionDate! <= '2026-12-14' && r < 0.8) pay(c, c.amount, '2026-12-15', minute);
    if (c.kind === 'INSTALLMENT' && c.installmentNo === 1) pay(c, c.amount, '2026-11-15', minute);
    if (c.kind === 'INSTALLMENT' && c.installmentNo === 2 && r < 0.6) pay(c, c.amount, '2026-12-15', minute);
  }
  // Today at the desk: a few December fees collected this afternoon.
  const todays = charges.filter((c) => c.kind === 'MONTHLY' && c.period === '2026-12' && roll(c.studentId) >= 0.7 && roll(c.studentId) < 0.86);
  todays.forEach((c, i) => pay(c, c.amount, MOCK_TODAY, 15 * 60 + 10 + i * 23));

  const desk = (branchId: string, r: number) => (branchId === 'b2' || r > 0.7 ? 'u6' : 'u5');
  for (const p of [...pays.values()].sort((a, b) => a.day.localeCompare(b.day) || a.minute - b.minute)) {
    const r = roll(`${p.studentId}${p.day}`);
    const method: PaymentMethod = r < 0.72 ? 'CASH' : r < 0.88 ? 'WALLET' : 'INSTAPAY';
    const number = ++seq[p.branchId]!;
    receipts.push({
      id: `r-${p.branchId}-${number}`, number, branchId: p.branchId, studentId: p.studentId, amount: p.lines.reduce((a, l) => a + l.amount, 0),
      method, reference: method === 'CASH' ? null : `${method === 'WALLET' ? 'VF' : 'IP'}${String(Math.floor(r * 1e9)).padStart(9, '0')}`,
      createdAt: at(p.day, p.minute), createdById: p.day === MOCK_TODAY ? (p.branchId === 'b1' ? 'u5' : 'u6') : desk(p.branchId, r),
      voidedAt: null, voidedById: null, voidReason: null, lines: p.lines,
    });
  }
  {
    // A mistake at the desk today, voided by the same desk; and an older one voided by the accountant.
    const ref = receipts.filter((r) => dayOf(r.createdAt) === MOCK_TODAY && r.branchId === 'b1')[0];
    if (ref) {
      const number = ++seq.b1!;
      receipts.push({ ...ref, id: `r-b1-${number}`, number, method: 'CASH', reference: null, createdAt: at(MOCK_TODAY, 17 * 60 + 25),
        voidedAt: at(MOCK_TODAY, 17 * 60 + 27), voidedById: 'u5', voidReason: 'اتسجّل مرتين بالغلط' });
    }
    const old = receipts.find((r) => dayOf(r.createdAt) === '2026-12-03');
    if (old) Object.assign(old, { voidedAt: at('2026-12-04', 11 * 60), voidedById: 'u7', voidReason: 'المبلغ اتكتب غلط، واتعمل إيصال جديد' });
  }
  // Reminders: one sent this morning (too soon to send again), one yesterday evening.
  {
    const late = [...new Set(charges.filter((c) => c.dueDate < MOCK_TODAY).map((c) => c.studentId))].filter((id) => owed(id, true) > 0);
    if (late[0]) reminders.set(late[0], { createdAt: at(MOCK_TODAY, 10 * 60), status: 'SENT' });
    if (late[2]) reminders.set(late[2], { createdAt: at(addDays(MOCK_TODAY, -1), 19 * 60), status: 'SENT' });
  }

  // ── Reads ──────────────────────────────────────────────────
  function paidOf(chargeId: string): number {
    let p = 0;
    for (const r of receipts) if (!r.voidedAt) for (const l of r.lines) if (l.chargeId === chargeId) p += l.amount;
    return p;
  }
  function owed(studentId: string, overdueOnly = false): number {
    return charges.filter((c) => c.studentId === studentId && !c.cancelled && inScope(c.branchId) && (!overdueOnly || c.dueDate < MOCK_TODAY))
      .reduce((a, c) => a + Math.max(0, remainingOf({ ...c, paid: paidOf(c.id) })), 0);
  }
  const groupOf = (id: string) => groups.get(id)!;
  function present(c: Charge): DueCharge {
    const paid = paidOf(c.id);
    const remaining = c.cancelled ? 0 : remainingOf({ amount: c.amount, discount: c.discount, paid });
    const g = groupOf(c.groupId);
    return {
      id: c.id, kind: c.kind, groupId: c.groupId, groupName: g.name, subject: g.subject, branchId: c.branchId, branchName: g.branchName, period: c.period,
      installmentNo: c.installmentNo, installmentOf: c.installmentOf, sessionDate: c.sessionDate, sessionStartMin: c.sessionStartMin,
      dueDate: c.dueDate, amount: c.amount, discount: c.discount, discountReason: c.discountReason, paid, remaining,
      overdue: remaining > 0 && c.dueDate < MOCK_TODAY,
    };
  }
  function student(id: string): FinanceStudent | null {
    const s = students.all().find((x) => x.id === id);
    if (!s || !inScope(s.branchId)) return null;
    return { id: s.id, code: s.code, name: s.name, grade: s.grade, active: s.active, branchId: s.branchId, branchName: s.branchName };
  }
  function summary(r: Receipt): ReceiptSummary {
    const s = students.all().find((x) => x.id === r.studentId)!;
    return {
      id: r.id, number: r.number, code: `${PREFIX[r.branchId]}-${r.number}`, branchId: r.branchId,
      branchName: groups.items().find((g) => g.branchId === r.branchId)?.branchName ?? '—',
      student: { id: s.id, code: s.code, name: s.name }, amount: r.amount, method: r.method, reference: r.reference, createdAt: r.createdAt,
      createdById: r.createdById, createdBy: nameOf(r.createdById), voided: !!r.voidedAt, voidedAt: r.voidedAt, voidedBy: nameOf(r.voidedById), voidReason: r.voidReason,
      closed: closedOver(r.id),
    };
  }
  function detail(r: Receipt): ReceiptDetail {
    return {
      ...summary(r), centerName: 'سنتر النخبة التعليمي',
      lines: r.lines.map((l) => {
        const c = present(charges.find((x) => x.id === l.chargeId)!);
        return { amount: l.amount, chargeId: c.id, kind: c.kind, groupName: c.groupName, subject: c.subject, period: c.period, installmentNo: c.installmentNo, installmentOf: c.installmentOf, sessionDate: c.sessionDate, dueDate: c.dueDate };
      }),
    };
  }
  function dues(studentId: string): StudentDues | null {
    const s = student(studentId);
    if (!s) return null;
    const open = charges.filter((c) => c.studentId === studentId && !c.cancelled && inScope(c.branchId)).map(present).filter((c) => c.remaining > 0)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || (a.installmentNo ?? 0) - (b.installmentNo ?? 0));
    const sum = (f: (c: DueCharge) => boolean) => open.filter(f).reduce((a, c) => a + c.remaining, 0);
    return {
      student: s, today: MOCK_TODAY, charges: open,
      totals: { open: sum(() => true), due: sum((c) => c.dueDate <= MOCK_TODAY), overdue: sum((c) => c.overdue), upcoming: sum((c) => c.dueDate > MOCK_TODAY) },
      receipts: receipts.filter((r) => r.studentId === studentId && inScope(r.branchId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 10).map(summary),
    };
  }
  function list(q: ReceiptQuery = {}): Result<ReceiptList> {
    const from = q.from ?? MOCK_TODAY;
    const to = q.to ?? from;
    if (to < from) return { ok: false, code: 'VALIDATION_FAILED', fields: { to: ['range'] } };
    if (addDays(from, MAX_RANGE_DAYS) < to) return { ok: false, code: 'VALIDATION_FAILED', fields: { to: ['tooLong'] } };
    if (q.branchId && !inScope(q.branchId)) return { ok: false, code: 'NOT_FOUND' };
    const rows = receipts.filter((r) => {
      const d = dayOf(r.createdAt);
      return d >= from && d <= to && inScope(r.branchId) && (!q.branchId || r.branchId === q.branchId) && (!q.method || r.method === q.method)
        && (q.status === 'valid' ? !r.voidedAt : q.status === 'void' ? !!r.voidedAt : true);
    }).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const valid = rows.filter((r) => !r.voidedAt);
    const byMethod: Record<PaymentMethod, number> = { CASH: 0, WALLET: 0, INSTAPAY: 0 };
    for (const r of valid) byMethod[r.method] += r.amount;
    return { ok: true, data: { from, to, today: MOCK_TODAY, items: rows.map(summary), totals: { count: valid.length, amount: valid.reduce((a, r) => a + r.amount, 0), byMethod, voided: rows.length - valid.length }, truncated: false } };
  }
  function overdue(q: { branchId?: string; groupId?: string } = {}): OverdueList {
    const per = new Map<string, { amount: number; charges: number; oldest: string; groups: Map<string, string> }>();
    for (const c of charges) {
      if (c.cancelled || c.dueDate >= MOCK_TODAY || !inScope(c.branchId) || (q.branchId && c.branchId !== q.branchId) || (q.groupId && c.groupId !== q.groupId)) continue;
      const rem = remainingOf({ ...c, paid: paidOf(c.id) });
      if (rem <= 0) continue;
      const p = per.get(c.studentId) ?? { amount: 0, charges: 0, oldest: c.dueDate, groups: new Map() };
      p.amount += rem; p.charges++;
      if (c.dueDate < p.oldest) p.oldest = c.dueDate;
      p.groups.set(c.groupId, groupOf(c.groupId).name);
      per.set(c.studentId, p);
    }
    const items: OverdueRow[] = [...per.entries()].map(([id, p]) => {
      const s = students.all().find((x) => x.id === id)!;
      let days = 0;
      for (let d = p.oldest; d < MOCK_TODAY; d = addDays(d, 1)) days++;
      const g = s.primaryGuardian;
      return {
        student: { id: s.id, code: s.code, name: s.name, grade: s.grade, active: s.active, branchId: s.branchId, branchName: s.branchName },
        guardian: g ? { name: g.name, phone: g.phone } : null, amount: p.amount, charges: p.charges, oldestDue: p.oldest, daysLate: days,
        groups: [...p.groups].map(([gid, name]) => ({ id: gid, name })), lastReminder: reminders.get(id) ?? null,
      };
    }).sort((a, b) => b.amount - a.amount || b.daysLate - a.daysLate);
    return { today: MOCK_TODAY, items, totals: { students: items.length, amount: items.reduce((a, i) => a + i.amount, 0) } };
  }

  const later = <T,>(v: T) => new Promise<T>((res) => setTimeout(() => res(v), 200));
  const fail = <T,>(code: ErrorCode, extra: { fields?: Record<string, string[]>; details?: Record<string, unknown> } = {}): Promise<Result<T>> => later({ ok: false, code, ...extra });

  return {
    role,
    viewer: { userId: viewer.userId, canDiscount: viewer.canDiscount, canVoidAny: viewer.canVoidAny } as FinanceViewer,
    today: MOCK_TODAY,
    /** Synchronous first paint for the wireframe pages. */
    peekDues: dues,
    peekReceipt: (id: string) => {
      const r = receipts.find((x) => x.id === id);
      return r && inScope(r.branchId) ? detail(r) : null;
    },
    peekList: list,
    peekOverdue: overdue,
    /** Receipts in scope, for the cash drawer mock. */
    cashReceipts: () => receipts.filter((r) => inScope(r.branchId)).map(summary),
    setClosedOver: (fn: (receiptId: string) => boolean) => { closedOver = fn; },
    /** The first student with something overdue, for the collect wireframe's default. */
    sampleStudent: () => overdue().items[0]?.student.id ?? null,
    search(q: string): Promise<Result<PayerPick[]>> {
      const term = foldArabic(q.trim());
      const digits = q.trim();
      const hits = students.all().filter((s) => inScope(s.branchId) && term && (foldArabic(s.name).includes(term) || String(s.code) === digits
        || (digits.length >= 4 && /^\d+$/.test(digits) && !!s.primaryGuardian?.phone.includes(digits))));
      return later({ ok: true, data: hits.slice(0, 8).map((s) => ({ id: s.id, code: s.code, name: s.name, grade: s.grade, active: s.active, branchName: s.branchName })) });
    },
    dues(studentId: string): Promise<Result<StudentDues>> {
      const d = dues(studentId);
      return d ? later({ ok: true, data: d }) : fail('NOT_FOUND');
    },
    /** Same checks as the API, in the same order. */
    collect(d: CollectInput): Promise<Result<ReceiptDetail>> {
      const reference = d.method === 'CASH' ? null : d.reference?.trim() || null;
      if (d.method !== 'CASH' && !reference) return fail('VALIDATION_FAILED', { fields: { reference: ['required'] } });
      if (new Set(d.lines.map((l) => l.chargeId)).size !== d.lines.length) return fail('VALIDATION_FAILED', { fields: { lines: ['duplicate'] } });
      if (!student(d.studentId)) return fail('NOT_FOUND');
      const picked = d.lines.map((l) => charges.find((c) => c.id === l.chargeId && c.studentId === d.studentId && inScope(c.branchId)));
      if (picked.some((c) => !c)) return fail('NOT_FOUND');
      if (new Set(picked.map((c) => c!.branchId)).size !== 1) return fail('VALIDATION_FAILED', { fields: { lines: ['mixedBranches'] } });
      for (const [i, l] of d.lines.entries()) {
        const c = picked[i]!;
        const remaining = remainingOf({ ...c, paid: paidOf(c.id) });
        if (c.cancelled || remaining <= 0) return fail('CHARGE_NOT_OPEN', { details: { chargeId: c.id } });
        if (l.amount > remaining) return fail('AMOUNT_EXCEEDS_DUE', { details: { chargeId: c.id, remaining } });
      }
      const branchId = picked[0]!.branchId;
      const number = ++seq[branchId]!;
      const r: Receipt = {
        id: `r-${branchId}-${number}`, number, branchId, studentId: d.studentId, amount: d.lines.reduce((a, l) => a + l.amount, 0), method: d.method, reference,
        createdAt: new Date(NOW).toISOString(), createdById: viewer.userId, voidedAt: null, voidedById: null, voidReason: null, lines: d.lines,
      };
      receipts.push(r);
      return later({ ok: true, data: detail(r) });
    },
    receipt(id: string): Promise<Result<ReceiptDetail>> {
      const r = receipts.find((x) => x.id === id);
      return r && inScope(r.branchId) ? later({ ok: true, data: detail(r) }) : fail('NOT_FOUND');
    },
    receipts: (q: ReceiptQuery = {}): Promise<Result<ReceiptList>> => later(list(q)),
    void(id: string, reason: string): Promise<Result<ReceiptDetail>> {
      const r = receipts.find((x) => x.id === id);
      if (!r || !inScope(r.branchId)) return fail('NOT_FOUND');
      if (reason.trim().length < 3) return fail('VALIDATION_FAILED', { fields: { reason: ['minLength'] } });
      if (r.voidedAt) return fail('RECEIPT_ALREADY_VOIDED');
      if (!viewer.canVoidAny && (r.createdById !== viewer.userId || dayOf(r.createdAt) !== MOCK_TODAY || closedOver(r.id))) return fail('VOID_NOT_ALLOWED');
      Object.assign(r, { voidedAt: new Date(NOW).toISOString(), voidedById: viewer.userId, voidReason: reason.trim() });
      return later({ ok: true, data: detail(r) });
    },
    discount(chargeId: string, discount: number, reason: string): Promise<Result<DueCharge>> {
      if (!viewer.canDiscount) return fail('FORBIDDEN');
      const c = charges.find((x) => x.id === chargeId);
      if (!c || !inScope(c.branchId)) return fail('NOT_FOUND');
      if (c.cancelled) return fail('CHARGE_NOT_OPEN', { details: { chargeId } });
      const paid = paidOf(chargeId);
      if (discount > c.amount - paid) return fail('AMOUNT_EXCEEDS_DUE', { details: { chargeId, remaining: c.amount - paid } });
      Object.assign(c, { discount, discountReason: discount ? reason.trim() : null });
      return later({ ok: true, data: present(c) });
    },
    overdue: (q: { branchId?: string; groupId?: string } = {}): Promise<Result<OverdueList>> => later({ ok: true, data: overdue(q) }),
    remind(studentId: string): Promise<Result<{ amount: number; reminder: { createdAt: string; status: 'PENDING' | 'SENT' } }>> {
      if (!student(studentId)) return fail('NOT_FOUND');
      const amount = owed(studentId, true);
      if (amount <= 0) return fail('VALIDATION_FAILED', { details: { reason: 'nothingOverdue' } });
      if (!students.all().find((s) => s.id === studentId)?.primaryGuardian) return fail('GUARDIAN_REQUIRED');
      const last = reminders.get(studentId);
      if (last && NOW - Date.parse(last.createdAt) < REMINDER_GAP_HOURS * 3_600_000) return fail('REMINDER_TOO_SOON', { details: { lastAt: last.createdAt } });
      const reminder = { createdAt: new Date(NOW).toISOString(), status: 'PENDING' as const };
      reminders.set(studentId, reminder);
      return later({ ok: true, data: { amount, reminder } });
    },
  };
}

export type FinanceStore = ReturnType<typeof createFinanceStore>;

const shared = new Map<FinanceRole, FinanceStore>();
/** One store per role per tab, so collect → receipt → list keeps what was done. */
export function financeStore(role: FinanceRole = 'owner'): FinanceStore {
  if (!shared.has(role)) shared.set(role, createFinanceStore(role));
  return shared.get(role)!;
}

export const roleOfFinance = (as?: string): FinanceRole => (as === 'staff' || as === 'accountant' ? as : 'owner');
