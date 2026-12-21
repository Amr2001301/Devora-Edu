import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { MAX_GUARDIANS, foldArabic, latinDigits, normalizeEgMobile } from '@devora/shared';
import { Errors, isUniqueViolation, normalizeName } from '../../common/errors/errors';
import { PrismaService, type TxClient } from '../../common/prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.service';
import { startOfMonthUtc } from '../../common/time/zoned';
import { branchScope, canSeeBranch } from '../../common/auth/branch-scope';
import type { CenterAccess } from '../../common/auth/auth-context';
import { BillingService } from '../billing/billing.service';
import type {
  CreateStudentDto, GuardianInputDto, LinkGuardianDto, ListStudentsQuery, UpdateGuardianDto, UpdateLinkDto, UpdateStudentDto,
} from './students.dto';

const guardianLink = {
  relation: true,
  primary: true,
  guardian: { select: { id: true, name: true, phone: true } },
} satisfies Prisma.StudentGuardianSelect;

const listSelect = {
  id: true,
  code: true,
  name: true,
  grade: true,
  active: true,
  branchId: true,
  branch: { select: { name: true } },
  createdAt: true,
  guardians: { where: { primary: true }, take: 1, select: guardianLink },
} satisfies Prisma.StudentSelect;

const detailSelect = {
  id: true,
  code: true,
  name: true,
  grade: true,
  phone: true,
  school: true,
  notes: true,
  active: true,
  branchId: true,
  branch: { select: { name: true } },
  consentAt: true,
  consentById: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
  guardians: { orderBy: [{ primary: 'desc' as const }, { createdAt: 'asc' as const }], select: guardianLink },
} satisfies Prisma.StudentSelect;

type LinkRow = { relation: string; primary: boolean; guardian: { id: string; name: string; phone: string } };
type ListRow = Prisma.StudentGetPayload<{ select: typeof listSelect }>;

const flatLink = (l: LinkRow) => ({ ...l.guardian, relation: l.relation, primary: l.primary });

function presentListItem({ branch, guardians, ...s }: ListRow) {
  const primary = guardians[0];
  return { ...s, branchName: branch.name, primaryGuardian: primary ? flatLink(primary) : null };
}

/** Optional free text: trimmed, inner spaces collapsed, '' → null. */
const optText = (v: string | undefined) => (v === undefined ? undefined : normalizeName(v) || null);

function mobile(raw: string, field: string): string {
  const phone = normalizeEgMobile(raw);
  if (!phone) throw Errors.validation({ fields: { [field]: ['phone'] } });
  return phone;
}

/** Optional own mobile: '' clears it. */
function optMobile(raw: string | undefined): string | null | undefined {
  if (raw === undefined) return undefined;
  return raw.trim() === '' ? null : mobile(raw, 'phone');
}

/**
 * Students and their guardians. Tenant-scoped by the Prisma extension; limited-scope staff only see
 * students whose home branch they cover. Students are deactivated, never deleted.
 */
