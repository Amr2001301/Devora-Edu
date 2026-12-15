import { Injectable } from '@nestjs/common';
import { Errors, isUniqueViolation, normalizeName } from '../../common/errors/errors';
import { PrismaService, type TxClient } from '../../common/prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.service';
import { assertWithinLimit, lockCenterPlan } from '../../common/plans/plan-limits';
import { branchScope, canSeeBranch } from '../../common/auth/branch-scope';
import type { CenterAccess } from '../../common/auth/auth-context';
import type { CreateRoomDto, UpdateRoomDto } from './rooms.dto';

const roomSelect = { id: true, branchId: true, name: true, capacity: true, active: true, createdAt: true } as const;

/**
 * Rooms inside branches. Tenant-scoped by the Prisma extension, and branch-scoped here:
 * a member limited to some branches cannot see or change rooms of other branches (404, like another center).
 */
@Injectable()
export class RoomsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list(access: CenterAccess, branchId?: string) {
    if (branchId && !canSeeBranch(access, branchId)) return [];
    return this.prisma.db.room.findMany({
      where: { ...branchScope(access), ...(branchId ? { branchId } : {}) },
      select: roomSelect,
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
    });
  }

  async create(access: CenterAccess, dto: CreateRoomDto) {
    if (!canSeeBranch(access, dto.branchId)) throw Errors.notFound();
    const name = normalizeName(dto.name);
    return this.write(async (tx) => {
      const limits = await lockCenterPlan(tx, access.centerId);
      const branch = await tx.branch.findUnique({ where: { id: dto.branchId }, select: { active: true } });
      if (!branch) throw Errors.notFound();
      if (!branch.active) throw Errors.branchInactive();
      assertWithinLimit(await tx.room.count({ where: { branchId: dto.branchId, active: true } }), limits.maxRoomsPerBranch);
      await this.assertNameFree(tx, dto.branchId, name);
      const created = await tx.room.create({
        data: { centerId: access.centerId, branchId: dto.branchId, name, capacity: dto.capacity },
        select: roomSelect,
      });
      await this.audit.log(tx, { action: 'room.create', entity: 'Room', entityId: created.id, after: created });
      return created;
    });
  }

  async update(access: CenterAccess, id: string, dto: UpdateRoomDto) {
    return this.write(async (tx) => {
      const before = await this.findVisible(tx, access, id);
      const name = dto.name !== undefined ? normalizeName(dto.name) : undefined;
      if (name !== undefined && name !== before.name) await this.assertNameFree(tx, before.branchId, name, id);
      const after = await tx.room.update({
        where: { id },
        data: { ...(name !== undefined ? { name } : {}), ...(dto.capacity !== undefined ? { capacity: dto.capacity } : {}) },
        select: roomSelect,
      });
      await this.audit.log(tx, { action: 'room.update', entity: 'Room', entityId: id, before, after });
      return after;
    });
  }

  async setActive(access: CenterAccess, id: string, active: boolean) {
    return this.write(async (tx) => {
      const limits = await lockCenterPlan(tx, access.centerId);
      const before = await this.findVisible(tx, access, id);
      if (before.active === active) return before;
      if (active) {
        const branch = await tx.branch.findUniqueOrThrow({ where: { id: before.branchId }, select: { active: true } });
        if (!branch.active) throw Errors.branchInactive();
        assertWithinLimit(await tx.room.count({ where: { branchId: before.branchId, active: true } }), limits.maxRoomsPerBranch);
      }
      const after = await tx.room.update({ where: { id }, data: { active }, select: roomSelect });
      await this.audit.log(tx, { action: active ? 'room.activate' : 'room.deactivate', entity: 'Room', entityId: id, before, after });
      return after;
    });
  }

  private async findVisible(tx: TxClient, access: CenterAccess, id: string) {
    const room = await tx.room.findFirst({ where: { id, ...branchScope(access) }, select: roomSelect });
    if (!room) throw Errors.notFound();
    return room;
  }

  private async assertNameFree(tx: TxClient, branchId: string, name: string, exceptId?: string) {
    const clash = await tx.room.findFirst({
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
