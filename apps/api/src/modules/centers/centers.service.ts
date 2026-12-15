import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { withoutTenant } from '../../common/tenancy/tenant-context';
import type { CenterAccess } from '../../common/auth/auth-context';

@Injectable()
export class CentersService {
  constructor(private readonly prisma: PrismaService) {}

  /** The current center (from the verified membership) and the branches this member can see. */
  async current(access: CenterAccess) {
    // Center is a global model: read it by the id the guard verified.
    const center = await withoutTenant(() =>
      this.prisma.db.center.findUniqueOrThrow({
        where: { id: access.centerId },
        select: { id: true, name: true, slug: true, timezone: true, defaultLocale: true, numeralSystem: true },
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
}
