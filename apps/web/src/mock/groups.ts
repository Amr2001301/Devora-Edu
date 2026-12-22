/**
 * In-memory groups store for the W10/W11/W12/W17 wireframes. Follows the slice 5 API rules (shared
 * conflict check, capacity, history on leave, teacher per branch) so the wireframes behave like the
 * real screens. Not connected to the API.
 */
import { findConflicts, foldArabic, selfOverlaps, validSlot, type ErrorCode, type FeeType, type Grade } from '@devora/shared';
import type {
  GroupBranch, GroupDetail, GroupInput, GroupListItem, GroupStudent, Result, RoomOption, SlotInput, StudentPick, TeacherOption,
} from '@/components/groups/types';
import type { JoinableGroup, StudentGroup } from '@/components/students/types';
import { BRANCHES, TEAM } from './data';
import { resolveStudentGroups, studentStore } from './students';

export const GROUP_BRANCHES: GroupBranch[] = BRANCHES.filter((b) => b.active).map((b) => ({ id: b.id, name: b.name }));
export const GROUP_ROOMS: RoomOption[] = BRANCHES.flatMap((b) => b.rooms.map((r) => ({ id: r.id, name: r.name, branchId: b.id, capacity: r.capacity, active: r.active && b.active })));
export const GROUP_TEACHERS: TeacherOption[] = TEAM.filter((m) => m.active && m.roles.includes('TEACHER'))
  .map((m) => ({ id: m.id, name: m.name, allBranches: m.allBranches, branchIds: m.branchIds }));

const SAT = 6, SUN = 0, MON = 1, TUE = 2, WED = 3, THU = 4, FRI = 5;
const H = (h: number, m = 0) => h * 60 + m;

interface Row {
  id: string; name: string; subject: string; grade: Grade; capacity: number; active: boolean;
  feeType: FeeType | null; feeAmount: number; installments: number;
  branchId: string; teacherId: string; createdAt: string; slots: SlotInput[];
  members: Map<string, { active: boolean; joinedAt: string; leftAt: string | null }>;
}

/** Prices (piasters), as the owner would set them in slice 7. g9 has none. */
const FEES: Record<string, Pick<Row, 'feeType' | 'feeAmount' | 'installments'>> = {
  g1: { feeType: 'MONTHLY', feeAmount: 35_000, installments: 1 },
  g2: { feeType: 'MONTHLY', feeAmount: 40_000, installments: 1 },
  g3: { feeType: 'PER_SESSION', feeAmount: 6_000, installments: 1 },
  g4: { feeType: 'MONTHLY', feeAmount: 30_000, installments: 1 },
  g5: { feeType: 'MONTHLY', feeAmount: 30_000, installments: 1 },
  g6: { feeType: 'PER_SESSION', feeAmount: 5_000, installments: 1 },
  g7: { feeType: 'MONTHLY', feeAmount: 25_000, installments: 1 },
  g8: { feeType: 'COURSE', feeAmount: 120_000, installments: 3 },
};
const NO_FEE = { feeType: null, feeAmount: 0, installments: 1 };

