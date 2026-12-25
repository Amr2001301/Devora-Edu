import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { EXPENSE_BACKDATE_DAYS, addDays, dayBounds, dayIn, isDay, type ExpenseCategory, type PaymentMethod } from '@devora/shared';
import { Errors } from '../../common/errors/errors';
import { PrismaService, type TxClient } from '../../common/prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.service';
import { branchScope, canSeeBranch } from '../../common/auth/branch-scope';
import type { CenterAccess } from '../../common/auth/auth-context';
import { asDate, asDay } from '../billing/billing.service';
import { receiptCode } from '../finance/finance.service';
import type { CloseDrawerDto, ClosesQuery, CreateExpenseDto, ListExpensesQuery } from './cash.dto';

const MAX_RANGE_DAYS = 93;

type Db = TxClient | PrismaService['db'];

const privileged = (access: CenterAccess) => access.roles.includes('OWNER') || access.roles.includes('ACCOUNTANT');

const expenseSelect = {
  id: true, branchId: true, category: true, amount: true, method: true, reference: true, description: true, spentOn: true, fromDrawer: true,
  drawerCloseId: true, createdById: true, createdAt: true, voidedAt: true, voidedById: true, voidReason: true,
  branch: { select: { name: true } },
} satisfies Prisma.ExpenseSelect;
type ExpenseRow = Prisma.ExpenseGetPayload<{ select: typeof expenseSelect }>;

const drawerReceiptSelect = {
  id: true, number: true, amount: true, method: true, createdAt: true, createdById: true, voidedAt: true, voidReason: true,
  branch: { select: { receiptPrefix: true } },
  student: { select: { id: true, code: true, name: true } },
} satisfies Prisma.ReceiptSelect;
type DrawerReceiptRow = Prisma.ReceiptGetPayload<{ select: typeof drawerReceiptSelect }>;

/**
 * The branch cash drawer and expenses (slice 7b). One drawer per branch: a close covers everything
 * since the previous one, is final, and carries the change left in the drawer to the next. Money is
 * always derived from receipts and expenses, never typed in, except what the cashier counts.
 */
