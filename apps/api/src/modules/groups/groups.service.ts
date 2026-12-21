import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { findConflicts, foldArabic, selfOverlaps, validSlot, type BookedSlot, type FeeType } from '@devora/shared';
import { Errors, isUniqueViolation, normalizeName } from '../../common/errors/errors';
import { PrismaService, type TxClient } from '../../common/prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.service';
import { lockCenterPlan } from '../../common/plans/plan-limits';
import { branchScope, canSeeBranch } from '../../common/auth/branch-scope';
import type { CenterAccess } from '../../common/auth/auth-context';
import { BillingService } from '../billing/billing.service';
import type { CreateGroupDto, ListGroupsQuery, SlotDto, UpdateGroupDto } from './groups.dto';

const slotSelect = { id: true, weekday: true, startMin: true, endMin: true, roomId: true, room: { select: { name: true } } } satisfies Prisma.GroupSlotSelect;

const groupSelect = {
  id: true,
  name: true,
  subject: true,
  grade: true,
  capacity: true,
  feeType: true,
  feeAmount: true,
  installments: true,
  active: true,
  branchId: true,
  branch: { select: { name: true } },
  teacherId: true,
  teacher: { select: { user: { select: { name: true } } } },
  createdAt: true,
  slots: { select: slotSelect, orderBy: [{ weekday: 'asc' }, { startMin: 'asc' }] },
  _count: { select: { enrollments: { where: { active: true } } } },
} satisfies Prisma.GroupSelect;

type GroupRow = Prisma.GroupGetPayload<{ select: typeof groupSelect }>;

function present({ branch, teacher, slots, _count, ...g }: GroupRow) {
  return {
    ...g,
    branchName: branch.name,
    teacherName: teacher.user.name,
    slots: slots.map(({ room, ...s }) => ({ ...s, roomName: room.name })),
    enrolled: _count.enrollments,
  };
}

/** Owners and the front desk manage groups; a member who is only a teacher sees their own groups. */
export function teacherOnly(access: CenterAccess): boolean {
  return !access.roles.includes('OWNER') && !access.roles.includes('STAFF');
}

function readScope(access: CenterAccess): Prisma.GroupWhereInput {
  return teacherOnly(access) ? { teacherId: access.membershipId } : branchScope(access);
}

/**
 * Groups and their weekly schedule. Every write locks the center row first, so two requests can
 * never book the same room or teacher at once (check-then-write is serialized per center).
 */
