import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService, type TxClient } from '../../common/prisma/prisma.service';
import { withTenant } from '../../common/tenancy/tenant-context';
import { absenceMessage } from './absence-message';
import { NOTIFICATION_CHANNEL, type NotificationChannel } from './notification-channel';

export const ABSENCE = 'ABSENCE';
/** Text is written when queued (finance); sent as is. */
export const FEE_REMINDER = 'FEE_REMINDER';
/** Failed sends are retried with backoff (2, 4 minutes) and then left as FAILED. */
export const MAX_ATTEMPTS = 3;

/**
 * Guardian notifications through an outbox: writes queue a row inside the caller's transaction,
 * and `dispatchDue` (a job, once per minute, one instance at a time) sends what is due.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(NOTIFICATION_CHANNEL) private readonly channel: NotificationChannel,
  ) {}

  /** Queue (or re-queue after a correction) the absence notice of one attendance row. */
  async queueAbsence(tx: TxClient, v: { centerId: string; attendanceId: string; studentId: string; sendAfter: Date }): Promise<void> {
    const existing = await tx.notification.findUnique({ where: { attendanceId_kind: { attendanceId: v.attendanceId, kind: ABSENCE } }, select: { id: true, status: true } });
    if (!existing) {
      await tx.notification.create({ data: { centerId: v.centerId, kind: ABSENCE, studentId: v.studentId, attendanceId: v.attendanceId, sendAfter: v.sendAfter } });
    } else if (existing.status === 'CANCELLED') {
      await tx.notification.update({ where: { id: existing.id }, data: { status: 'PENDING', sendAfter: v.sendAfter, attempts: 0, lastError: null } });
    }
    // PENDING stays as queued; SENT or FAILED is history and is not sent twice.
  }

  /** The student is no longer absent: a notice not sent yet is dropped. */
  async cancelAbsence(tx: TxClient, attendanceId: string): Promise<void> {
    await tx.notification.updateMany({ where: { attendanceId, kind: ABSENCE, status: 'PENDING' }, data: { status: 'CANCELLED' } });
  }

  /** Sends every due notice of every active center. Each center's rows are handled inside its own tenant scope. */
  async dispatchDue(now = new Date()): Promise<{ sent: number; failed: number; cancelled: number }> {
    const total = { sent: 0, failed: 0, cancelled: 0 };
    // Center is a global model: only ids and display settings are read here.
    const centers = await this.prisma.db.center.findMany({ where: { active: true }, select: { id: true, name: true, defaultLocale: true } });
    for (const center of centers) {
      try {
        const r = await withTenant(center.id, () => this.dispatchCenter(center, now));
        total.sent += r.sent; total.failed += r.failed; total.cancelled += r.cancelled;
      } catch (e) {
        this.logger.error(`dispatch failed for a center: ${(e as Error).message}`);
      }
    }
    return total;
  }

  private async dispatchCenter(center: { id: string; name: string; defaultLocale: string }, now: Date) {
    const r = { sent: 0, failed: 0, cancelled: 0 };
    const due = await this.prisma.db.notification.findMany({
      where: { status: 'PENDING', sendAfter: { lte: now } },
      orderBy: { sendAfter: 'asc' },
      take: 200,
      select: {
        id: true, kind: true, attempts: true, studentId: true, title: true, body: true,
        attendance: { select: { status: true, session: { select: { date: true, startMin: true, group: { select: { name: true } } } } } },
        student: { select: { name: true, guardians: { where: { primary: true }, select: { guardian: { select: { id: true, name: true, phone: true } } } } } },
      },
    });
    for (const n of due) {
      const pending = { id: n.id, status: 'PENDING' as const };
      const stored = n.kind === FEE_REMINDER && n.title && n.body;
      if (!stored && (n.kind !== ABSENCE || n.attendance?.status !== 'ABSENT')) {
        await this.prisma.db.notification.updateMany({ where: pending, data: { status: 'CANCELLED' } });
        r.cancelled++;
        continue;
      }
      const guardian = n.student.guardians[0]?.guardian;
      if (!guardian) {
        await this.prisma.db.notification.updateMany({ where: pending, data: { status: 'FAILED', lastError: 'NO_RECIPIENT', attempts: { increment: 1 } } });
        r.failed++;
        continue;
      }
      let msg: { title: string; body: string };
      let data: Record<string, string>;
      if (stored) {
        msg = { title: n.title!, body: n.body! };
        data = { kind: FEE_REMINDER, studentId: n.studentId };
      } else {
        const { session } = n.attendance!;
        msg = absenceMessage(center.defaultLocale, { center: center.name, student: n.student.name, group: session.group.name, startMin: session.startMin });
        data = { kind: ABSENCE, studentId: n.studentId, date: session.date.toISOString().slice(0, 10) };
      }
      const res = await this.channel.send({
        centerId: center.id, notificationId: n.id, to: { guardianId: guardian.id, name: guardian.name, phone: guardian.phone }, ...msg, data,
      });
      if (res.ok) {
        await this.prisma.db.notification.updateMany({
          where: pending,
          data: { status: 'SENT', sentAt: now, channel: this.channel.name, guardianId: guardian.id, title: msg.title, body: msg.body, attempts: { increment: 1 } },
        });
        r.sent++;
      } else {
        const attempts = n.attempts + 1;
        await this.prisma.db.notification.updateMany({
          where: pending,
          data: attempts >= MAX_ATTEMPTS
            ? { status: 'FAILED', attempts, lastError: res.error.slice(0, 200), channel: this.channel.name }
            : { attempts, lastError: res.error.slice(0, 200), sendAfter: new Date(now.getTime() + 2 ** attempts * 60_000) },
        });
        if (attempts >= MAX_ATTEMPTS) r.failed++;
      }
    }
    return r;
  }
}