@Injectable()
export class CashService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async center(centerId: string) {
    // Center is a global model: only the guard-verified center's settings are read.
    const c = await this.prisma.db.center.findUniqueOrThrow({ where: { id: centerId }, select: { timezone: true } });
    return { timezone: c.timezone, today: dayIn(new Date(), c.timezone) };
  }

  private async names(ids: (string | null)[]) {
    const unique = [...new Set(ids.filter((x): x is string => !!x))];
    // User is a global model: only names of members who acted in this center are read.
    const users = unique.length ? await this.prisma.db.user.findMany({ where: { id: { in: unique } }, select: { id: true, name: true } }) : [];
    const map = new Map(users.map((u) => [u.id, u.name]));
    return (id: string | null) => (id ? (map.get(id) ?? null) : null);
  }

  private async branch(db: Db, access: CenterAccess, branchId: string) {
    if (!canSeeBranch(access, branchId)) throw Errors.notFound();
    const b = await db.branch.findFirst({ where: { id: branchId }, select: { id: true, name: true, active: true } });
    if (!b) throw Errors.notFound();
    return b;
  }

  /** Locks the branch row: closes and drawer expenses of one branch run one at a time. */
  private async lockBranch(tx: TxClient, access: CenterAccess, branchId: string) {
    // TENANT-SAFE: locks one branch row of the caller's own center.
    await tx.$queryRaw`SELECT 1 FROM "Branch" WHERE "id" = ${branchId}::uuid AND "centerId" = ${access.centerId}::uuid FOR UPDATE`;
  }

  // ─── the open drawer ───────────────────────────────────────

  /** What is in the branch drawer now: everything not yet taken in by a close. */
  private async openDrawer(db: Db, branchId: string) {
    const last = await db.drawerClose.findFirst({ where: { branchId }, orderBy: { number: 'desc' } });
    const [receipts, expenses, voidedReceipts, voidedExpenses] = await Promise.all([
      db.receipt.findMany({ where: { branchId, drawerCloseId: null }, orderBy: { createdAt: 'asc' }, select: drawerReceiptSelect }),
      db.expense.findMany({ where: { branchId, fromDrawer: true, drawerCloseId: null }, orderBy: { createdAt: 'asc' }, select: expenseSelect }),
      // Voided after the close that took them in: their cash leaves this drawer (a reversing entry).
      db.receipt.findMany({ where: { branchId, drawerCloseId: { not: null }, voidedAt: { not: null }, voidCloseId: null }, orderBy: { voidedAt: 'asc' }, select: drawerReceiptSelect }),
      db.expense.findMany({ where: { branchId, fromDrawer: true, drawerCloseId: { not: null }, voidedAt: { not: null }, voidCloseId: null }, orderBy: { voidedAt: 'asc' }, select: expenseSelect }),
    ]);
    const opening = last?.carried ?? 0;
    const live = <T extends { voidedAt: Date | null }>(r: T) => !r.voidedAt;
    const cashIn = receipts.filter((r) => live(r) && r.method === 'CASH').reduce((a, r) => a + r.amount, 0);
    const digitalIn = receipts.filter((r) => live(r) && r.method !== 'CASH').reduce((a, r) => a + r.amount, 0);
    const cashOut = expenses.filter(live).reduce((a, e) => a + e.amount, 0);
    const reversals = voidedExpenses.reduce((a, e) => a + e.amount, 0) - voidedReceipts.filter((r) => r.method === 'CASH').reduce((a, r) => a + r.amount, 0);
    return {
      last, opening, cashIn, digitalIn, cashOut, reversals, expected: opening + cashIn - cashOut + reversals,
      receipts, expenses, voidedReceipts, voidedExpenses,
    };
  }

  async drawer(access: CenterAccess, branchId: string) {
    const db = this.prisma.db;
    const branch = await this.branch(db, access, branchId);
    const d = await this.openDrawer(db, branchId);
    const nameOf = await this.names([
      ...d.receipts.map((r) => r.createdById), ...d.expenses.map((e) => e.createdById), ...d.voidedReceipts.map((r) => r.createdById),
      ...d.voidedExpenses.map((e) => e.createdById), d.last?.closedById ?? null,
    ]);
    const receiptLine = (r: DrawerReceiptRow) => ({
      id: r.id, code: receiptCode(r.branch.receiptPrefix, r.number), student: r.student, amount: r.amount, method: r.method as PaymentMethod,
      createdAt: r.createdAt, createdBy: nameOf(r.createdById), voided: !!r.voidedAt, voidReason: r.voidReason,
    });
    return {
      branch: { id: branch.id, name: branch.name },
      since: d.last?.closedAt ?? null,
      opening: d.opening, cashIn: d.cashIn, cashOut: d.cashOut, reversals: d.reversals, expected: d.expected, digitalIn: d.digitalIn,
      receipts: d.receipts.map(receiptLine),
      expenses: d.expenses.map((e) => this.presentExpense(e, nameOf)),
      reversalItems: [
        ...d.voidedReceipts.filter((r) => r.method === 'CASH').map((r) => ({ kind: 'RECEIPT' as const, id: r.id, label: receiptCode(r.branch.receiptPrefix, r.number), amount: -r.amount, reason: r.voidReason })),
        ...d.voidedExpenses.map((e) => ({ kind: 'EXPENSE' as const, id: e.id, label: e.description, amount: e.amount, reason: e.voidReason })),
      ],
      lastClose: d.last ? { ...this.presentClose(d.last, nameOf), branchName: branch.name } : null,
    };
  }

  // ─── closing ───────────────────────────────────────────────

  /**
   * Closes the branch drawer: takes in every receipt and drawer expense not yet closed, plus voids of
   * earlier closes' items, against what the cashier counted. Final; the change left carries over.
   */
  async close(access: CenterAccess, userId: string, dto: CloseDrawerDto) {
    const id = await this.prisma.db.$transaction(async (tx) => {
      await this.branch(tx, access, dto.branchId);
      await this.lockBranch(tx, access, dto.branchId);
      const d = await this.openDrawer(tx, dto.branchId);
      if ((d.last?.id ?? null) !== dto.lastCloseId || d.expected !== dto.expected) throw Errors.drawerChanged({ expected: d.expected, lastCloseId: d.last?.id ?? null });
      const difference = dto.counted - d.expected;
      const reason = dto.differenceReason?.trim() || null;
      const fields: Record<string, string[]> = {};
      if (difference !== 0 && (!reason || reason.length < 3)) fields.differenceReason = ['required'];
      if (dto.handedOver > dto.counted) fields.handedOver = ['exceedsCounted'];
      if (Object.keys(fields).length) throw Errors.validation({ fields });

      const now = new Date();
      const close = await tx.drawerClose.create({
        data: {
          centerId: access.centerId, branchId: dto.branchId, number: (d.last?.number ?? 0) + 1, openedAt: d.last?.closedAt ?? null, closedAt: now, closedById: userId,
          opening: d.opening, cashIn: d.cashIn, cashOut: d.cashOut, reversals: d.reversals, expected: d.expected,
          counted: dto.counted, difference, differenceReason: difference !== 0 ? reason : null, handedOver: dto.handedOver, carried: dto.counted - dto.handedOver,
          digitalIn: d.digitalIn, receiptCount: d.receipts.length, expenseCount: d.expenses.length, note: dto.note?.trim() || null,
        },
      });
      const ids = (rows: { id: string }[]) => rows.map((r) => r.id);
      const voidedIn = <T extends { id: string; voidedAt: Date | null }>(rows: T[]) => ids(rows.filter((r) => r.voidedAt));
      // Taken in by this close; voided before it, so their void is settled here too.
      if (d.receipts.length) await tx.receipt.updateMany({ where: { id: { in: ids(d.receipts) }, drawerCloseId: null }, data: { drawerCloseId: close.id } });
      if (voidedIn(d.receipts).length) await tx.receipt.updateMany({ where: { id: { in: voidedIn(d.receipts) } }, data: { voidCloseId: close.id } });
      if (d.expenses.length) await tx.expense.updateMany({ where: { id: { in: ids(d.expenses) }, drawerCloseId: null }, data: { drawerCloseId: close.id } });
      if (voidedIn(d.expenses).length) await tx.expense.updateMany({ where: { id: { in: voidedIn(d.expenses) } }, data: { voidCloseId: close.id } });
      // Voids of earlier closes' items (reversing entries).
      if (d.voidedReceipts.length) await tx.receipt.updateMany({ where: { id: { in: ids(d.voidedReceipts) }, voidCloseId: null }, data: { voidCloseId: close.id } });
      if (d.voidedExpenses.length) await tx.expense.updateMany({ where: { id: { in: ids(d.voidedExpenses) }, voidCloseId: null }, data: { voidCloseId: close.id } });
      await this.audit.log(tx, { action: 'drawer.close', entity: 'DrawerClose', entityId: close.id, after: close });
      return close.id;
    });
    return this.closeDetail(access, id);
  }

  private presentClose(c: Prisma.DrawerCloseGetPayload<object>, nameOf: (id: string | null) => string | null) {
    return {
      id: c.id, branchId: c.branchId, number: c.number, openedAt: c.openedAt, closedAt: c.closedAt, closedById: c.closedById, closedBy: nameOf(c.closedById),
      opening: c.opening, cashIn: c.cashIn, cashOut: c.cashOut, reversals: c.reversals, expected: c.expected, counted: c.counted,
      difference: c.difference, differenceReason: c.differenceReason, handedOver: c.handedOver, carried: c.carried, digitalIn: c.digitalIn,
      receiptCount: c.receiptCount, expenseCount: c.expenseCount, note: c.note,
    };
  }

  async closes(access: CenterAccess, q: ClosesQuery) {
    const { timezone, today } = await this.center(access.centerId);
    const to = q.to ?? today;
    const from = q.from ?? addDays(to, -30);
    if (!isDay(from) || !isDay(to) || to < from) throw Errors.validation({ fields: { to: ['range'] } });
    if (addDays(from, MAX_RANGE_DAYS) < to) throw Errors.validation({ fields: { to: ['tooLong'] }, max: MAX_RANGE_DAYS });
    if (q.branchId && !canSeeBranch(access, q.branchId)) throw Errors.notFound();
    const rows = await this.prisma.db.drawerClose.findMany({
      where: { closedAt: { gte: dayBounds(from, timezone).start, lt: dayBounds(to, timezone).end }, ...branchScope(access), ...(q.branchId ? { branchId: q.branchId } : {}) },
      orderBy: { closedAt: 'desc' }, take: 500, include: { branch: { select: { name: true } } },
    });
    const nameOf = await this.names(rows.map((r) => r.closedById));
    return {
      from, to,
      items: rows.map((r) => ({ ...this.presentClose(r, nameOf), branchName: r.branch.name })),
      totals: {
        count: rows.length,
        handedOver: rows.reduce((a, r) => a + r.handedOver, 0),
        shortage: rows.reduce((a, r) => a + Math.min(0, r.difference), 0),
        excess: rows.reduce((a, r) => a + Math.max(0, r.difference), 0),
      },
    };
  }

  /** One close with everything it took in (for the report). */
  async closeDetail(access: CenterAccess, id: string) {
    const db = this.prisma.db;
    const c = await db.drawerClose.findFirst({
      where: { id, ...branchScope(access) },
      include: {
        branch: { select: { name: true } },
        receipts: { orderBy: { createdAt: 'asc' }, select: drawerReceiptSelect },
        expenses: { orderBy: { createdAt: 'asc' }, select: expenseSelect },
        voidedReceipts: { where: { NOT: { drawerCloseId: id } }, orderBy: { voidedAt: 'asc' }, select: drawerReceiptSelect },
        voidedExpenses: { where: { NOT: { drawerCloseId: id } }, orderBy: { voidedAt: 'asc' }, select: expenseSelect },
      },
    });
    if (!c) throw Errors.notFound();
    const nameOf = await this.names([c.closedById, ...c.receipts.map((r) => r.createdById), ...c.expenses.map((e) => e.createdById)]);
    return {
      ...this.presentClose(c, nameOf), branchName: c.branch.name,
      receipts: c.receipts.map((r) => ({
        id: r.id, code: receiptCode(r.branch.receiptPrefix, r.number), student: r.student, amount: r.amount, method: r.method,
        createdAt: r.createdAt, createdBy: nameOf(r.createdById), voided: !!r.voidedAt, voidReason: r.voidReason,
      })),
      expenses: c.expenses.map((e) => this.presentExpense(e, nameOf)),
      reversalItems: [
        ...c.voidedReceipts.filter((r) => r.method === 'CASH').map((r) => ({ kind: 'RECEIPT' as const, id: r.id, label: receiptCode(r.branch.receiptPrefix, r.number), amount: -r.amount, reason: r.voidReason })),
        ...c.voidedExpenses.map((e) => ({ kind: 'EXPENSE' as const, id: e.id, label: e.description, amount: e.amount, reason: e.voidReason })),
      ],
    };
  }

  // ─── expenses ──────────────────────────────────────────────

  private presentExpense(e: ExpenseRow, nameOf: (id: string | null) => string | null) {
    return {
      id: e.id, branchId: e.branchId, branchName: e.branch.name, category: e.category as ExpenseCategory, amount: e.amount, method: e.method as PaymentMethod,
      reference: e.reference, description: e.description, spentOn: asDay(e.spentOn), fromDrawer: e.fromDrawer, closed: e.drawerCloseId !== null,
      createdAt: e.createdAt, createdById: e.createdById, createdBy: nameOf(e.createdById),
      voided: e.voidedAt !== null, voidedAt: e.voidedAt, voidedBy: nameOf(e.voidedById), voidReason: e.voidReason,
    };
  }

  /**
   * Records an expense. The desk: cash out of today's drawer only. The owner and the accountant: any
   * method, back to EXPENSE_BACKDATE_DAYS; from the drawer only today. A drawer can't go below zero.
   */
  async createExpense(access: CenterAccess, userId: string, dto: CreateExpenseDto) {
    const { today } = await this.center(access.centerId);
    const spentOn = dto.spentOn ?? today;
    if (!privileged(access) && (!dto.fromDrawer || spentOn !== today)) throw Errors.expenseNotAllowed();
    const fields: Record<string, string[]> = {};
    if (spentOn > today) fields.spentOn = ['future'];
    else if (spentOn < addDays(today, -EXPENSE_BACKDATE_DAYS)) fields.spentOn = ['tooOld'];
    if (dto.fromDrawer && dto.method !== 'CASH') fields.method = ['cashOnly'];
    if (dto.fromDrawer && spentOn !== today) fields.spentOn = ['drawerToday'];
    if (dto.method !== 'CASH' && (dto.reference?.trim().length ?? 0) < 3) fields.reference = ['required'];
    if (Object.keys(fields).length) throw Errors.validation({ fields });

    const id = await this.prisma.db.$transaction(async (tx) => {
      const branch = await this.branch(tx, access, dto.branchId);
      if (!branch.active) throw Errors.validation({ fields: { branchId: ['inactive'] } });
      if (dto.fromDrawer) {
        await this.lockBranch(tx, access, dto.branchId);
        const d = await this.openDrawer(tx, dto.branchId);
        if (dto.amount > d.expected) throw Errors.drawerInsufficient({ available: Math.max(0, d.expected) });
      }
      const e = await tx.expense.create({
        data: {
          centerId: access.centerId, branchId: dto.branchId, category: dto.category, amount: dto.amount, method: dto.method,
          reference: dto.method === 'CASH' ? null : dto.reference!.trim(), description: dto.description.trim(), spentOn: asDate(spentOn),
          fromDrawer: dto.fromDrawer, createdById: userId,
        },
      });
      await this.audit.log(tx, { action: 'expense.create', entity: 'Expense', entityId: e.id, after: e });
      return e.id;
    });
    return this.expense(access, id);
  }

  async expense(access: CenterAccess, id: string) {
    const e = await this.prisma.db.expense.findFirst({ where: { id, ...branchScope(access) }, select: expenseSelect });
    if (!e) throw Errors.notFound();
    return this.presentExpense(e, await this.names([e.createdById, e.voidedById]));
  }

  async expenses(access: CenterAccess, q: ListExpensesQuery) {
    const { today } = await this.center(access.centerId);
    const from = q.from ?? `${today.slice(0, 7)}-01`;
    const to = q.to ?? today;
    if (!isDay(from) || !isDay(to) || to < from) throw Errors.validation({ fields: { to: ['range'] } });
    if (addDays(from, MAX_RANGE_DAYS) < to) throw Errors.validation({ fields: { to: ['tooLong'] }, max: MAX_RANGE_DAYS });
    if (q.branchId && !canSeeBranch(access, q.branchId)) throw Errors.notFound();
    const rows = await this.prisma.db.expense.findMany({
      where: {
        spentOn: { gte: asDate(from), lte: asDate(to) }, ...branchScope(access),
        ...(q.branchId ? { branchId: q.branchId } : {}), ...(q.category ? { category: q.category } : {}),
        ...(q.status === 'valid' ? { voidedAt: null } : q.status === 'void' ? { voidedAt: { not: null } } : {}),
      },
      orderBy: [{ spentOn: 'desc' }, { createdAt: 'desc' }], take: 1000, select: expenseSelect,
    });
    const nameOf = await this.names(rows.flatMap((r) => [r.createdById, r.voidedById]));
    const valid = rows.filter((r) => !r.voidedAt);
    const byCategory = {} as Record<ExpenseCategory, number>;
    for (const r of valid) byCategory[r.category as ExpenseCategory] = (byCategory[r.category as ExpenseCategory] ?? 0) + r.amount;
    return {
      from, to, today,
      items: rows.map((r) => this.presentExpense(r, nameOf)),
      totals: { count: valid.length, amount: valid.reduce((a, r) => a + r.amount, 0), fromDrawer: valid.filter((r) => r.fromDrawer).reduce((a, r) => a + r.amount, 0), byCategory, voided: rows.length - valid.length },
      truncated: rows.length === 1000,
    };
  }

  /**
   * Voids an expense. The owner and the accountant any time (a drawer expense already closed comes back
   * into the next close as a reversing entry); the desk its own, the same day, before the drawer closes.
   */
  async voidExpense(access: CenterAccess, userId: string, id: string, reason: string) {
    const { timezone, today } = await this.center(access.centerId);
    await this.prisma.db.$transaction(async (tx) => {
      // TENANT-SAFE: locks one expense row of the caller's own center (no double void).
      await tx.$queryRaw`SELECT 1 FROM "Expense" WHERE "id" = ${id}::uuid AND "centerId" = ${access.centerId}::uuid FOR UPDATE`;
      const before = await tx.expense.findFirst({ where: { id, ...branchScope(access) }, select: { id: true, amount: true, createdById: true, createdAt: true, voidedAt: true, drawerCloseId: true } });
      if (!before) throw Errors.notFound();
      if (before.voidedAt) throw Errors.expenseAlreadyVoided();
      if (!privileged(access) && (before.createdById !== userId || dayIn(before.createdAt, timezone) !== today || before.drawerCloseId)) throw Errors.expenseNotAllowed();
      const after = await tx.expense.update({
        where: { id }, data: { voidedAt: new Date(), voidedById: userId, voidReason: reason.trim() },
        select: { id: true, amount: true, voidedAt: true, voidedById: true, voidReason: true },
      });
      await this.audit.log(tx, { action: 'expense.void', entity: 'Expense', entityId: id, before, after });
    });
    return this.expense(access, id);
  }
}