@Injectable()
export class StudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly billing: BillingService,
  ) {}

  async list(access: CenterAccess, query: ListStudentsQuery) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;
    const base: Prisma.StudentWhereInput = {
      AND: [
        branchScope(access),
        query.branchId ? { branchId: query.branchId } : {},
        query.grade ? { grade: query.grade } : {},
        this.searchWhere(query.q),
      ],
    };
    const where: Prisma.StudentWhereInput =
      query.status === 'active' ? { ...base, active: true } : query.status === 'inactive' ? { ...base, active: false } : base;
    const dir = query.dir ?? 'asc';
    const orderBy: Prisma.StudentOrderByWithRelationInput[] =
      query.sort === 'code' ? [{ code: dir }] : query.sort === 'createdAt' ? [{ createdAt: dir }, { code: dir }] : [{ nameSearch: dir }, { code: 'asc' }];

    const center = await this.prisma.db.center.findUniqueOrThrow({ where: { id: access.centerId }, select: { timezone: true } });
    const monthStart = startOfMonthUtc(new Date(), center.timezone);
    const [rows, total, active, inactive, newThisMonth] = await Promise.all([
      this.prisma.db.student.findMany({ where, select: listSelect, orderBy, skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.db.student.count({ where }),
      this.prisma.db.student.count({ where: { ...base, active: true } }),
      this.prisma.db.student.count({ where: { ...base, active: false } }),
      this.prisma.db.student.count({ where: { ...base, createdAt: { gte: monthStart } } }),
    ]);
    return { items: rows.map(presentListItem), total, page, pageSize, counts: { all: active + inactive, active, inactive, newThisMonth } };
  }

  async get(access: CenterAccess, id: string) {
    const s = await this.prisma.db.student.findFirst({ where: { id, ...branchScope(access) }, select: detailSelect });
    if (!s) throw Errors.notFound();
    return this.presentDetail(access, s);
  }

  async create(access: CenterAccess, userId: string, dto: CreateStudentDto) {
    if (dto.consent !== true) throw Errors.consentRequired();
    const name = normalizeName(dto.name);
    const guardians = this.normalizeGuardians(dto.guardians);
    const phone = optMobile(dto.phone) ?? null;

    const id = await this.write(async (tx) => {
      await this.assertBranchUsable(tx, access, dto.branchId);
      if (!dto.allowDuplicate) await this.assertNotDuplicate(tx, access, name, guardians.map((g) => g.phone));
      // Row lock on the center: codes are handed out one at a time, never twice.
      const { studentSeq: code } = await tx.center.update({
        where: { id: access.centerId },
        data: { studentSeq: { increment: 1 } },
        select: { studentSeq: true },
      });
      const now = new Date();
      const student = await tx.student.create({
        data: {
          centerId: access.centerId,
          branchId: dto.branchId,
          code,
          name,
          nameSearch: foldArabic(name),
          grade: dto.grade,
          phone,
          school: optText(dto.school) ?? null,
          notes: dto.notes?.trim() || null,
          consentAt: now,
          consentById: userId,
          createdById: userId,
        },
        select: { id: true },
      });
      for (const g of guardians) {
        const guardianId = await this.findOrCreateGuardian(tx, access, g);
        await tx.studentGuardian.create({
          data: { centerId: access.centerId, studentId: student.id, guardianId, relation: g.relation, primary: g.primary },
        });
      }
      const after = await tx.student.findUniqueOrThrow({ where: { id: student.id }, select: detailSelect });
      await this.audit.log(tx, { action: 'student.create', entity: 'Student', entityId: student.id, after });
      return student.id;
    });
    return this.get(access, id);
  }

  async update(access: CenterAccess, id: string, dto: UpdateStudentDto) {
    await this.write(async (tx) => {
      const before = await this.findInScope(tx, access, id);
      if (dto.branchId !== undefined && dto.branchId !== before.branchId) await this.assertBranchUsable(tx, access, dto.branchId);
      const name = dto.name !== undefined ? normalizeName(dto.name) : undefined;
      const after = await tx.student.update({
        where: { id },
        data: {
          ...(name !== undefined ? { name, nameSearch: foldArabic(name) } : {}),
          ...(dto.grade !== undefined ? { grade: dto.grade } : {}),
          ...(dto.branchId !== undefined ? { branchId: dto.branchId } : {}),
          ...(dto.phone !== undefined ? { phone: optMobile(dto.phone) } : {}),
          ...(dto.school !== undefined ? { school: optText(dto.school) } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes.trim() || null } : {}),
        },
        select: detailSelect,
      });
      await this.audit.log(tx, { action: 'student.update', entity: 'Student', entityId: id, before, after });
    });
    return this.get(access, id);
  }

  async setActive(access: CenterAccess, id: string, active: boolean) {
    await this.write(async (tx) => {
      const before = await this.findInScope(tx, access, id);
      if (before.active === active) return;
      // Re-activating into a branch that was switched off would hide the student from that branch's work.
      if (active) await this.assertBranchUsable(tx, access, before.branchId);
      const after = await tx.student.update({ where: { id }, data: { active }, select: detailSelect });
      // Dropping out: arrears stay owed, charges not due yet are dropped (decision 31).
      const cancelledCharges = active ? 0 : await this.billing.onLeave(tx, { studentId: id }, await this.billing.today(access.centerId));
      await this.audit.log(tx, { action: active ? 'student.activate' : 'student.deactivate', entity: 'Student', entityId: id, before, after: { ...after, cancelledCharges } });
    });
    return this.get(access, id);
  }

  // ─── guardians ─────────────────────────────────────────────

  async linkGuardian(access: CenterAccess, studentId: string, dto: LinkGuardianDto) {
    const [g] = this.normalizeGuardians([dto], false);
    await this.write(async (tx) => {
      const student = await this.findInScope(tx, access, studentId);
      if (student.guardians.length >= MAX_GUARDIANS) throw Errors.guardianLimit();
      const guardianId = await this.findOrCreateGuardian(tx, access, g!);
      if (student.guardians.some((l) => l.guardian.id === guardianId)) throw Errors.conflict({ fields: { phone: ['linked'] } });
      const primary = dto.primary === true || student.guardians.length === 0;
      if (primary) await tx.studentGuardian.updateMany({ where: { studentId }, data: { primary: false } });
      const link = await tx.studentGuardian.create({
        data: { centerId: access.centerId, studentId, guardianId, relation: g!.relation, primary },
        select: guardianLink,
      });
      await this.audit.log(tx, { action: 'student.guardian.link', entity: 'Student', entityId: studentId, after: flatLink(link) });
    });
    return this.get(access, studentId);
  }

  async updateLink(access: CenterAccess, studentId: string, guardianId: string, dto: UpdateLinkDto) {
    await this.write(async (tx) => {
      const student = await this.findInScope(tx, access, studentId);
      const before = student.guardians.find((l) => l.guardian.id === guardianId);
      if (!before) throw Errors.notFound();
      if (dto.primary === true && !before.primary) {
        await tx.studentGuardian.updateMany({ where: { studentId }, data: { primary: false } });
      }
      const after = await tx.studentGuardian.update({
        where: { studentId_guardianId: { studentId, guardianId } },
        data: { ...(dto.relation !== undefined ? { relation: dto.relation } : {}), ...(dto.primary === true ? { primary: true } : {}) },
        select: guardianLink,
      });
      await this.audit.log(tx, { action: 'student.guardian.updateLink', entity: 'Student', entityId: studentId, before: flatLink(before), after: flatLink(after) });
    });
    return this.get(access, studentId);
  }

  /** Removes the link only; the guardian record stays for siblings and history. */
  async unlinkGuardian(access: CenterAccess, studentId: string, guardianId: string) {
    await this.write(async (tx) => {
      const student = await this.findInScope(tx, access, studentId);
      const link = student.guardians.find((l) => l.guardian.id === guardianId);
      if (!link) throw Errors.notFound();
      if (student.guardians.length <= 1) throw Errors.guardianRequired();
      await tx.studentGuardian.delete({ where: { studentId_guardianId: { studentId, guardianId } } });
      if (link.primary) {
        const next = student.guardians.find((l) => l.guardian.id !== guardianId)!;
        await tx.studentGuardian.update({ where: { studentId_guardianId: { studentId, guardianId: next.guardian.id } }, data: { primary: true } });
      }
      await this.audit.log(tx, { action: 'student.guardian.unlink', entity: 'Student', entityId: studentId, before: flatLink(link) });
    });
    return this.get(access, studentId);
  }

  /** Edits the guardian record itself (shared by siblings). Allowed when one of their students is in scope. */
  async updateGuardian(access: CenterAccess, guardianId: string, dto: UpdateGuardianDto) {
    const name = dto.name !== undefined ? normalizeName(dto.name) : undefined;
    const phone = dto.phone !== undefined ? mobile(dto.phone, 'phone') : undefined;
    return this.write(async (tx) => {
      const before = await tx.guardian.findFirst({
        where: { id: guardianId, students: { some: { student: branchScope(access) } } },
        select: { id: true, name: true, phone: true },
      });
      if (!before) throw Errors.notFound();
      if (phone !== undefined && phone !== before.phone) {
        const clash = await tx.guardian.findFirst({ where: { phone, id: { not: guardianId } }, select: { id: true } });
        if (clash) throw Errors.guardianPhoneTaken({ fields: { phone: ['taken'] } });
      }
      const after = await tx.guardian.update({
        where: { id: guardianId },
        data: { ...(name !== undefined ? { name } : {}), ...(phone !== undefined ? { phone } : {}) },
        select: { id: true, name: true, phone: true },
      });
      await this.audit.log(tx, { action: 'guardian.update', entity: 'Guardian', entityId: guardianId, before, after });
      return after;
    });
  }

  /**
   * Who already uses this number in the center: lets the "new student" form link siblings to the same
   * guardian. Only students the caller may see are listed.
   */
  async lookupGuardian(access: CenterAccess, rawPhone: string) {
    const phone = mobile(rawPhone, 'phone');
    const g = await this.prisma.db.guardian.findFirst({
      where: { phone },
      select: {
        id: true,
        name: true,
        phone: true,
        students: {
          where: { student: branchScope(access) },
          orderBy: { createdAt: 'asc' },
          select: { relation: true, student: { select: { id: true, name: true, code: true, grade: true, active: true } } },
        },
      },
    });
    if (!g) return { guardian: null };
    return { guardian: { id: g.id, name: g.name, phone: g.phone, students: g.students.map((l) => ({ ...l.student, relation: l.relation })) } };
  }

  // ─── helpers ───────────────────────────────────────────────

  private searchWhere(raw: string | undefined): Prisma.StudentWhereInput {
    const q = raw?.trim();
    if (!q) return {};
    const digits = latinDigits(q).replace(/[\s\-+]/g, '');
    const or: Prisma.StudentWhereInput[] = [{ nameSearch: { contains: foldArabic(q) } }];
    if (/^\d+$/.test(digits)) {
      if (digits.length <= 9) or.push({ code: Number(digits) });
      if (digits.length >= 4) {
        const local = digits.replace(/^(20|0020)(?=1)/, '0');
        or.push({ phone: { contains: local } }, { guardians: { some: { guardian: { phone: { contains: local } } } } });
      }
    }
    return { OR: or };
  }

  /** Validates phones/names, rejects the same number twice, and makes exactly one guardian primary. */
  private normalizeGuardians(input: GuardianInputDto[], pickPrimary = true) {
    if (input.length === 0) throw Errors.guardianRequired();
    if (input.length > MAX_GUARDIANS) throw Errors.guardianLimit();
    const out = input.map((g, i) => ({
      name: normalizeName(g.name),
      phone: mobile(g.phone, `guardians.${i}.phone`),
      relation: g.relation,
      primary: g.primary === true,
    }));
    if (new Set(out.map((g) => g.phone)).size !== out.length) throw Errors.validation({ fields: { guardians: ['duplicatePhone'] } });
    if (pickPrimary) {
      const first = Math.max(0, out.findIndex((g) => g.primary));
      out.forEach((g, i) => (g.primary = i === first));
    }
    return out;
  }

  /** Same phone → the same guardian (siblings). An existing guardian keeps their recorded name. */
  private async findOrCreateGuardian(tx: TxClient, access: CenterAccess, g: { name: string; phone: string }): Promise<string> {
    const existing = await tx.guardian.findFirst({ where: { phone: g.phone }, select: { id: true } });
    if (existing) return existing.id;
    const created = await tx.guardian.create({ data: { centerId: access.centerId, name: g.name, phone: g.phone }, select: { id: true } });
    await this.audit.log(tx, { action: 'guardian.create', entity: 'Guardian', entityId: created.id, after: g });
    return created.id;
  }

  private async assertBranchUsable(tx: TxClient, access: CenterAccess, branchId: string) {
    if (!canSeeBranch(access, branchId)) throw Errors.notFound();
    const branch = await tx.branch.findUnique({ where: { id: branchId }, select: { active: true } });
    if (!branch) throw Errors.notFound();
    if (!branch.active) throw Errors.branchInactive();
  }

  /** Same folded name + a shared guardian phone = almost certainly the same child registered twice. */
  private async assertNotDuplicate(tx: TxClient, access: CenterAccess, name: string, phones: string[]) {
    const twin = await tx.student.findFirst({
      where: { nameSearch: foldArabic(name), guardians: { some: { guardian: { phone: { in: phones } } } } },
      select: { id: true, code: true, name: true, branchId: true, active: true },
    });
    if (!twin) return;
    const visible = canSeeBranch(access, twin.branchId);
    throw Errors.possibleDuplicateStudent({ code: twin.code, active: twin.active, ...(visible ? { studentId: twin.id, name: twin.name } : {}) });
  }

  private async findInScope(tx: TxClient, access: CenterAccess, id: string) {
    const s = await tx.student.findFirst({ where: { id, ...branchScope(access) }, select: detailSelect });
    if (!s) throw Errors.notFound();
    return s;
  }

  private async presentDetail(access: CenterAccess, s: Prisma.StudentGetPayload<{ select: typeof detailSelect }>) {
    const { branch, guardians, consentById, createdById, ...rest } = s;
    const ids = guardians.map((l) => l.guardian.id);
    // Siblings: other students of the same guardians that the caller may see.
    const siblingLinks = ids.length
      ? await this.prisma.db.studentGuardian.findMany({
          where: { guardianId: { in: ids }, studentId: { not: s.id }, student: branchScope(access) },
          select: { guardianId: true, student: { select: { id: true, name: true, code: true, active: true } } },
        })
      : [];
    // Groups the student attends now (any branch: decision 16), with their weekly times.
    const enrollments = await this.prisma.db.enrollment.findMany({
      where: { studentId: s.id, active: true },
      orderBy: { joinedAt: 'asc' },
      select: {
        joinedAt: true,
        group: {
          select: {
            id: true, name: true, subject: true, active: true, branch: { select: { name: true } },
            teacher: { select: { user: { select: { name: true } } } },
            slots: { select: { weekday: true, startMin: true, endMin: true }, orderBy: [{ weekday: 'asc' }, { startMin: 'asc' }] },
          },
        },
      },
    });
    const people = await this.prisma.db.user.findMany({ where: { id: { in: [consentById, createdById] } }, select: { id: true, name: true } });
    const nameOf = (userId: string) => people.find((p) => p.id === userId)?.name ?? null;
    const siblings = new Map<string, { id: string; name: string; code: number; active: boolean }>();
    for (const l of siblingLinks) siblings.set(l.student.id, l.student);
    return {
      ...rest,
      branchName: branch.name,
      consentBy: nameOf(consentById),
      createdBy: nameOf(createdById),
      guardians: guardians.map(flatLink),
      siblings: [...siblings.values()],
      groups: enrollments.map(({ joinedAt, group: { branch, teacher, ...g } }) => ({ ...g, branchName: branch.name, teacherName: teacher.user.name, joinedAt })),
    };
  }

  private async write<T>(fn: (tx: TxClient) => Promise<T>): Promise<T> {
    try {
      return await this.prisma.db.$transaction(fn);
    } catch (e) {
      // Two requests created the same guardian phone at once: the unique index decides.
      if (isUniqueViolation(e)) throw Errors.conflict();
      throw e;
    }
  }
}
