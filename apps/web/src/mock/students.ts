/**
 * In-memory students store for the W3/W4/W5 wireframes. Follows the slice 4 API rules (codes, folded
 * Arabic search, one guardian per phone, duplicate warning, one primary, at least one guardian) so the
 * wireframes behave like the real screens. Not connected to the API.
 */
import { foldArabic, latinDigits, normalizeEgMobile, type Grade, type GuardianRelation } from '@devora/shared';
import type {
  GuardianInput, GuardianMatch, NewStudentInput, ProfileInput, Result, StudentBranch, StudentDetail, StudentGuardian, StudentListItem, StudentPage,
  StudentQuery,
} from '@/components/students/types';
import type { StudentGroup } from '@/components/students/types';
import { BRANCHES, STUDENTS } from './data';

/** The groups store registers here so student profiles show their groups (mock only). */
let groupsOf: (studentId: string) => StudentGroup[] = () => [];
export function resolveStudentGroups(fn: (studentId: string) => StudentGroup[]): void { groupsOf = fn; }

interface Row extends Omit<StudentDetail, 'guardians' | 'siblings' | 'branchName' | 'groups'> { links: { guardianId: string; relation: GuardianRelation; primary: boolean }[] }
interface G { id: string; name: string; phone: string }

export const STUDENT_BRANCHES: StudentBranch[] = BRANCHES.map((b) => ({ id: b.id, name: b.name, active: b.active }));
const GRADE_CYCLE: Grade[] = ['SECONDARY_3', 'SECONDARY_3', 'SECONDARY_2', 'PREP_3', 'SECONDARY_1'];
const MOTHERS = ['سعاد', 'هدى', 'منى', 'رشا', 'إيمان', 'نهى', 'دعاء', 'سماح'];
const SPARE = ['تميم', 'جود', 'ياسين', 'لمى', 'حمزة', 'تالين', 'مالك', 'سيلا', 'أنس', 'ريم', 'بلال', 'هنا', 'سليم', 'ديما', 'معاذ', 'جنا', 'عز الدين', 'لوجين', 'نوح', 'كنزي'];

const monthStart = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).toISOString(); };