@Injectable()
export class GroupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly billing: BillingService,
  ) {}

  async list(access: CenterAccess, query: ListGroupsQuery) {
    if (query.branchId && !canSeeBranch(access, query.branchId) && !teacherOnly(access)) return [];
    const q = query.q?.trim();
    const rows = await this.prisma.db.group.findMany({
      where: {
        AND: [
          readScope(access),
          query.branchId ? { branchId: query.branchId } : {},
          query.teacherId ? { teacherId: query.teacherId } : {},
          query.grade ? { grade: query.grade } : {},
          query.status === 'active' ? { active: true } : query.status === 'inactive' ? { active: false } : {},
        ],
      },
      select: groupSelect,
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
    });
    // A center has tens of groups, not thousands: the Arabic-forgiving match runs here (no folded column needed).
    const needle = q ? foldArabic(q) : '';
    return rows.filter((g) => !needle || foldArabic(`${g.name} ${g.subject} ${g.teacher.user.name}`).includes(needle)).map(present);
  }

  async get(access: CenterAccess, id: string) {
    const g = await this.prisma.db.group.findFirst({ where: { id, ...readScope(access) }, select: groupSelect });
    if (!g) throw Errors.notFound();
    const enrollments = await this.prisma.db.enrollment.findMany({
      where: { groupId: id, active: true },
      orderBy: { student: { name: 'asc' } },
      select: { joinedAt: true, student: { select: { id: true, code: true, name: true, grade: true, active: true } } },
    });
    return { ...present(g), students: enrollments.map((e) => ({ ...e.student, joinedAt: e.joinedAt })) };
  }

  async create(access: CenterAccess, userId: string, dto: CreateGroupDto) {
    if (!canSeeBranch(access, dto.branchId)) throw Errors.notFound();
    const name = normalizeName(dto.name);
    const id = await this.write(async (tx) => {
      await lockCenterPlan(tx, access.centerId);
      await this.assertBranchActive(tx, dto.branchId);
      await this.assertTeacher(tx, dto.teacherId, dto.branchId);
      await this.assertSlots(tx, access, dto.branchId, dto.teacherId, dto.slots);
      await this.assertNameFree(tx, dto.branchId, name);
      const created = await tx.group.create({
        data: {
          centerId: access.centerId, branchId: dto.branchId, teacherId: dto.teacherId, name, subject: normalizeName(dto.subject),
          grade: dto.grade, capacity: dto.capacity, createdById: userId, ...feeOf(dto, null),
        },
        select: { id: true },
      });
      await tx.groupSlot.createMany({ data: dto.slots.map((s) => ({ centerId: access.centerId, groupId: created.id, ...slotData(s) })) });
      const after = await tx.group.findUniqueOrThrow({ where: { id: created.id }, select: groupSelect });
      await this.audit.log(tx, { action: 'group.create', entity: 'Group', entityId: created.id, after: present(after) });
      return created.id;
    });
    return this.get(access, id);
  }

  async update(access: CenterAccess, id: string, dto: UpdateGroupDto) {
    await this.write(async (tx) => {
      await lockCenterPlan(tx, access.centerId);
      const before = await this.findManaged(tx, access, id);
      const branchId = dto.branchId ?? before.branchId;
      const teacherId = dto.teacherId ?? before.teacherId;
      if (branchId !== before.branchId) {
        if (!canSeeBranch(access, branchId)) throw Errors.notFound();
        // Rooms belong to a branch: a move needs the new branch's rooms.
        if (!dto.slots) throw Errors.validation({ fields: { slots: ['required'] } });
        await this.assertBranchActive(tx, branchId);
      }
      if (teacherId !== before.teacherId || branchId !== before.branchId) await this.assertTeacher(tx, teacherId, branchId);
      const slots = dto.slots ?? before.slots.map((s) => ({ weekday: s.weekday, startMin: s.startMin, endMin: s.endMin, roomId: s.roomId }));
      if (dto.slots || teacherId !== before.teacherId) {
        // A paused group is checked for clashes when it comes back (setActive).
        await this.assertSlots(tx, access, branchId, teacherId, slots, id, before.active);
      }
      const name = dto.name !== undefined ? normalizeName(dto.name) : undefined;
      if (name !== undefined && (name !== before.name || branchId !== before.branchId)) await this.assertNameFree(tx, branchId, name, id);
      else if (branchId !== before.branchId) await this.assertNameFree(tx, branchId, before.name, id);
      if (dto.capacity !== undefined && dto.capacity < before._count.enrollments) {
        throw Errors.validation({ fields: { capacity: ['belowEnrolled'] }, enrolled: before._count.enrollments });
      }
      if (dto.slots) {
        await tx.groupSlot.deleteMany({ where: { groupId: id } });
        await tx.groupSlot.createMany({ data: dto.slots.map((s) => ({ centerId: access.centerId, groupId: id, ...slotData(s) })) });
      }
      const after = await tx.group.update({
        where: { id },
        data: {
          ...(name !== undefined ? { name } : {}),
          ...(dto.subject !== undefined ? { subject: normalizeName(dto.subject) } : {}),
          ...(dto.grade !== undefined ? { grade: dto.grade } : {}),
          ...(dto.capacity !== undefined ? { capacity: dto.capacity } : {}),
          ...(dto.feeType !== undefined || dto.feeAmount !== undefined || dto.installments !== undefined ? feeOf(dto, before) : {}),
          ...(branchId !== before.branchId ? { branchId } : {}),
          ...(teacherId !== before.teacherId ? { teacherId } : {}),
        },
        select: groupSelect,
      });
      await this.audit.log(tx, { action: 'group.update', entity: 'Group', entityId: id, before: present(before), after: present(after) });
    });
    return this.get(access, id);
  }

  async setActive(access: CenterAccess, id: string, active: boolean) {
    await this.write(async (tx) => {
      await lockCenterPlan(tx, access.centerId);
      const before = await this.findManaged(tx, access, id);
      if (before.active === active) return;
      if (active) {
        // Coming back must not double-book a room or teacher that was given away meanwhile.
        await this.assertBranchActive(tx, before.branchId);
        await this.assertTeacher(tx, before.teacherId, before.branchId);
        await this.assertSlots(tx, access, before.branchId, before.teacherId, before.slots.map((s) => ({ weekday: s.weekday, startMin: s.startMin, endMin: s.endMin, roomId: s.roomId })), id);
      }
      const after = await tx.group.update({ where: { id }, data: { active }, select: groupSelect });
      await this.audit.log(tx, { action: active ? 'group.activate' : 'group.deactivate', entity: 'Group', entityId: id, before: present(before), after: present(after) });
    });
    return this.get(access, id);
  }

  // ─── students ──────────────────────────────────────────────

  async enroll(access: CenterAccess, userId: string, groupId: string, studentId: string) {
    await this.write(async (tx) => {
      // Serializes enrollments, so two desks cannot fill the last seat twice.
      await lockCenterPlan(tx, access.centerId);
      const group = await this.findManaged(tx, access, groupId);
      if (!group.active) throw Errors.groupInactive();
      const student = await tx.student.findFirst({ where: { id: studentId, ...branchScope(access) }, select: { id: true, active: true } });
      if (!student) throw Errors.notFound();
      if (!student.active) throw Errors.studentInactive();
      const existing = await tx.enrollment.findUnique({ where: { groupId_studentId: { groupId, studentId } }, select: { id: true, active: true } });
      if (existing?.active) throw Errors.alreadyEnrolled();
      if (group._count.enrollments >= group.capacity) throw Errors.groupFull({ capacity: group.capacity });
      const after = existing
        ? await tx.enrollment.update({ where: { id: existing.id }, data: { active: true, joinedAt: new Date(), leftAt: null, createdById: userId } })
        : await tx.enrollment.create({ data: { centerId: access.centerId, groupId, studentId, createdById: userId } });
      await this.billing.onEnroll(tx, access.centerId, group, studentId, await this.billing.today(access.centerId));
      await this.audit.log(tx, { action: 'group.enroll', entity: 'Group', entityId: groupId, after });
    });
    return this.get(access, groupId);
  }

  /** Leaving keeps the row (history for attendance and billing). */
  async unenroll(access: CenterAccess, groupId: string, studentId: string) {
    await this.write(async (tx) => {
      await lockCenterPlan(tx, access.centerId);
      await this.findManaged(tx, access, groupId);
      const existing = await tx.enrollment.findUnique({ where: { groupId_studentId: { groupId, studentId } } });
      if (!existing?.active) throw Errors.notFound();
      const after = await tx.enrollment.update({ where: { id: existing.id }, data: { active: false, leftAt: new Date() } });
      const cancelled = await this.billing.onLeave(tx, { groupId, studentId }, await this.billing.today(access.centerId));
      await this.audit.log(tx, { action: 'group.unenroll', entity: 'Group', entityId: groupId, before: existing, after: { ...after, cancelledCharges: cancelled } });
    });
    return this.get(access, groupId);
  }

  // ─── rules ─────────────────────────────────────────────────

  private async findManaged(tx: TxClient, access: CenterAccess, id: string) {
    const g = await tx.group.findFirst({ where: { id, ...branchScope(access) }, select: groupSelect });
    if (!g) throw Errors.notFound();
    return g;
  }

  private async assertBranchActive(tx: TxClient, branchId: string) {
    const branch = await tx.branch.findUnique({ where: { id: branchId }, select: { active: true } });
    if (!branch) throw Errors.notFound();
    if (!branch.active) throw Errors.branchInactive();
  }

  /** An active member of this center with the TEACHER role who may work in the branch. */
  private async assertTeacher(tx: TxClient, teacherId: string, branchId: string) {
    const m = await tx.membership.findUnique({
      where: { id: teacherId },
      select: { active: true, roles: true, allBranches: true, branches: { select: { branchId: true } } },
    });
    const ok = m && m.active && m.roles.includes('TEACHER') && (m.allBranches || m.branches.some((b) => b.branchId === branchId));
    if (!ok) throw Errors.validation({ fields: { teacherId: ['invalid'] } });
  }

  /**
   * Valid times, rooms of this branch that are open, no overlap inside the group, and no clash with
   * another active group's room or with the teacher's other groups (in any branch).
   */
  private async assertSlots(
    tx: TxClient, access: CenterAccess, branchId: string, teacherId: string, slots: SlotDto[], selfId: string | null = null, checkClashes = true,
  ) {
    const fields: Record<string, string[]> = {};
    slots.forEach((s, i) => { if (!validSlot(s)) fields[`slots.${i}.time`] = ['invalid']; });
    for (const i of selfOverlaps(slots)) fields[`slots.${i}.time`] = ['overlap'];
    const roomIds = [...new Set(slots.map((s) => s.roomId))];
    const rooms = await tx.room.findMany({ where: { id: { in: roomIds }, branchId, active: true }, select: { id: true } });
    slots.forEach((s, i) => { if (!rooms.some((r) => r.id === s.roomId)) fields[`slots.${i}.roomId`] = ['invalid']; });
    if (Object.keys(fields).length) throw Errors.validation({ fields });
    if (!checkClashes) return;

    const booked = await tx.groupSlot.findMany({
      where: { weekday: { in: [...new Set(slots.map((s) => s.weekday))] }, group: { active: true, ...(selfId ? { id: { not: selfId } } : {}) } },
      select: { weekday: true, startMin: true, endMin: true, roomId: true, group: { select: { id: true, name: true, teacherId: true, branchId: true } } },
    });
    const conflicts = findConflicts(
      { teacherId, slots, selfId: selfId ?? undefined },
      booked.map((b): BookedSlot => ({ ...b, groupId: b.group.id, groupName: b.group.name, teacherId: b.group.teacherId })),
    );
    if (conflicts.length) {
      const visible = new Set(booked.filter((b) => canSeeBranch(access, b.group.branchId)).map((b) => b.group.id));
      // A clash with a group in a branch the member cannot see is reported without that group's identity.
      throw Errors.scheduleConflict({
        conflicts: conflicts.map((c) => (visible.has(c.groupId) ? c : { ...c, groupId: null, groupName: null })),
      });
    }
  }

  private async assertNameFree(tx: TxClient, branchId: string, name: string, exceptId?: string) {
    const clash = await tx.group.findFirst({
      where: { branchId, name: { equals: name, mode: 'insensitive' }, ...(exceptId ? { id: { not: exceptId } } : {}) },
      select: { id: true },
    });
    if (clash) throw Errors.nameTaken({ fields: { name: ['taken'] } });
  }

  private async write<T>(fn: (tx: TxClient) => Promise<T>): Promise<T> {
    try {
      return await this.prisma.db.$transaction(fn);
    } catch (e) {
      if (isUniqueViolation(e)) throw Errors.nameTaken({ fields: { name: ['taken'] } });
      throw e;
    }
  }
}

/**
 * The group's fee after an edit (`before` = current values). No fee type means not billed (amount 0);
 * a fee type needs an amount; installments only apply to a course.
 */
function feeOf(dto: Pick<CreateGroupDto, 'feeType' | 'feeAmount' | 'installments'>, before: { feeType: FeeType | null; feeAmount: number; installments: number } | null) {
  const feeType = dto.feeType !== undefined ? dto.feeType : (before?.feeType ?? null);
  if (!feeType) return { feeType: null, feeAmount: 0, installments: 1 };
  const feeAmount = dto.feeAmount ?? before?.feeAmount ?? 0;
  if (feeAmount <= 0) throw Errors.validation({ fields: { feeAmount: ['required'] } });
  const installments = feeType === 'COURSE' ? (dto.installments ?? before?.installments ?? 1) : 1;
  return { feeType, feeAmount, installments };
}

const slotData = (s: SlotDto) => ({ weekday: s.weekday, startMin: s.startMin, endMin: s.endMin, roomId: s.roomId });