const SEED: (Omit<Row, 'members' | 'createdAt' | 'active' | 'feeType' | 'feeAmount' | 'installments'> & { active?: boolean; fill: number; review?: boolean })[] = [
  { id: 'g1', name: 'فيزياء 3ث — السبت والتلات 4م', subject: 'فيزياء', grade: 'SECONDARY_3', capacity: 8, branchId: 'b1', teacherId: 'm2', fill: 8,
    slots: [{ weekday: SAT, startMin: H(16), endMin: H(17, 30), roomId: 'r2' }, { weekday: TUE, startMin: H(16), endMin: H(17, 30), roomId: 'r2' }] },
  { id: 'g2', name: 'رياضيات 3ث — السبت والتلات 6م', subject: 'رياضيات', grade: 'SECONDARY_3', capacity: 16, branchId: 'b1', teacherId: 'm3', fill: 11,
    slots: [{ weekday: SAT, startMin: H(18), endMin: H(19, 30), roomId: 'r1' }, { weekday: TUE, startMin: H(18), endMin: H(19, 30), roomId: 'r1' }] },
  { id: 'g3', name: 'فيزياء 3ث — الأحد والأربع 6م', subject: 'فيزياء', grade: 'SECONDARY_3', capacity: 12, branchId: 'b1', teacherId: 'm2', fill: 3,
    slots: [{ weekday: SUN, startMin: H(18), endMin: H(19, 30), roomId: 'r2' }, { weekday: WED, startMin: H(18), endMin: H(19, 30), roomId: 'r2' }] },
  { id: 'g4', name: 'كيمياء 2ث — الاتنين والخميس 3م', subject: 'كيمياء', grade: 'SECONDARY_2', capacity: 10, branchId: 'b1', teacherId: 'm4', fill: 8,
    slots: [{ weekday: MON, startMin: H(15), endMin: H(16, 30), roomId: 'r4' }, { weekday: THU, startMin: H(15), endMin: H(16, 30), roomId: 'r4' }] },
  { id: 'g5', name: 'رياضيات 2ث — الاتنين والخميس 5م', subject: 'رياضيات', grade: 'SECONDARY_2', capacity: 12, branchId: 'b1', teacherId: 'm3', fill: 7,
    slots: [{ weekday: MON, startMin: H(17), endMin: H(18, 30), roomId: 'r1' }, { weekday: THU, startMin: H(17), endMin: H(18, 30), roomId: 'r1' }] },
  { id: 'g6', name: 'كيمياء 3ث — المعادي', subject: 'كيمياء', grade: 'SECONDARY_3', capacity: 12, branchId: 'b2', teacherId: 'm4', fill: 6,
    slots: [{ weekday: SUN, startMin: H(16), endMin: H(17, 30), roomId: 'r6' }, { weekday: WED, startMin: H(16), endMin: H(17, 30), roomId: 'r6' }] },
  { id: 'g7', name: 'فيزياء 1ث — المعادي', subject: 'فيزياء', grade: 'SECONDARY_1', capacity: 10, branchId: 'b2', teacherId: 'm2', fill: 5,
    slots: [{ weekday: MON, startMin: H(19), endMin: H(20, 30), roomId: 'r7' }] },
  { id: 'g8', name: 'مراجعة نهائية فيزياء 3ث', subject: 'فيزياء', grade: 'SECONDARY_3', capacity: 40, branchId: 'b1', teacherId: 'm2', fill: 9, review: true,
    slots: [{ weekday: FRI, startMin: H(10), endMin: H(13), roomId: 'r5' }] },
  { id: 'g9', name: 'رياضيات 3ع — الأحد 3م', subject: 'رياضيات', grade: 'PREP_3', capacity: 12, branchId: 'b1', teacherId: 'm3', fill: 4, active: false,
    slots: [{ weekday: SUN, startMin: H(15), endMin: H(16, 30), roomId: 'r3' }] },
];