export function createStudentStore(branches: StudentBranch[] = STUDENT_BRANCHES) {
  const guardians = new Map<string, G>();
  const rows: Row[] = [];
  let seq = 1000;
  const now = Date.now();

  STUDENTS.forEach((m, i) => {
    // Every 6th student is a younger sibling of the previous one (same father's number).
    const sibling = i % 6 === 5 ? rows[i - 1] : undefined;
    const fatherId = sibling ? sibling.links[0]!.guardianId : `g${i + 1}`;
    if (!sibling) guardians.set(fatherId, { id: fatherId, name: m.parentName.replace(/^(أ\.|م\.)\s*/, ''), phone: m.parentPhone });
    const links: Row['links'] = [{ guardianId: fatherId, relation: 'FATHER', primary: true }];
    if (i % 4 === 1) {
      const id = `gm${i + 1}`;
      guardians.set(id, { id, name: `${MOTHERS[i % MOTHERS.length]} ${m.name.split(' ').at(-1)}`, phone: `0122${String(4000000 + i * 7919).slice(0, 7)}` });
      links.push({ guardianId: id, relation: 'MOTHER', primary: false });
    }
    // The shared mock list repeats some names; keep this store's names unique (a real duplicate is its own test).
    let name = sibling ? `${['ملك', 'آدم', 'شهد', 'نور'][i % 4]} ${sibling.name.split(' ').slice(1).join(' ')}` : m.name;
    if (rows.some((r) => r.name === name)) name = `${SPARE[i % SPARE.length]} ${name.split(' ').slice(1).join(' ')}`;
    const created = new Date(now - (40 - i) * 86400000 * 3).toISOString();
    rows.push({
      id: m.id,
      code: ++seq,
      name,
      grade: sibling ? 'PREP_2' : GRADE_CYCLE[i % GRADE_CYCLE.length]!,
      active: m.active,
      branchId: i % 3 === 2 ? 'b2' : 'b1',
      createdAt: created,
      updatedAt: created,
      phone: i % 5 === 0 ? `0115${String(1000000 + i * 3571).slice(0, 7)}` : null,
      school: i % 2 ? 'مدرسة النصر الثانوية بنين' : null,
      notes: i === 0 ? 'بيقعد في الصف الأول عشان النظر.' : null,
      consentAt: created,
      consentBy: 'هبة عادل',
      createdBy: 'هبة عادل',
      links,
    });
  });

  const branchName = (id: string) => branches.find((b) => b.id === id)?.name ?? '—';
  const flat = (l: Row['links'][number]): StudentGuardian => ({ ...guardians.get(l.guardianId)!, relation: l.relation, primary: l.primary });
  const sortedLinks = (r: Row) => [...r.links].sort((a, b) => Number(b.primary) - Number(a.primary));
  const listItem = (r: Row): StudentListItem => {
    const p = r.links.find((l) => l.primary);
    return { id: r.id, code: r.code, name: r.name, grade: r.grade, active: r.active, branchId: r.branchId, branchName: branchName(r.branchId), createdAt: r.createdAt, primaryGuardian: p ? flat(p) : null };
  };
  const detail = (r: Row): StudentDetail => {
    const ids = new Set(r.links.map((l) => l.guardianId));
    const siblings = rows.filter((x) => x.id !== r.id && x.links.some((l) => ids.has(l.guardianId))).map((x) => ({ id: x.id, name: x.name, code: x.code, active: x.active }));
    const { links: _links, ...rest } = r;
    return { ...rest, branchName: branchName(r.branchId), guardians: sortedLinks(r).map(flat), siblings, groups: groupsOf(r.id) };
  };
  const later = <T,>(v: T) => new Promise<T>((res) => setTimeout(() => res(v), 200));
  const ok = <T,>(data: T): Result<T> => ({ ok: true, data });
  const findRow = (id: string) => rows.find((r) => r.id === id);
  const byPhone = (phone: string) => [...guardians.values()].find((g) => g.phone === phone);
  const guardianOf = (g: GuardianInput): string => {
    const existing = byPhone(normalizeEgMobile(g.phone)!);
    if (existing) return existing.id;
    const id = `g${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
    guardians.set(id, { id, name: g.name.trim(), phone: normalizeEgMobile(g.phone)! });
    return id;
  };

  return {
    list(q: StudentQuery): Promise<Result<StudentPage>> {
      const term = q.q.trim();
      const digits = latinDigits(term).replace(/[\s\-+]/g, '').replace(/^(20|0020)(?=1)/, '0');
      const match = (r: Row) =>
        !term ||
        foldArabic(r.name).includes(foldArabic(term)) ||
        (/^\d+$/.test(digits) && (String(r.code) === digits || (digits.length >= 4 && (r.phone?.includes(digits) || r.links.some((l) => guardians.get(l.guardianId)!.phone.includes(digits))))));
      const base = rows.filter((r) => match(r) && (!q.grade || r.grade === q.grade) && (!q.branchId || r.branchId === q.branchId));
      const filtered = base.filter((r) => (q.status === 'active' ? r.active : q.status === 'inactive' ? !r.active : true));
      const dir = q.dir === 'desc' ? -1 : 1;
      filtered.sort((a, b) => dir * (q.sort === 'code' ? a.code - b.code : q.sort === 'createdAt' ? a.createdAt.localeCompare(b.createdAt) : a.name.localeCompare(b.name, 'ar')));
      const items = filtered.slice((q.page - 1) * q.pageSize, q.page * q.pageSize).map(listItem);
      const active = base.filter((r) => r.active).length;
      return later(ok({ items, total: filtered.length, page: q.page, pageSize: q.pageSize, counts: { all: base.length, active, inactive: base.length - active, newThisMonth: base.filter((r) => r.createdAt >= monthStart()).length } }));
    },

    /** Minimal rows for pickers (groups). */
    all(): StudentListItem[] { return rows.map(listItem); },

    get(id: string): StudentDetail | null {
      const r = findRow(id);
      return r ? detail(r) : null;
    },

    lookupGuardian(phone: string): Promise<Result<GuardianMatch | null>> {
      const g = byPhone(normalizeEgMobile(phone) ?? '');
      if (!g) return later(ok(null));
      const students = rows.filter((r) => r.links.some((l) => l.guardianId === g.id)).map((r) => ({
        id: r.id, name: r.name, code: r.code, grade: r.grade, active: r.active, relation: r.links.find((l) => l.guardianId === g.id)!.relation,
      }));
      return later(ok({ ...g, students }));
    },

    create(d: NewStudentInput): Promise<Result<StudentDetail>> {
      if (!d.consent) return later({ ok: false, code: 'CONSENT_REQUIRED' });
      const phones = d.guardians.map((g) => normalizeEgMobile(g.phone));
      if (!d.allowDuplicate) {
        const twin = rows.find((r) => foldArabic(r.name) === foldArabic(d.name) && r.links.some((l) => phones.includes(guardians.get(l.guardianId)!.phone)));
        if (twin) return later({ ok: false, code: 'POSSIBLE_DUPLICATE_STUDENT', details: { code: twin.code, studentId: twin.id, name: twin.name, active: twin.active } });
      }
      const nowIso = new Date().toISOString();
      const primaryIdx = Math.max(0, d.guardians.findIndex((g) => g.primary));
      const row: Row = {
        id: `s${Date.now()}`, code: ++seq, name: d.name.replace(/\s+/g, ' ').trim(), grade: d.grade, active: true, branchId: d.branchId,
        createdAt: nowIso, updatedAt: nowIso, phone: d.phone ? normalizeEgMobile(d.phone) : null, school: d.school ?? null, notes: d.notes ?? null,
        consentAt: nowIso, consentBy: 'هبة عادل', createdBy: 'هبة عادل',
        links: d.guardians.map((g, i) => ({ guardianId: guardianOf(g), relation: g.relation, primary: i === primaryIdx })),
      };
      rows.push(row);
      return later(ok(detail(row)));
    },

    update(id: string, d: ProfileInput): Promise<Result<StudentDetail>> {
      const r = findRow(id)!;
      Object.assign(r, { name: d.name.replace(/\s+/g, ' ').trim(), grade: d.grade, branchId: d.branchId, phone: d.phone ? normalizeEgMobile(d.phone) : null, school: d.school || null, notes: d.notes || null });
      return later(ok(detail(r)));
    },

    setActive(id: string, active: boolean): Promise<Result<StudentDetail>> {
      const r = findRow(id)!;
      r.active = active;
      return later(ok(detail(r)));
    },

    linkGuardian(id: string, g: GuardianInput): Promise<Result<StudentDetail>> {
      const r = findRow(id)!;
      if (r.links.length >= 3) return later({ ok: false, code: 'GUARDIAN_LIMIT' });
      const gid = guardianOf(g);
      if (r.links.some((l) => l.guardianId === gid)) return later({ ok: false, code: 'CONFLICT', fields: { phone: ['linked'] } });
      if (g.primary) r.links.forEach((l) => (l.primary = false));
      r.links.push({ guardianId: gid, relation: g.relation, primary: !!g.primary });
      return later(ok(detail(r)));
    },

    setPrimary(id: string, gid: string): Promise<Result<StudentDetail>> {
      const r = findRow(id)!;
      r.links.forEach((l) => (l.primary = l.guardianId === gid));
      return later(ok(detail(r)));
    },

    unlink(id: string, gid: string): Promise<Result<StudentDetail>> {
      const r = findRow(id)!;
      if (r.links.length <= 1) return later({ ok: false, code: 'GUARDIAN_REQUIRED' });
      const wasPrimary = r.links.find((l) => l.guardianId === gid)?.primary;
      r.links = r.links.filter((l) => l.guardianId !== gid);
      if (wasPrimary) r.links[0]!.primary = true;
      return later(ok(detail(r)));
    },

    updateGuardian(id: string, gid: string, d: GuardianInput): Promise<Result<StudentDetail>> {
      const r = findRow(id)!;
      const phone = normalizeEgMobile(d.phone)!;
      const clash = byPhone(phone);
      if (clash && clash.id !== gid) return later({ ok: false, code: 'GUARDIAN_PHONE_TAKEN', fields: { phone: ['taken'] } });
      guardians.set(gid, { id: gid, name: d.name.trim(), phone });
      const link = r.links.find((l) => l.guardianId === gid);
      if (link) link.relation = d.relation;
      return later(ok(detail(r)));
    },
  };
}

export type StudentStore = ReturnType<typeof createStudentStore>;

let shared: StudentStore | null = null;
/** One store per browser tab so W3 → W5 → W4 navigation keeps what was added. */
export function studentStore(): StudentStore {
  shared ??= createStudentStore();
  return shared;
}
