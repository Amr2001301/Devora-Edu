import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  GUEST_STATUSES, attendanceRate, countStatuses, dayBounds, dayIn, editWindow, isDay, weekdayOf,
  type AttendanceStatus,
} from '@devora/shared';
import { AppException, Errors } from '../../common/errors/errors';
import { PrismaService, type TxClient } from '../../common/prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.service';
import { branchScope } from '../../common/auth/branch-scope';
import type { CenterAccess } from '../../common/auth/auth-context';
import { teacherOnly } from '../groups/groups.service';
import { NotificationsService } from '../notifications/notifications.service';
import { BillingService } from '../billing/billing.service';
import type { DayQuery, HistoryQuery, MarkByCodeDto, MarkDto, SaveSessionDto, SessionQuery } from './attendance.dto';

/** Groups a member may take attendance for: a teacher their own, others by branch. */
function groupScope(access: CenterAccess): Prisma.GroupWhereInput {
  return teacherOnly(access) ? { teacherId: access.membershipId } : branchScope(access);
}

const asDate = (day: string) => new Date(`${day}T00:00:00Z`);
const asDay = (d: Date) => d.toISOString().slice(0, 10);

const groupSelect = {
  id: true, name: true, subject: true, grade: true, active: true, branchId: true, feeType: true, feeAmount: true, installments: true,
  branch: { select: { name: true } },
  teacher: { select: { user: { select: { name: true } } } },
} satisfies Prisma.GroupSelect;

/**
 * Attendance per group meeting ("session" = a weekly slot on a day). Rows are created on first save.
 * Absences of today queue a guardian notice after the center's delay; correcting the mark cancels it.
 */
