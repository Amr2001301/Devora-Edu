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
import type { CreateMemberDto } from './members.dto';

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
}