export function createGroupStore() {
  const students = studentStore();
  const roomName = (id: string) => GROUP_ROOMS.find((r) => r.id === id)?.name ?? '—';
  const branchName = (id: string) => BRANCHES.find((b) => b.id === id)?.name ?? '—';
  const teacherName = (id: string) => TEAM.find((m) => m.id === id)?.name ?? '—';
  const now = Date.now();

  // A student takes one regular group per subject (a revision group comes on top).
  const taken = new Set<string>();
  const rows: Row[] = SEED.map(({ fill, active, review, ...g }, i) => {
    const pool = students.all().filter((s) => s.active && s.grade === g.grade && (review || !taken.has(`${s.id}:${g.subject}`)));
    if (!review) pool.slice(0, fill).forEach((s) => taken.add(`${s.id}:${g.subject}`));
    const members: Row['members'] = new Map();
    pool.slice(0, fill).forEach((s, k) => members.set(s.id, { active: true, joinedAt: new Date(now - (60 - k) * 86400000).toISOString(), leftAt: null }));
    return { ...g, ...(FEES[g.id] ?? NO_FEE), active: active ?? true, createdAt: new Date(now - (90 - i * 5) * 86400000).toISOString(), members };
  });

  const enrolled = (r: Row) => [...r.members.values()].filter((m) => m.active).length;
  const listItem = (r: Row): GroupListItem => ({
    id: r.id, name: r.name, subject: r.subject, grade: r.grade, capacity: r.capacity, active: r.active, branchId: r.branchId,
    branchName: branchName(r.branchId), teacherId: r.teacherId, teacherName: teacherName(r.teacherId), createdAt: r.createdAt,
    slots: [...r.slots].sort((a, b) => a.weekday - b.weekday || a.startMin - b.startMin).map((s) => ({ ...s, roomName: roomName(s.roomId) })),
    enrolled: enrolled(r),
    feeType: r.feeType, feeAmount: r.feeAmount, installments: r.installments,
  });
  const detail = (r: Row): GroupDetail => {
    const all = students.all();
    const list: GroupStudent[] = [...r.members.entries()].filter(([, m]) => m.active).map(([id, m]) => {
      const s = all.find((x) => x.id === id)!;
      return { id, code: s.code, name: s.name, grade: s.grade, active: s.active, joinedAt: m.joinedAt };
    }).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    return { ...listItem(r), students: list };
  };
  const later = <T,>(v: T) => new Promise<T>((res) => setTimeout(() => res(v), 200));
  const ok = <T,>(data: T): Result<T> => ({ ok: true, data });
  const fail = <T,>(code: ErrorCode, extra: { fields?: Record<string, string[]>; details?: Record<string, unknown> } = {}): Promise<Result<T>> => later({ ok: false, code, ...extra });
  const find = (id: string) => rows.find((r) => r.id === id);

  /** Same checks as the API, in the same order. */
  function check(d: GroupInput, selfId?: string, checkClashes = true): Result<null> {
    const teacher = GROUP_TEACHERS.find((x) => x.id === d.teacherId);
    if (!teacher || !(teacher.allBranches || teacher.branchIds.includes(d.branchId))) return { ok: false, code: 'VALIDATION_FAILED', fields: { teacherId: ['invalid'] } };
    const fields: Record<string, string[]> = {};
    d.slots.forEach((s, i) => { if (!validSlot(s)) fields[`slots.${i}.time`] = ['invalid']; });
    for (const i of selfOverlaps(d.slots)) fields[`slots.${i}.time`] = ['overlap'];
    d.slots.forEach((s, i) => { if (!GROUP_ROOMS.some((r) => r.id === s.roomId && r.branchId === d.branchId && r.active)) fields[`slots.${i}.roomId`] = ['invalid']; });
    if (Object.keys(fields).length) return { ok: false, code: 'VALIDATION_FAILED', fields };
    if (rows.some((r) => r.id !== selfId && r.branchId === d.branchId && foldArabic(r.name) === foldArabic(d.name.trim()))) return { ok: false, code: 'NAME_TAKEN', fields: { name: ['taken'] } };
    if (checkClashes) {
      const conflicts = findConflicts({ teacherId: d.teacherId, slots: d.slots, selfId }, booked());
      if (conflicts.length) return { ok: false, code: 'SCHEDULE_CONFLICT', details: { conflicts } };
    }
    return ok(null);
  }
  const booked = () => rows.filter((r) => r.active).flatMap((r) => r.slots.map((s) => ({ ...s, groupId: r.id, groupName: r.name, teacherId: r.teacherId })));

  const store = {
    /** Active groups' slots, for the form's live clash check. */
    booked,
    list(): Promise<Result<GroupListItem[]>> {
      return later(ok([...rows].sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'ar')).map(listItem)));
    },
    /** Synchronous snapshot, for the attendance mock. */
    items(): GroupListItem[] { return rows.map(listItem); },
    get(id: string): GroupDetail | null {
      const r = find(id);
      return r ? detail(r) : null;
    },
    /** Live clash preview for the form (the save re-checks). */
    preview(d: Pick<GroupInput, 'teacherId' | 'slots'>, selfId?: string) {
      return findConflicts({ teacherId: d.teacherId, slots: d.slots.filter((s) => validSlot(s) && s.roomId), selfId }, booked());
    },
    create(d: GroupInput): Promise<Result<GroupDetail>> {
      const c = check(d);
      if (!c.ok) return later(c);
      const r: Row = { ...NO_FEE, ...d, feeType: d.feeType ?? null, feeAmount: d.feeAmount ?? 0, installments: d.installments ?? 1, name: d.name.replace(/\s+/g, ' ').trim(), id: `g${Date.now()}`, active: true, createdAt: new Date().toISOString(), members: new Map() };
      rows.push(r);
      return later(ok(detail(r)));
    },
    update(id: string, d: GroupInput): Promise<Result<GroupDetail>> {
      const r = find(id)!;
      const c = check(d, id, r.active);
      if (!c.ok) return later(c);
      if (d.capacity < enrolled(r)) return fail('VALIDATION_FAILED', { fields: { capacity: ['belowEnrolled'] }, details: { enrolled: enrolled(r) } });
      Object.assign(r, { ...d, name: d.name.replace(/\s+/g, ' ').trim() });
      return later(ok(detail(r)));
    },
    setActive(id: string, active: boolean): Promise<Result<GroupDetail>> {
      const r = find(id)!;
      if (active && !r.active) {
        const c = check({ ...r, slots: r.slots }, id);
        if (!c.ok) return later(c);
      }
      r.active = active;
      return later(ok(detail(r)));
    },
    enroll(id: string, studentId: string): Promise<Result<GroupDetail>> {
      const r = find(id)!;
      if (!r.active) return fail('GROUP_INACTIVE');
      const s = students.all().find((x) => x.id === studentId);
      if (!s) return fail('NOT_FOUND');
      if (!s.active) return fail('STUDENT_INACTIVE');
      if (r.members.get(studentId)?.active) return fail('ALREADY_ENROLLED');
      if (enrolled(r) >= r.capacity) return fail('GROUP_FULL', { details: { capacity: r.capacity } });
      r.members.set(studentId, { active: true, joinedAt: new Date().toISOString(), leftAt: null });
      return later(ok(detail(r)));
    },
    unenroll(id: string, studentId: string): Promise<Result<GroupDetail>> {
      const r = find(id)!;
      const m = r.members.get(studentId);
      if (!m?.active) return fail('NOT_FOUND');
      Object.assign(m, { active: false, leftAt: new Date().toISOString() });
      return later(ok(detail(r)));
    },
    searchStudents(q: string): Promise<Result<StudentPick[]>> {
      const term = foldArabic(q.trim());
      const digits = q.trim();
      const hits = students.all().filter((s) => !term || foldArabic(s.name).includes(term) || String(s.code) === digits).slice(0, 8);
      return later(ok(hits.map((s) => ({ id: s.id, code: s.code, name: s.name, grade: s.grade, active: s.active }))));
    },
    groupsOf(studentId: string): StudentGroup[] {
      return rows.filter((r) => r.members.get(studentId)?.active).map((r) => ({
        id: r.id, name: r.name, subject: r.subject, active: r.active, branchName: branchName(r.branchId), teacherName: teacherName(r.teacherId),
        joinedAt: r.members.get(studentId)!.joinedAt, slots: listItem(r).slots.map(({ weekday, startMin, endMin }) => ({ weekday, startMin, endMin })),
      }));
    },
    joinable(): Promise<Result<JoinableGroup[]>> {
      return later(ok(rows.filter((r) => r.active).map((r) => {
        const g = listItem(r);
        return { id: g.id, name: g.name, subject: g.subject, grade: g.grade, teacherName: g.teacherName, branchName: g.branchName, capacity: g.capacity, enrolled: g.enrolled, slots: g.slots };
      })));
    },
  };
  return store;
}

export type GroupStore = ReturnType<typeof createGroupStore>;

let shared: GroupStore | null = null;
/** One store per browser tab so list → form → detail navigation keeps what changed. */
export function groupStore(): GroupStore {
  if (!shared) {
    shared = createGroupStore();
    const s = shared;
    resolveStudentGroups((id) => s.groupsOf(id));
  }
  return shared;
}