@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly billing: BillingService,
  ) {}

  private async center(centerId: string) {
    // Center is a global model: only the guard-verified center's settings are read.
    const c = await this.prisma.db.center.findUniqueOrThrow({ where: { id: centerId }, select: { timezone: true, absenceNoticeDelayMin: true } });
    return { ...c, today: dayIn(new Date(), c.timezone) };
  }

  private window(access: CenterAccess, date: string, today: string) {
    return editWindow(date, today, access.roles.includes('OWNER'));
  }

  /** Meetings of one day: every active group's slot on that weekday, plus meetings already held. */
  async day(access: CenterAccess, query: DayQuery) {
    const { timezone, today } = await this.center(access.centerId);
    const date = query.date ?? today;
    if (!isDay(date)) throw Errors.validation({ fields: { date: ['isDay'] } });
    const weekday = weekdayOf(date);
    const groups = await this.prisma.db.group.findMany({
      where: {
        AND: [
          groupScope(access),
          query.branchId ? { branchId: query.branchId } : {},
          { OR: [{ active: true, slots: { some: { weekday } } }, { sessions: { some: { date: asDate(date) } } }] },
        ],
      },
      select: {
        ...groupSelect,
        slots: { where: { weekday }, select: { startMin: true, endMin: true, room: { select: { name: true } } } },
        sessions: { where: { date: asDate(date) }, select: { id: true, startMin: true, endMin: true, room: { select: { name: true } }, attendance: { select: { status: true, guest: true } } } },
        _count: { select: { enrollments: { where: { active: true } } } },
      },
    });

    const sessions = groups.flatMap((g) => {
      const base = {
        groupId: g.id, groupName: g.name, subject: g.subject, grade: g.grade, active: g.active,
        branchId: g.branchId, branchName: g.branch.name, teacherName: g.teacher.user.name, enrolled: g._count.enrollments,
      };
      const held = new Map(g.sessions.map((s) => [s.startMin, s]));
      const planned = g.active ? g.slots.filter((s) => !held.has(s.startMin)) : [];
      return [
        ...planned.map((s) => ({ ...base, startMin: s.startMin, endMin: s.endMin, roomName: s.room.name, sessionId: null, counts: null })),
        ...g.sessions.map((s) => {
          const members = s.attendance.filter((a) => !a.guest);
          const counts = countStatuses(s.attendance.map((a) => a.status));
          counts.unmarked = Math.max(0, base.enrolled - members.length);
          return { ...base, startMin: s.startMin, endMin: s.endMin, roomName: s.room.name, sessionId: s.id, counts };
        }),
      ];
    }).sort((a, b) => a.startMin - b.startMin || a.groupName.localeCompare(b.groupName, 'ar'));

    const window = this.window(access, date, today);
    return { date, weekday, isToday: date === today, editable: window === 'open', timezone, sessions };
  }

  /** The roster of one meeting with each student's mark and absence-notice state. */
  async session(access: CenterAccess, q: SessionQuery) {
    const { timezone, today } = await this.center(access.centerId);
    return this.roster(this.prisma.db, access, q, timezone, today);
  }

  private async roster(db: TxClient | PrismaService['db'], access: CenterAccess, q: SessionQuery, timezone: string, today: string) {
    if (!isDay(q.date)) throw Errors.validation({ fields: { date: ['isDay'] } });
    const { group, slot, session } = await this.meeting(db, access, q);
    const enrolled = await this.enrolledOn(db, group.id, q.date, timezone);
    const marks = session?.attendance ?? [];
    const markOf = new Map(marks.map((m) => [m.studentId, m]));
    const people = new Map<string, { id: string; code: number; name: string; grade: string; active: boolean }>();
    for (const s of enrolled) people.set(s.id, s);
    for (const m of marks) if (!people.has(m.studentId)) people.set(m.studentId, m.student);

    const students = [...people.values()]
      .map((s) => {
        const m = markOf.get(s.id);
        const notice = m?.notifications[0];
        return {
          ...s,
          enrolled: enrolled.some((e) => e.id === s.id),
          guest: m?.guest ?? false,
          status: (m?.status ?? null) as AttendanceStatus | null,
          markedAt: m?.markedAt ?? null,
          notice: notice ? { status: notice.status, sendAfter: notice.sendAfter, sentAt: notice.sentAt } : null,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    const window = this.window(access, q.date, today);
    const counts = countStatuses(students.map((s) => s.status));
    return {
      group: { id: group.id, name: group.name, subject: group.subject, grade: group.grade, active: group.active, branchName: group.branch.name, teacherName: group.teacher.user.name },
      date: q.date, weekday: weekdayOf(q.date), startMin: q.startMin,
      endMin: session?.endMin ?? slot!.endMin, roomName: session?.room.name ?? slot!.room.name,
      sessionId: session?.id ?? null, takenAt: session?.createdAt ?? null,
      isToday: q.date === today, editable: window === 'open', lockReason: window === 'open' ? null : window, timezone,
      counts, rate: attendanceRate(counts), students,
    };
  }

  /** The group (in scope), its slot on that day and the held session, if any. A meeting that never existed is 404. */
  private async meeting(db: TxClient | PrismaService['db'], access: CenterAccess, q: SessionQuery) {
    const group = await db.group.findFirst({
      where: { id: q.groupId, ...groupScope(access) },
      select: { ...groupSelect, slots: { where: { weekday: weekdayOf(q.date), startMin: q.startMin }, select: { endMin: true, roomId: true, room: { select: { name: true } } } } },
    });
    if (!group) throw Errors.notFound();
    const session = await db.classSession.findUnique({
      where: { groupId_date_startMin: { groupId: group.id, date: asDate(q.date), startMin: q.startMin } },
      select: {
        id: true, endMin: true, createdAt: true, room: { select: { name: true } },
        attendance: {
          select: {
            id: true, studentId: true, status: true, guest: true, markedAt: true,
            student: { select: { id: true, code: true, name: true, grade: true, active: true } },
            notifications: { where: { kind: 'ABSENCE' }, select: { status: true, sendAfter: true, sentAt: true } },
          },
        },
      },
    });
    const slot = group.slots[0];
    if (!session && (!slot || !group.active)) throw Errors.notFound();
    return { group, slot, session };
  }

  /** Students enrolled at any time during that center-time day. */
  private async enrolledOn(db: TxClient | PrismaService['db'], groupId: string, date: string, timezone: string) {
    const { start, end } = dayBounds(date, timezone);
    const rows = await db.enrollment.findMany({
      where: { groupId, joinedAt: { lt: end }, OR: [{ active: true }, { leftAt: { gte: start } }] },
      select: { student: { select: { id: true, code: true, name: true, grade: true, active: true } } },
    });
    return rows.map((r) => r.student);
  }

  /** Saves marks (all at once or a few). Same day for everyone; the owner may also correct the last 30 days. */
  async save(access: CenterAccess, userId: string, dto: SaveSessionDto) {
    const { timezone, today, absenceNoticeDelayMin } = await this.center(access.centerId);
    if (!isDay(dto.date)) throw Errors.validation({ fields: { date: ['isDay'] } });
    const window = this.window(access, dto.date, today);
    if (window !== 'open') throw Errors.attendanceLocked({ reason: window });
    const ids = new Set<string>();
    for (const m of dto.marks) {
      if (ids.has(m.studentId)) throw Errors.validation({ fields: { marks: ['duplicate'] } });
      ids.add(m.studentId);
    }

    return this.prisma.db.$transaction(async (tx) => {
      // TENANT-SAFE: locks one group row of the caller's own center, so two desks saving the same meeting are serialized.
      await tx.$queryRaw`SELECT 1 FROM "Group" WHERE "id" = ${dto.groupId}::uuid AND "centerId" = ${access.centerId}::uuid FOR UPDATE`;
      const { group, slot, session: held } = await this.meeting(tx, access, dto);
      const enrolledRows = await this.enrolledOn(tx, group.id, dto.date, timezone);
      const enrolled = new Set(enrolledRows.map((s) => s.id));
      const students = await tx.student.findMany({ where: { id: { in: [...ids] } }, select: { id: true, active: true } });
      if (students.length !== ids.size) throw Errors.notFound();
      const activeOf = new Map(students.map((s) => [s.id, s.active]));

      const outsiders = dto.marks.filter((m) => !enrolled.has(m.studentId) && !m.guest).map((m) => m.studentId);
      if (outsiders.length) throw Errors.notInGroup({ studentIds: outsiders });
      for (const m of dto.marks) {
        if (enrolled.has(m.studentId)) continue;
        if (!GUEST_STATUSES.includes(m.status)) throw Errors.validation({ fields: { marks: ['guestStatus'] } });
        if (!activeOf.get(m.studentId)) throw Errors.studentInactive();
      }

      const session = held ?? await tx.classSession.create({
        data: { centerId: access.centerId, groupId: group.id, date: asDate(dto.date), startMin: dto.startMin, endMin: slot!.endMin, roomId: slot!.roomId, takenById: userId },
        select: { id: true, attendance: { select: { id: true, studentId: true, status: true, guest: true } } },
      });
      const before = new Map(session.attendance.map((a) => [a.studentId, a]));
      const changes = await this.applyMarks(tx, access.centerId, userId, session.id, dto.marks, enrolled, before, {
        notify: dto.date === today, sendAfter: new Date(Date.now() + absenceNoticeDelayMin * 60_000),
      });
      // Per-session fee: every active enrolled student and every marked guest owes it, unless EXCUSED (decision 30).
      const marks = await tx.attendance.findMany({ where: { sessionId: session.id }, select: { studentId: true, status: true } });
      const status = new Map(marks.map((m) => [m.studentId, m.status]));
      const owing = new Set([...enrolledRows.filter((s) => s.active).map((s) => s.id), ...status.keys()]);
      await this.billing.onSession(tx, access.centerId, group, { id: session.id, date: dto.date }, [...owing].map((studentId) => ({ studentId, status: status.get(studentId) ?? null })));
      if (changes.length) {
        await this.audit.log(tx, {
          action: 'attendance.save', entity: 'ClassSession', entityId: session.id,
          before: { date: dto.date, marks: Object.fromEntries(changes.map((c) => [c.studentId, c.before])) },
          after: { date: dto.date, marks: Object.fromEntries(changes.map((c) => [c.studentId, c.after])) },
        });
      }
      return this.roster(tx, access, dto, timezone, today);
    });
  }

  private async applyMarks(
    tx: TxClient, centerId: string, userId: string, sessionId: string, marks: MarkDto[], enrolled: Set<string>,
    before: Map<string, { id: string; status: AttendanceStatus; guest: boolean }>, opts: { notify: boolean; sendAfter: Date },
  ) {
    const changes: { studentId: string; before: AttendanceStatus | null; after: AttendanceStatus }[] = [];
    for (const m of marks) {
      const guest = !enrolled.has(m.studentId);
      const prev = before.get(m.studentId);
      if (prev && prev.status === m.status && prev.guest === guest) continue;
      const row = prev
        ? await tx.attendance.update({ where: { id: prev.id }, data: { status: m.status, guest, markedById: userId, markedAt: new Date() }, select: { id: true } })
        : await tx.attendance.create({ data: { centerId, sessionId, studentId: m.studentId, status: m.status, guest, markedById: userId }, select: { id: true } });
      if (m.status === 'ABSENT' && prev?.status !== 'ABSENT' && opts.notify) {
        await this.notifications.queueAbsence(tx, { centerId, attendanceId: row.id, studentId: m.studentId, sendAfter: opts.sendAfter });
      } else if (prev?.status === 'ABSENT' && m.status !== 'ABSENT') {
        await this.notifications.cancelAbsence(tx, row.id);
      }
      changes.push({ studentId: m.studentId, before: prev?.status ?? null, after: m.status });
    }
    return changes;
  }

  /** Code + Enter. A student outside the group is refused with their name, so the desk can choose "guest". */
  async markByCode(access: CenterAccess, userId: string, dto: MarkByCodeDto) {
    const student = await this.prisma.db.student.findFirst({ where: { code: dto.code }, select: { id: true, code: true, name: true, grade: true, active: true } });
    if (!student) throw Errors.notFound({ fields: { code: ['unknown'] } });
    const status = dto.status ?? 'PRESENT';
    try {
      const roster = await this.save(access, userId, { ...dto, marks: [{ studentId: student.id, status, guest: dto.guest }] });
      return { student, roster };
    } catch (e) {
      if (e instanceof AppException && e.code === 'NOT_IN_GROUP') throw Errors.notInGroup({ student });
      throw e;
    }
  }

  /** One student's month: every meeting they were marked in, with counts and the attendance rate. */
  async studentMonth(access: CenterAccess, studentId: string, query: HistoryQuery) {
    const { today } = await this.center(access.centerId);
    const student = await this.prisma.db.student.findFirst({ where: { id: studentId, ...branchScope(access) }, select: { id: true } });
    if (!student) throw Errors.notFound();
    const month = query.month ?? today.slice(0, 7);
    const first = `${month}-01`;
    const [y, m] = month.split('-').map(Number) as [number, number];
    const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
    const rows = await this.prisma.db.attendance.findMany({
      where: { studentId, session: { date: { gte: asDate(first), lt: asDate(next) } } },
      select: {
        status: true, guest: true,
        session: { select: { date: true, startMin: true, endMin: true, group: { select: { id: true, name: true, subject: true } } } },
      },
    });
    const records = rows
      .map((r) => ({
        date: asDay(r.session.date), startMin: r.session.startMin, endMin: r.session.endMin,
        groupId: r.session.group.id, groupName: r.session.group.name, subject: r.session.group.subject, status: r.status, guest: r.guest,
      }))
      .sort((a, b) => b.date.localeCompare(a.date) || b.startMin - a.startMin);
    const counts = countStatuses(records.map((r) => r.status));
    return { month, counts, rate: attendanceRate(counts), records };
  }
}
