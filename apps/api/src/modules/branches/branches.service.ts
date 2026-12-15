import { Injectable } from '@nestjs/common';
import { Errors, isUniqueViolation, normalizeName } from '../../common/errors/errors';
import { PrismaService, type TxClient } from '../../common/prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.service';
import { assertWithinLimit, lockCenterPlan } from '../../common/plans/plan-limits';
import { branchScope } from '../../common/auth/branch-scope';
import type { CenterAccess } from '../../common/auth/auth-context';
import type { CreateBranchDto, UpdateBranchDto } from './branches.dto';

const branchSelect = {
  id: true,
  name: true,
  address: true,
  phone: true,
  active: true,
  createdAt: true,
  _count: { select: { rooms: { where: { active: true } } } },
} as const;

type BranchRow = { _count: { rooms: number } } & Record<string, unknown>;
const present = ({ _count, ...b }: BranchRow) => ({ ...b, activeRooms: _count.rooms });

/** Branches of the current center. Tenant-scoped by the Prisma extension; mutations are OWNER-only. */
@Injectable()
export class BranchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** All branches the member can see, active first. Inactive ones are kept so they can be re-activated. */
  async list(access: CenterAccess) {
    const rows = await this.prisma.db.branch.findMany({
      where: branchScope(access, 'id'),
      select: branchSelect,
      orderBy: [{ active: 'desc' }, { createdAt: 'asc' }],
    });
    return rows.map(present);
  }

  async create(access: CenterAccess, dto: CreateBranchDto) {
    const name = normalizeName(dto.name);
    return this.write(async (tx) => {
      const limits = await lockCenterPlan(tx, access.centerId);
      assertWithinLimit(await tx.branch.count({ where: { active: true } }), limits.maxBranches);
      await this.assertNameFree(tx, name);
      const created = await tx.branch.create({
        data: { centerId: access.centerId, name, address: dto.address?.trim() || null, phone: dto.phone?.trim() || null },
        select: branchSelect,
      });
      await this.audit.log(tx, { action: 'branch.create', entity: 'Branch', entityId: created.id, after: created });
      return present(created);
    });
  }

  async update(id: string, dto: UpdateBranchDto) {
    return this.write(async (tx) => {
      const before = await tx.branch.findUnique({ where: { id }, select: branchSelect });
      if (!before) throw Errors.notFound();
      const name = dto.name !== undefined ? normalizeName(dto.name) : undefined;
      if (name !== undefined && name !== before.name) await this.assertNameFree(tx, name, id);
      const after = await tx.branch.update({
        where: { id },
        data: {
          ...(name !== undefined ? { name } : {}),
          ...(dto.address !== undefined ? { address: dto.address.trim() || null } : {}),
          ...(dto.phone !== undefined ? { phone: dto.phone.trim() || null } : {}),
        },
        select: branchSelect,
      });
      await this.audit.log(tx, { action: 'branch.update', entity: 'Branch', entityId: id, before, after });
      return present(after);
    });
  }

  async setActive(access: CenterAccess, id: string, active: boolean) {
    return this.write(async (tx) => {
      // Lock first: both limits below are counts that a concurrent request could change.
      const limits = await lockCenterPlan(tx, access.centerId);
      const before = await tx.branch.findUnique({ where: { id }, select: branchSelect });
      if (!before) throw Errors.notFound();
      if (before.active === active) return present(before);
      const activeCount = await tx.branch.count({ where: { active: true } });
      if (active) assertWithinLimit(activeCount, limits.maxBranches);
      else if (activeCount <= 1) throw Errors.lastActiveBranch();
      const after = await tx.branch.update({ where: { id }, data: { active }, select: branchSelect });
      await this.audit.log(tx, { action: active ? 'branch.activate' : 'branch.deactivate', entity: 'Branch', entityId: id, before, after });
      return present(after);
    });
  }

  private async assertNameFree(tx: TxClient, name: string, exceptId?: string) {
    const clash = await tx.branch.findFirst({
      where: { name: { equals: name, mode: 'insensitive' }, ...(exceptId ? { id: { not: exceptId } } : {}) },
      select: { id: true },
    });
    if (clash) throw Errors.nameTaken({ fields: { name: ['taken'] } });
  }

  private async write<T>(fn: (tx: TxClient) => Promise<T>): Promise<T> {
    try {
      return await this.prisma.db.$transaction(fn);
    } catch (e) {
      // Two requests raced past the pre-check: the unique index decides.
      if (isUniqueViolation(e)) throw Errors.nameTaken({ fields: { name: ['taken'] } });
      throw e;
    }
  }
}
