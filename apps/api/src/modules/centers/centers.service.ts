import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { withoutTenant } from '../../common/tenancy/tenant-context';
import type { CenterAccess } from '../../common/auth/auth-context';
import { AuditService } from '../../common/audit/audit.service';
import { normalizeName } from '../../common/errors/errors';
import type { UpdateCenterDto } from './centers.dto';

const centerSelect = { id: true, name: true, slug: true, timezone: true, defaultLocale: true, numeralSystem: true, plan: true, absenceNoticeDelayMin: true } as const;

@Injectable()
export class CentersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** The current center (from the verified membership) and the branches this member can see. */
  async current(access: CenterAccess) {
    // Center is a global model: read it by the id the guard verified.
    const center = await withoutTenant(() =>
      this.prisma.db.center.findUniqueOrThrow({
        where: { id: access.centerId },
        select: centerSelect,
      }),
    );
    const branches = await this.prisma.db.branch.findMany({
      where: { active: true, ...(access.branchIds ? { id: { in: access.branchIds } } : {}) },
      select: { id: true, name: true },
      orderBy: { createdAt: 'asc' },
    });
    // Decision #9: the UI hides the branch picker while the center has a single branch.
    return { ...center, branches, multiBranch: branches.length > 1, roles: access.roles };
  }

  /** Owner-editable center settings. Slug, plan and timezone are managed by the platform. */
  async update(access: CenterAccess, dto: UpdateCenterDto) {
    return this.prisma.db.$transaction(async (tx) => {
      // Center is a global model: read and write exactly the center the guard verified.
      const before = await withoutTenant(() => tx.center.findUniqueOrThrow({ where: { id: access.centerId }, select: centerSelect }));
      const after = await withoutTenant(() =>
        tx.center.update({
          where: { id: access.centerId },
          data: {
            ...(dto.name !== undefined ? { name: normalizeName(dto.name) } : {}),
            ...(dto.defaultLocale !== undefined ? { defaultLocale: dto.defaultLocale } : {}),
            ...(dto.numeralSystem !== undefined ? { numeralSystem: dto.numeralSystem } : {}),
            ...(dto.absenceNoticeDelayMin !== undefined ? { absenceNoticeDelayMin: dto.absenceNoticeDelayMin } : {}),
          },
          select: centerSelect,
        }),
      );
      await this.audit.log(tx, { action: 'center.update', entity: 'Center', entityId: access.centerId, before, after });
      return after;
    });
  }
}
