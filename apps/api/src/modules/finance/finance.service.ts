import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { REMINDER_GAP_HOURS, addDays, dayBounds, dayIn, daysLate, isDay, latinDigits, type PaymentMethod } from '@devora/shared';
import { Errors } from '../../common/errors/errors';
import { PrismaService, type TxClient } from '../../common/prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.service';
import { branchScope, canSeeBranch } from '../../common/auth/branch-scope';
import type { CenterAccess } from '../../common/auth/auth-context';
import { asDate, asDay } from '../billing/billing.service';
import { FEE_REMINDER } from '../notifications/notifications.service';
import { studentSearchWhere } from '../students/student-search';
import { feeReminderMessage } from './fee-message';
import type { CreateReceiptDto, DiscountDto, ListReceiptsQuery, OverdueQuery } from './finance.dto';

const MAX_RANGE_DAYS = 93;

type Db = TxClient | PrismaService['db'];

const chargeSelect = {
  id: true, kind: true, groupId: true, branchId: true, studentId: true, period: true, installmentNo: true, installmentOf: true,
  dueDate: true, amount: true, discount: true, discountReason: true, cancelledAt: true, cancelReason: true,
  group: { select: { name: true, subject: true } },
  branch: { select: { name: true } },
  session: { select: { date: true, startMin: true } },
} satisfies Prisma.ChargeSelect;

type ChargeRow = Prisma.ChargeGetPayload<{ select: typeof chargeSelect }>;

const receiptSelect = {
  id: true, number: true, branchId: true, amount: true, method: true, reference: true, createdAt: true, createdById: true,
  voidedAt: true, voidedById: true, voidReason: true, drawerCloseId: true,
  branch: { select: { name: true, receiptPrefix: true } },
  student: { select: { id: true, code: true, name: true } },
} satisfies Prisma.ReceiptSelect;

type ReceiptRow = Prisma.ReceiptGetPayload<{ select: typeof receiptSelect }>;

/** Receipt number as printed: "<prefix>-<n>" or just "<n>". */
export const receiptCode = (prefix: string | null, n: number) => (prefix ? `${prefix}-${n}` : String(n));

/**
 * Collection: what students owe, receipts (numbered per branch, voided never deleted), discounts,
 * arrears and fee reminders. Paid amounts are always derived from receipt lines of receipts that
 * are not void, so they cannot drift from the receipts.
 */
