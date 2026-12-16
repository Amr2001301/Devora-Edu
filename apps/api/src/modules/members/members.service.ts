import { Injectable } from '@nestjs/common';
import { Errors } from '../../common/errors/errors';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.service';
import { withoutTenant } from '../../common/tenancy/tenant-context';
import { generateTemporaryPassword, hashPassword } from '../../common/auth/password';
import { normalizePhone } from '../../common/auth/identifier';
import type { CenterAccess } from '../../common/auth/auth-context';
import { assertWithinLimit, lockCenterPlan } from '../../common/plans/plan-limits';
import type { TxClient } from '../../common/prisma/prisma.service';
import type { CreateMemberDto, UpdateMemberDto } from './members.dto';
import type { CenterRole } from '@prisma/client';

const memberSelect = {
  id: true,
  roles: true,
  active: true,
  allBranches: true,
  createdAt: true,
  branches: { select: { branchId: true } },
  user: { select: { id: true, name: true, email: true, phone: true } },
} as const;

/** Center staff accounts (owner, teachers, staff, accountants). Tenant-scoped by the Prisma extension. */
@Injectable()
export class MembersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list() {
    return this.prisma.db.membership.findMany({ select: memberSelect, orderBy: { createdAt: 'asc' } });
  }

  async create(access: CenterAccess, dto: CreateMemberDto) {
    const email = dto.email?.trim().toLowerCase() || null;
    const phone = dto.phone ? normalizePhone(dto.phone) : null;
    if (dto.phone && !phone) throw Errors.validation({ fields: { phone: ['isPhone'] } });
    if (!email && !phone) throw Errors.validation({ fields: { email: ['emailOrPhoneRequired'] } });
    const allBranches = dto.allBranches ?? true;
    const branchIds = allBranches ? [] : (dto.branchIds ?? []);
    if (!allBranches && branchIds.length === 0) throw Errors.validation({ fields: { branchIds: ['arrayMinSize'] } });
    if (!allBranches && dto.roles.includes('OWNER')) throw Errors.validation({ fields: { allBranches: ['ownerAllBranches'] } });

    // Users are global: look them up explicitly by email/phone (no tenant data involved).
    const existing = await withoutTenant(() =>
      this.prisma.db.user.findFirst({ where: { OR: [...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])] } }),
    );
    const temporaryPassword = existing ? null : generateTemporaryPassword();
    const passwordHash = temporaryPassword ? await hashPassword(temporaryPassword) : null;

    const membership = await this.prisma.db.$transaction(async (tx) => {
      if (dto.roles.includes('TEACHER')) await this.assertTeacherSlot(tx, access.centerId);
      if (branchIds.length) {
        const found = await tx.branch.count({ where: { id: { in: branchIds } } });
        if (found !== branchIds.length) throw Errors.notFound();
      }
      let userId = existing?.id;
      if (!userId) {
        const user = await withoutTenant(() =>
          tx.user.create({ data: { name: dto.name.trim(), email, phone, passwordHash: passwordHash!, mustChangePassword: true } }),
        );
        userId = user.id;
      } else {
        const dup = await tx.membership.findFirst({ where: { userId } });
        if (dup) throw Errors.memberAlreadyExists();
      }
      const created = await tx.membership.create({
        data: { centerId: access.centerId, userId, roles: dto.roles, allBranches },
        select: { id: true },
      });
      if (branchIds.length) {
        await tx.membershipBranch.createMany({
          data: branchIds.map((branchId) => ({ centerId: access.centerId, membershipId: created.id, branchId })),
        });
      }
      const result = await tx.membership.findUniqueOrThrow({ where: { id: created.id }, select: memberSelect });
      await this.audit.log(tx, { action: 'member.create', entity: 'Membership', entityId: created.id, after: result });
      return result;
    });
    // The temporary password is shown once to the owner and never stored in plain text.
    return { member: membership, temporaryPassword };
  }

  async setActive(access: CenterAccess, actorUserId: string, membershipId: string, active: boolean) {
    return this.prisma.db.$transaction(async (tx) => {
      // Serializes member changes of this center: "last owner" and the teacher limit are counts.
      await lockCenterPlan(tx, access.centerId);
      const before = await tx.membership.findUnique({ where: { id: membershipId }, select: memberSelect });
      if (!before) throw Errors.notFound();
      if (!active && before.user.id === actorUserId) throw Errors.cannotDisableSelf();
      if (active && !before.active && before.roles.includes('TEACHER')) await this.assertTeacherSlot(tx, access.centerId);
      if (!active && before.roles.includes('OWNER')) {
        const owners = await tx.membership.count({ where: { active: true, roles: { has: 'OWNER' } } });
        if (owners <= 1) throw Errors.lastOwner();
      }
      const after = await tx.membership.update({ where: { id: membershipId }, data: { active }, select: memberSelect });
      await this.audit.log(tx, {
        action: active ? 'member.activate' : 'member.deactivate',
        entity: 'Membership',
        entityId: membershipId,
        before,
        after,
      });
      return after;
    });
  }

  /** Plan limit on active teachers, checked under the center row lock (same transaction as the write). */
  private async assertTeacherSlot(tx: TxClient, centerId: string): Promise<void> {
    const limits = await lockCenterPlan(tx, centerId);
    if (limits.maxTeachers === null) return;
    assertWithinLimit(await tx.membership.count({ where: { active: true, roles: { has: 'TEACHER' } } }), limits.maxTeachers);
  }

  /** Changes roles and branch scope. Takes effect on the member's next request (roles are re-read). */
  async update(access: CenterAccess, actorUserId: string, membershipId: string, dto: UpdateMemberDto) {
    return this.prisma.db.$transaction(async (tx) => {
      await lockCenterPlan(tx, access.centerId);
      const before = await tx.membership.findUnique({ where: { id: membershipId }, select: memberSelect });
      if (!before) throw Errors.notFound();
      const roles: CenterRole[] = dto.roles ?? before.roles;
      if (before.user.id === actorUserId && !sameRoles(roles, before.roles)) throw Errors.cannotChangeOwnRoles();
      const allBranches = dto.allBranches ?? before.allBranches;
      const branchIds = allBranches ? [] : (dto.branchIds ?? before.branches.map((b) => b.branchId));
      if (!allBranches && branchIds.length === 0) throw Errors.validation({ fields: { branchIds: ['arrayMinSize'] } });
      if (!allBranches && roles.includes('OWNER')) throw Errors.validation({ fields: { allBranches: ['ownerAllBranches'] } });
      if (before.active && before.roles.includes('OWNER') && !roles.includes('OWNER')) {
        const owners = await tx.membership.count({ where: { active: true, roles: { has: 'OWNER' } } });
        if (owners <= 1) throw Errors.lastOwner();
      }
      if (before.active && !before.roles.includes('TEACHER') && roles.includes('TEACHER')) await this.assertTeacherSlot(tx, access.centerId);
      if (branchIds.length) {
        const found = await tx.branch.count({ where: { id: { in: branchIds } } });
        if (found !== branchIds.length) throw Errors.notFound();
      }
      await tx.membership.update({ where: { id: membershipId }, data: { roles, allBranches } });
      await tx.membershipBranch.deleteMany({ where: { membershipId } });
      if (branchIds.length) {
        await tx.membershipBranch.createMany({
          data: branchIds.map((branchId) => ({ centerId: access.centerId, membershipId, branchId })),
        });
      }
      const after = await tx.membership.findUniqueOrThrow({ where: { id: membershipId }, select: memberSelect });
      await this.audit.log(tx, { action: 'member.update', entity: 'Membership', entityId: membershipId, before, after });
      return after;
    });
  }

  /**
   * Issues a new one-time password (shown once to the owner), forces a change at next sign-in and ends
   * the member's sessions. Users are global, so this is refused for anyone who also belongs to another
   * center (or is a platform admin): an owner here must never be able to take over an account used elsewhere.
   */
  async resetPassword(access: CenterAccess, actorUserId: string, membershipId: string) {
    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await hashPassword(temporaryPassword);
    await this.prisma.db.$transaction(async (tx) => {
      const member = await tx.membership.findUnique({ where: { id: membershipId }, select: { id: true, user: { select: { id: true } } } });
      if (!member) throw Errors.notFound();
      const userId = member.user.id;
      if (userId === actorUserId) throw Errors.forbidden(); // own password: use change-password
      await withoutTenant(async () => {
        // Explicit filter by this user; only a count of memberships outside this center.
        const elsewhere = await tx.membership.count({ where: { userId, centerId: { not: access.centerId } } });
        const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { isPlatformAdmin: true } });
        if (elsewhere > 0 || user.isPlatformAdmin) throw Errors.memberInOtherCenter();
        await tx.user.update({
          where: { id: userId },
          data: { passwordHash, mustChangePassword: true, failedLoginCount: 0, lockedUntil: null },
        });
        await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
      });
      // Never log the password or its hash.
      await this.audit.log(tx, { action: 'member.resetPassword', entity: 'Membership', entityId: membershipId, after: { mustChangePassword: true, sessionsEnded: true } });
    });
    return { temporaryPassword };
  }
}

const sameRoles = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((r) => b.includes(r));
