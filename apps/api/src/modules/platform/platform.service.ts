import { Injectable } from '@nestjs/common';
import { Errors } from '../../common/errors/errors';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.service';
import { withTenant, withoutTenant } from '../../common/tenancy/tenant-context';
import { generateTemporaryPassword, hashPassword } from '../../common/auth/password';
import { normalizePhone } from '../../common/auth/identifier';
import type { CreateCenterDto } from './platform.dto';

/**
 * Devora platform administration (center signup, suspension, user kill switch).
 * Runs outside any tenant (withoutTenant) and filters explicitly; writes into a new
 * center run inside withTenant(newCenterId).
 */
@Injectable()
export class PlatformService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async createCenter(dto: CreateCenterDto) {
    const email = dto.ownerEmail?.trim().toLowerCase() || null;
    const phone = dto.ownerPhone ? normalizePhone(dto.ownerPhone) : null;
    if (dto.ownerPhone && !phone) throw Errors.validation({ fields: { ownerPhone: ['isPhone'] } });
    if (!email && !phone) throw Errors.validation({ fields: { ownerEmail: ['emailOrPhoneRequired'] } });

    const existing = await withoutTenant(() =>
      this.prisma.db.user.findFirst({ where: { OR: [...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])] } }),
    );
    const temporaryPassword = existing ? null : generateTemporaryPassword();
    const passwordHash = temporaryPassword ? await hashPassword(temporaryPassword) : null;

    const result = await this.prisma.db.$transaction(async (tx) => {
      const center = await withoutTenant(async () => {
        if (await tx.center.findUnique({ where: { slug: dto.slug } })) throw Errors.conflict({ fields: { slug: ['taken'] } });
        return tx.center.create({ data: { name: dto.name.trim(), slug: dto.slug } });
      });
      const ownerId =
        existing?.id ??
        (await withoutTenant(() =>
          tx.user.create({ data: { name: dto.ownerName.trim(), email, phone, passwordHash: passwordHash!, mustChangePassword: true } }),
        )).id;

      return withTenant(center.id, async () => {
        const branch = await tx.branch.create({
          data: { centerId: center.id, name: dto.branchName?.trim() || 'الفرع الرئيسي' },
        });
        const membership = await tx.membership.create({
          data: { centerId: center.id, userId: ownerId, roles: ['OWNER'], allBranches: true },
        });
        await this.audit.log(tx, {
          action: 'center.create',
          entity: 'Center',
          entityId: center.id,
          after: { center, branchId: branch.id, ownerMembershipId: membership.id },
        });
        return { center, branch, ownerUserId: ownerId };
      });
    });
    return { ...result, temporaryPassword };
  }

  async setUserActive(userId: string, active: boolean) {
    return withoutTenant(async () => {
      const user = await this.prisma.db.user.findUnique({ where: { id: userId } });
      if (!user) throw Errors.notFound();
      if (user.isPlatformAdmin && !active) throw Errors.forbidden();
      await this.prisma.db.$transaction([
        this.prisma.db.user.update({ where: { id: userId }, data: { active } }),
        ...(active ? [] : [this.prisma.db.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } })]),
      ]);
      return { id: userId, active };
    });
  }

  async setCenterActive(centerId: string, active: boolean) {
    return withoutTenant(async () => {
      const center = await this.prisma.db.center.findUnique({ where: { id: centerId } });
      if (!center) throw Errors.notFound();
      await this.prisma.db.center.update({ where: { id: centerId }, data: { active } });
      return { id: centerId, active };
    });
  }
}