@Injectable()
export class FinanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async center(centerId: string) {
    // Center is a global model: only the guard-verified center's settings are read.
    const c = await this.prisma.db.center.findUniqueOrThrow({ where: { id: centerId }, select: { name: true, timezone: true, defaultLocale: true } });
    return { ...c, today: dayIn(new Date(), c.timezone) };
  }

  /** Sum paid per charge (lines of receipts that are not void). */
  private async paidOf(db: Db, chargeIds: string[]): Promise<Map<string, number>> {
    if (!chargeIds.length) return new Map();
    const rows = await db.receiptLine.groupBy({ by: ['chargeId'], where: { chargeId: { in: chargeIds }, receipt: { voidedAt: null } }, _sum: { amount: true } });
    return new Map(rows.map((r) => [r.chargeId, r._sum.amount ?? 0]));
  }

  private presentCharge(c: ChargeRow, paid: number, today: string) {
    const dueDate = asDay(c.dueDate);
    const remaining = c.cancelledAt ? 0 : c.amount - c.discount - paid;
    return {
      id: c.id, kind: c.kind, groupId: c.groupId, groupName: c.group.name, subject: c.group.subject, branchId: c.branchId, branchName: c.branch.name,
      period: c.period, installmentNo: c.installmentNo, installmentOf: c.installmentOf,
      sessionDate: c.session ? asDay(c.session.date) : null, sessionStartMin: c.session?.startMin ?? null,
      dueDate, amount: c.amount, discount: c.discount, discountReason: c.discountReason, paid, remaining,
      overdue: remaining > 0 && dueDate < today, cancelled: c.cancelledAt !== null, cancelReason: c.cancelReason,
    };
  }

  private async names(ids: (string | null)[]) {
    const unique = [...new Set(ids.filter((x): x is string => !!x))];
    // User is a global model: only names of members who acted in this center are read.
    const users = unique.length ? await this.prisma.db.user.findMany({ where: { id: { in: unique } }, select: { id: true, name: true } }) : [];
    const map = new Map(users.map((u) => [u.id, u.name]));
    return (id: string | null) => (id ? (map.get(id) ?? null) : null);
  }

  private presentReceipt(r: ReceiptRow, nameOf: (id: string | null) => string | null) {
    return {
      id: r.id, number: r.number, code: receiptCode(r.branch.receiptPrefix, r.number), branchId: r.branchId, branchName: r.branch.name,
      student: r.student, amount: r.amount, method: r.method, reference: r.reference, createdAt: r.createdAt,
      createdById: r.createdById, createdBy: nameOf(r.createdById),
      voided: r.voidedAt !== null, voidedAt: r.voidedAt, voidedBy: nameOf(r.voidedById), voidReason: r.voidReason,
      /** Taken in by a drawer close (the desk can no longer void it). */
      closed: r.drawerCloseId !== null,
    };
  }

  private async findStudent(db: Db, access: CenterAccess, id: string) {
    const s = await db.student.findFirst({
      where: { id, ...branchScope(access) },
      select: { id: true, code: true, name: true, grade: true, active: true, branchId: true, branch: { select: { name: true } } },
    });
    if (!s) throw Errors.notFound();
    const { branch, ...rest } = s;
    return { ...rest, branchName: branch.name };
  }

  // ─── payers ────────────────────────────────────────────────

  /** Students matching a name, code or mobile in the caller's branches; an exact code comes first. */
  async payers(access: CenterAccess, q: string) {
    const rows = await this.prisma.db.student.findMany({
      where: { ...branchScope(access), ...studentSearchWhere(q) },
      orderBy: [{ active: 'desc' }, { nameSearch: 'asc' }, { code: 'asc' }],
      take: 20,
      select: { id: true, code: true, name: true, grade: true, active: true, branch: { select: { name: true } } },
    });
    const code = Number(latinDigits(q.trim()));
    const items = rows.map(({ branch, ...s }) => ({ ...s, branchName: branch.name }));
    return [...items.filter((s) => s.code === code), ...items.filter((s) => s.code !== code)].slice(0, 8);
  }

  // ─── dues ──────────────────────────────────────────────────

  /** A student's open charges (oldest due first), totals, and latest receipts: the collect screen. */
  async dues(access: CenterAccess, studentId: string) {
    const { today } = await this.center(access.centerId);
    const db = this.prisma.db;
    const student = await this.findStudent(db, access, studentId);
    const rows = await db.charge.findMany({
      where: { studentId, cancelledAt: null, ...branchScope(access) },
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }, { installmentNo: 'asc' }],
      select: chargeSelect,
    });
    const paid = await this.paidOf(db, rows.map((r) => r.id));
    const charges = rows.map((r) => this.presentCharge(r, paid.get(r.id) ?? 0, today)).filter((c) => c.remaining > 0);
    const sum = (f: (c: (typeof charges)[number]) => boolean) => charges.filter(f).reduce((a, c) => a + c.remaining, 0);
    const receipts = await db.receipt.findMany({ where: { studentId, ...branchScope(access) }, orderBy: { createdAt: 'desc' }, take: 10, select: receiptSelect });
    const nameOf = await this.names(receipts.flatMap((r) => [r.createdById, r.voidedById]));
    return {
      student, today, charges,
      totals: { open: sum(() => true), due: sum((c) => c.dueDate <= today), overdue: sum((c) => c.overdue), upcoming: sum((c) => c.dueDate > today) },
      receipts: receipts.map((r) => this.presentReceipt(r, nameOf)),
    };
  }

  // ─── receipts ──────────────────────────────────────────────

  /** Records a payment spread over a student's charges. No overpaying; one branch per receipt. */
  async createReceipt(access: CenterAccess, userId: string, dto: CreateReceiptDto) {
    const reference = dto.method === 'CASH' ? null : dto.reference?.trim();
    if (dto.method !== 'CASH' && !reference) throw Errors.validation({ fields: { reference: ['required'] } });
    const ids = dto.lines.map((l) => l.chargeId);
    if (new Set(ids).size !== ids.length) throw Errors.validation({ fields: { lines: ['duplicate'] } });
    const amount = dto.lines.reduce((a, l) => a + l.amount, 0);
    const { today } = await this.center(access.centerId);

    const id = await this.prisma.db.$transaction(async (tx) => {
      // TENANT-SAFE: locks only this center's charge rows, so two desks cannot collect the same amount twice.
      await tx.$queryRaw`SELECT 1 FROM "Charge" WHERE "id" = ANY(${ids}::uuid[]) AND "centerId" = ${access.centerId}::uuid FOR UPDATE`;
      await this.findStudent(tx, access, dto.studentId);
      const charges = await tx.charge.findMany({ where: { id: { in: ids }, studentId: dto.studentId, ...branchScope(access) }, select: chargeSelect });
      if (charges.length !== ids.length) throw Errors.notFound();
      const branchIds = new Set(charges.map((c) => c.branchId));
      if (branchIds.size !== 1) throw Errors.validation({ fields: { lines: ['mixedBranches'] } });
      const branchId = charges[0]!.branchId;
      const paid = await this.paidOf(tx, ids);
      const byId = new Map(charges.map((c) => [c.id, c]));
      for (const line of dto.lines) {
        const c = byId.get(line.chargeId)!;
        const remaining = c.amount - c.discount - (paid.get(c.id) ?? 0);
        if (c.cancelledAt || remaining <= 0) throw Errors.chargeNotOpen({ chargeId: c.id });
        if (line.amount > remaining) throw Errors.amountExceedsDue({ chargeId: c.id, remaining });
      }
      // Row lock on the branch: numbers are gap-free and unique per branch.
      const { receiptSeq: number } = await tx.branch.update({ where: { id: branchId }, data: { receiptSeq: { increment: 1 } }, select: { receiptSeq: true } });
      const receipt = await tx.receipt.create({
        data: { centerId: access.centerId, branchId, number, studentId: dto.studentId, amount, method: dto.method, reference, createdById: userId },
        select: { id: true },
      });
      await tx.receiptLine.createMany({ data: dto.lines.map((l) => ({ centerId: access.centerId, receiptId: receipt.id, chargeId: l.chargeId, amount: l.amount })) });
      await this.audit.log(tx, {
        action: 'receipt.create', entity: 'Receipt', entityId: receipt.id,
        after: { number, branchId, studentId: dto.studentId, amount, method: dto.method, reference, lines: dto.lines, day: today },
      });
      return receipt.id;
    });
    return this.receipt(access, id);
  }

  /** One receipt with its lines, for printing. */
  async receipt(access: CenterAccess, id: string) {
    const { name: centerName } = await this.center(access.centerId);
    const r = await this.prisma.db.receipt.findFirst({
      where: { id, ...branchScope(access) },
      select: {
        ...receiptSelect,
        lines: { orderBy: { createdAt: 'asc' }, select: { amount: true, charge: { select: chargeSelect } } },
      },
    });
    if (!r) throw Errors.notFound();
    const nameOf = await this.names([r.createdById, r.voidedById]);
    const { today } = await this.center(access.centerId);
    return {
      ...this.presentReceipt(r, nameOf), centerName,
      lines: r.lines.map((l) => {
        const c = this.presentCharge(l.charge, 0, today);
        return { amount: l.amount, chargeId: c.id, kind: c.kind, groupName: c.groupName, subject: c.subject, period: c.period, installmentNo: c.installmentNo, installmentOf: c.installmentOf, sessionDate: c.sessionDate, dueDate: c.dueDate };
      }),
    };
  }

  async receipts(access: CenterAccess, q: ListReceiptsQuery) {
    const { timezone, today } = await this.center(access.centerId);
    const from = q.from ?? today;
    const to = q.to ?? from;
    if (!isDay(from) || !isDay(to) || to < from) throw Errors.validation({ fields: { to: ['range'] } });
    if (addDays(from, MAX_RANGE_DAYS) < to) throw Errors.validation({ fields: { to: ['tooLong'] }, max: MAX_RANGE_DAYS });
    if (q.branchId && !canSeeBranch(access, q.branchId)) throw Errors.notFound();
    const where: Prisma.ReceiptWhereInput = {
      createdAt: { gte: dayBounds(from, timezone).start, lt: dayBounds(to, timezone).end },
      ...branchScope(access),
      ...(q.branchId ? { branchId: q.branchId } : {}),
      ...(q.studentId ? { studentId: q.studentId } : {}),
      ...(q.method ? { method: q.method } : {}),
      ...(q.status === 'valid' ? { voidedAt: null } : q.status === 'void' ? { voidedAt: { not: null } } : {}),
    };
    const rows = await this.prisma.db.receipt.findMany({ where, orderBy: { createdAt: 'desc' }, take: 1000, select: receiptSelect });
    const nameOf = await this.names(rows.flatMap((r) => [r.createdById, r.voidedById]));
    const valid = rows.filter((r) => !r.voidedAt);
    const byMethod = { CASH: 0, WALLET: 0, INSTAPAY: 0 } as Record<PaymentMethod, number>;
    for (const r of valid) byMethod[r.method] += r.amount;
    return {
      from, to, today,
      items: rows.map((r) => this.presentReceipt(r, nameOf)),
      totals: { count: valid.length, amount: valid.reduce((a, r) => a + r.amount, 0), byMethod, voided: rows.length - valid.length },
      truncated: rows.length === 1000,
    };
  }

  /** The receipts list for a file download; the export itself is audited (who, which period, how many). */
  async exportReceipts(access: CenterAccess, q: ListReceiptsQuery) {
    const list = await this.receipts(access, q);
    await this.audit.log(this.prisma.db, {
      action: 'receipts.export', entity: 'Receipt',
      after: { from: list.from, to: list.to, branchId: q.branchId ?? null, method: q.method ?? null, status: q.status ?? 'all', count: list.items.length },
    });
    return list;
  }

  /**
   * Voids a receipt (its money no longer counts on any charge). The owner and the accountant any time;
   * the front desk only its own receipts, the same center day (decision 32).
   */
  async voidReceipt(access: CenterAccess, userId: string, id: string, reason: string) {
    const { timezone, today } = await this.center(access.centerId);
    await this.prisma.db.$transaction(async (tx) => {
      // TENANT-SAFE: locks one receipt row of the caller's own center (no double void).
      await tx.$queryRaw`SELECT 1 FROM "Receipt" WHERE "id" = ${id}::uuid AND "centerId" = ${access.centerId}::uuid FOR UPDATE`;
      const before = await tx.receipt.findFirst({ where: { id, ...branchScope(access) }, select: { id: true, number: true, branchId: true, amount: true, createdById: true, createdAt: true, voidedAt: true, drawerCloseId: true } });
      if (!before) throw Errors.notFound();
      if (before.voidedAt) throw Errors.receiptAlreadyVoided();
      const privileged = access.roles.includes('OWNER') || access.roles.includes('ACCOUNTANT');
      // The desk: its own receipt, the same center day, and only while the branch drawer is not closed over it.
      if (!privileged && (before.createdById !== userId || dayIn(before.createdAt, timezone) !== today || before.drawerCloseId)) throw Errors.voidNotAllowed();
      const after = await tx.receipt.update({
        where: { id }, data: { voidedAt: new Date(), voidedById: userId, voidReason: reason.trim() },
        select: { id: true, number: true, amount: true, voidedAt: true, voidedById: true, voidReason: true },
      });
      await this.audit.log(tx, { action: 'receipt.void', entity: 'Receipt', entityId: id, before, after });
    });
    return this.receipt(access, id);
  }

  // ─── discounts ─────────────────────────────────────────────

  /** Sets a charge's discount (e.g. joined mid-month). Never below what is already paid. */
  async discount(access: CenterAccess, userId: string, chargeId: string, dto: DiscountDto) {
    const { today } = await this.center(access.centerId);
    return this.prisma.db.$transaction(async (tx) => {
      // TENANT-SAFE: locks one charge row of the caller's own center.
      await tx.$queryRaw`SELECT 1 FROM "Charge" WHERE "id" = ${chargeId}::uuid AND "centerId" = ${access.centerId}::uuid FOR UPDATE`;
      const c = await tx.charge.findFirst({ where: { id: chargeId, ...branchScope(access) }, select: chargeSelect });
      if (!c) throw Errors.notFound();
      if (c.cancelledAt) throw Errors.chargeNotOpen({ chargeId });
      const paid = (await this.paidOf(tx, [chargeId])).get(chargeId) ?? 0;
      if (dto.discount > c.amount - paid) throw Errors.amountExceedsDue({ chargeId, remaining: c.amount - paid });
      const after = await tx.charge.update({
        where: { id: chargeId },
        data: { discount: dto.discount, discountReason: dto.discount ? dto.reason.trim() : null, discountById: dto.discount ? userId : null },
        select: chargeSelect,
      });
      await this.audit.log(tx, {
        action: 'charge.discount', entity: 'Charge', entityId: chargeId,
        before: { discount: c.discount, discountReason: c.discountReason }, after: { discount: after.discount, discountReason: dto.reason.trim() },
      });
      return this.presentCharge(after, paid, today);
    });
  }

  // ─── arrears ───────────────────────────────────────────────

  /** Overdue amount per student (due before today, not fully paid). */
  private async overdueByStudent(db: Db, access: CenterAccess, today: string, filter: Prisma.ChargeWhereInput) {
    const rows = await db.charge.findMany({
      where: { cancelledAt: null, dueDate: { lt: asDate(today) }, ...branchScope(access), ...filter },
      select: { id: true, studentId: true, groupId: true, amount: true, discount: true, dueDate: true, group: { select: { name: true } } },
    });
    const paid = await this.paidOf(db, rows.map((r) => r.id));
    const per = new Map<string, { amount: number; charges: number; oldest: string; groups: Map<string, string> }>();
    for (const r of rows) {
      const remaining = r.amount - r.discount - (paid.get(r.id) ?? 0);
      if (remaining <= 0) continue;
      const due = asDay(r.dueDate);
      const p = per.get(r.studentId) ?? { amount: 0, charges: 0, oldest: due, groups: new Map() };
      p.amount += remaining; p.charges++;
      if (due < p.oldest) p.oldest = due;
      p.groups.set(r.groupId, r.group.name);
      per.set(r.studentId, p);
    }
    return per;
  }

  async overdue(access: CenterAccess, q: OverdueQuery) {
    const { today } = await this.center(access.centerId);
    if (q.branchId && !canSeeBranch(access, q.branchId)) throw Errors.notFound();
    const db = this.prisma.db;
    const per = await this.overdueByStudent(db, access, today, { ...(q.branchId ? { branchId: q.branchId } : {}), ...(q.groupId ? { groupId: q.groupId } : {}) });
    const ids = [...per.keys()];
    const students = ids.length ? await db.student.findMany({
      where: { id: { in: ids } },
      select: {
        id: true, code: true, name: true, grade: true, active: true, branchId: true, branch: { select: { name: true } },
        guardians: { where: { primary: true }, select: { guardian: { select: { name: true, phone: true } } } },
        notifications: { where: { kind: FEE_REMINDER, status: { in: ['PENDING', 'SENT'] } }, orderBy: { createdAt: 'desc' }, take: 1, select: { createdAt: true, status: true } },
      },
    }) : [];
    const items = students.map((s) => {
      const p = per.get(s.id)!;
      return {
        student: { id: s.id, code: s.code, name: s.name, grade: s.grade, active: s.active, branchId: s.branchId, branchName: s.branch.name },
        guardian: s.guardians[0]?.guardian ?? null,
        amount: p.amount, charges: p.charges, oldestDue: p.oldest, daysLate: daysLate(p.oldest, today),
        groups: [...p.groups].map(([id, name]) => ({ id, name })),
        lastReminder: s.notifications[0] ?? null,
      };
    }).sort((a, b) => b.amount - a.amount || b.daysLate - a.daysLate);
    return { today, items, totals: { students: items.length, amount: items.reduce((a, i) => a + i.amount, 0) } };
  }

  /** Queues a fee reminder to the student's primary guardian (mock channel), at most once per window. */
  async remind(access: CenterAccess, userId: string, studentId: string) {
    const center = await this.center(access.centerId);
    return this.prisma.db.$transaction(async (tx) => {
      // TENANT-SAFE: locks one student row of the caller's own center (no double reminder).
      await tx.$queryRaw`SELECT 1 FROM "Student" WHERE "id" = ${studentId}::uuid AND "centerId" = ${access.centerId}::uuid FOR UPDATE`;
      const student = await this.findStudent(tx, access, studentId);
      const amount = (await this.overdueByStudent(tx, access, center.today, { studentId })).get(studentId)?.amount ?? 0;
      if (amount <= 0) throw Errors.validation({ reason: 'nothingOverdue' });
      const guardian = await tx.studentGuardian.findFirst({ where: { studentId, primary: true }, select: { guardianId: true } });
      if (!guardian) throw Errors.guardianRequired();
      const recent = await tx.notification.findFirst({
        where: { studentId, kind: FEE_REMINDER, status: { in: ['PENDING', 'SENT'] }, createdAt: { gt: new Date(Date.now() - REMINDER_GAP_HOURS * 3_600_000) } },
        select: { createdAt: true },
      });
      if (recent) throw Errors.reminderTooSoon({ lastAt: recent.createdAt });
      const msg = feeReminderMessage(center.defaultLocale, { center: center.name, student: student.name, amount });
      const n = await tx.notification.create({
        data: { centerId: access.centerId, kind: FEE_REMINDER, studentId, guardianId: guardian.guardianId, sendAfter: new Date(), title: msg.title, body: msg.body },
        select: { id: true, createdAt: true, status: true },
      });
      await this.audit.log(tx, { action: 'fee.remind', entity: 'Student', entityId: studentId, after: { notificationId: n.id, amount, by: userId } });
      return { amount, reminder: { createdAt: n.createdAt, status: n.status } };
    });
  }
}
