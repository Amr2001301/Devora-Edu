import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { addMonths, dayIn, monthOf, monthStart, splitInstallments, type AttendanceStatus, type FeeType } from '@devora/shared';
import { PrismaService, type TxClient } from '../../common/prisma/prisma.service';
import { withTenant } from '../../common/tenancy/tenant-context';

export const asDate = (day: string) => new Date(`${day}T00:00:00Z`);
export const asDay = (d: Date) => d.toISOString().slice(0, 10);

interface BilledGroup { id: string; branchId: string; feeType: FeeType | null; feeAmount: number; installments: number }

/** Charges with money on them (a line of a receipt that is not void) are history: never cancelled. */
export const unpaid: Prisma.ChargeWhereInput = { lines: { none: { receipt: { voidedAt: null } } } };

/**
 * Turns group fees into charges (decisions 29–31). Everything except the monthly sweep runs inside
 * the caller's transaction, so a charge exists exactly when its enrollment / session does.
 */
@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** The center's own calendar day (Center is a global model: read by the guard-verified id). */
  async today(centerId: string): Promise<string> {
    const c = await this.prisma.db.center.findUniqueOrThrow({ where: { id: centerId }, select: { timezone: true } });
    return dayIn(new Date(), c.timezone);
  }

  /** Joining: the current month in full (MONTHLY), or the whole course as installments (COURSE). */
  async onEnroll(tx: TxClient, centerId: string, g: BilledGroup, studentId: string, today: string): Promise<void> {
    if (g.feeType === 'MONTHLY') {
      await this.ensureMonthly(tx, centerId, g, [studentId], monthOf(today), today);
    } else if (g.feeType === 'COURSE') {
      const parts = splitInstallments(g.feeAmount, g.installments);
      await tx.charge.createMany({
        skipDuplicates: true,
        data: parts.map((amount, i) => ({
          centerId, branchId: g.branchId, studentId, groupId: g.id, kind: 'INSTALLMENT' as const, key: `c:${today}:${i + 1}`,
          installmentNo: i + 1, installmentOf: parts.length, dueDate: asDate(addMonths(today, i)), amount,
        })),
      });
    }
  }

  /** Leaving a group (or the center): what is not due yet and not paid is dropped. Overdue stays owed. */
  async onLeave(tx: TxClient, where: { groupId?: string; studentId: string }, today: string): Promise<number> {
    const r = await tx.charge.updateMany({
      where: { ...where, cancelledAt: null, dueDate: { gt: asDate(today) }, ...unpaid },
      data: { cancelledAt: new Date(), cancelReason: 'LEFT_GROUP' },
    });
    return r.count;
  }

  /**
   * PER_SESSION: everyone on the session's roster owes it (absent included), except EXCUSED; a guest who
   * attended owes it too. Reconciled on every save, so a correction to/from EXCUSED follows.
   */
  async onSession(
    tx: TxClient, centerId: string, g: BilledGroup, session: { id: string; date: string },
    roster: { studentId: string; status: AttendanceStatus | null }[],
  ): Promise<void> {
    if (g.feeType !== 'PER_SESSION') return;
    const key = `s:${session.id}`;
    const excused = roster.filter((r) => r.status === 'EXCUSED').map((r) => r.studentId);
    const owing = roster.filter((r) => r.status !== 'EXCUSED').map((r) => r.studentId);
    if (owing.length) {
      await tx.charge.createMany({
        skipDuplicates: true,
        data: owing.map((studentId) => ({
          centerId, branchId: g.branchId, studentId, groupId: g.id, kind: 'SESSION' as const, key, sessionId: session.id,
          dueDate: asDate(session.date), amount: g.feeAmount,
        })),
      });
      await tx.charge.updateMany({
        where: { groupId: g.id, key, studentId: { in: owing }, cancelReason: 'EXCUSED' },
        data: { cancelledAt: null, cancelReason: null },
      });
    }
    if (excused.length) {
      await tx.charge.updateMany({
        where: { groupId: g.id, key, studentId: { in: excused }, cancelledAt: null, ...unpaid },
        data: { cancelledAt: new Date(), cancelReason: 'EXCUSED' },
      });
    }
  }

  private async ensureMonthly(tx: TxClient, centerId: string, g: BilledGroup, studentIds: string[], month: string, dueDay: string) {
    if (!studentIds.length) return 0;
    const r = await tx.charge.createMany({
      skipDuplicates: true,
      data: studentIds.map((studentId) => ({
        centerId, branchId: g.branchId, studentId, groupId: g.id, kind: 'MONTHLY' as const, key: `m:${month}`, period: month,
        dueDate: asDate(dueDay), amount: g.feeAmount,
      })),
    });
    return r.count;
  }

  /**
   * The monthly sweep (a job; idempotent): every active student in an active MONTHLY group owes the
   * center's current month, due on its first day.
   */
  async ensureCurrentMonth(now = new Date()): Promise<number> {
    let created = 0;
    // Center is a global model: only ids and time zones are read here.
    const centers = await this.prisma.db.center.findMany({ where: { active: true }, select: { id: true, timezone: true } });
    for (const c of centers) {
      try {
        const month = monthOf(dayIn(now, c.timezone));
        created += await withTenant(c.id, () => this.prisma.db.$transaction(async (tx) => {
          const groups = await tx.group.findMany({
            where: { active: true, feeType: 'MONTHLY' },
            select: { id: true, branchId: true, feeType: true, feeAmount: true, installments: true, enrollments: { where: { active: true, student: { active: true } }, select: { studentId: true } } },
          });
          let n = 0;
          for (const g of groups) n += await this.ensureMonthly(tx, c.id, g, g.enrollments.map((e) => e.studentId), month, monthStart(month));
          return n;
        }));
      } catch (e) {
        this.logger.error(`monthly charges failed for a center: ${(e as Error).message}`);
      }
    }
    return created;
  }
}
