/**
 * In-memory attendance store for the W2/W18 wireframes. Follows the slice 6 API rules (edit window,
 * guests present/late only, absence notice queued after the center's delay and cancelled by a
 * correction, today only) on top of the groups and students mocks. The clock is frozen so the
 * screens look the same every time: Monday 21 Dec 2026, 17:40 Cairo. Not connected to the API.
 */
import {
  ABSENCE_DELAY_DEFAULT, GUEST_STATUSES, addDays, attendanceRate, countStatuses, editWindow, weekdayOf,
  type AttendanceStatus, type ErrorCode,
} from '@devora/shared';
import type {
  AttendanceDay, CodePick, DaySession, Mark, MeetingRef, MonthRecord, NoticeStatus, Result, RosterStudent, SessionRoster, StudentMonth,
} from '@/components/attendance/types';
import type { GroupListItem } from '@/components/groups/types';
import { groupStore } from './groups';
import { studentStore } from './students';

export const MOCK_TODAY = '2026-12-21';
export const MOCK_TIMEZONE = 'Africa/Cairo';
/** 17:40 in Cairo (UTC+2 in December). */
const NOW = Date.parse('2026-12-21T15:40:00.000Z');
const NOW_MIN = 17 * 60 + 40;
/** A center-time moment on a day, as an ISO string. */
const at = (day: string, minute: number) => new Date(Date.parse(`${day}T00:00:00.000Z`) - 2 * 3600_000 + minute * 60_000).toISOString();

interface StoredMark { status: AttendanceStatus; guest: boolean; markedAt: string; notice: { status: NoticeStatus; sendAfter: string; sentAt: string | null } | null }
interface StoredSession { id: string; takenAt: string; endMin: number; roomName: string; marks: Map<string, StoredMark> }

/** Tiny deterministic hash so seeded history is the same on every load. */
function roll(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}
const pick = (r: number): AttendanceStatus => (r < 0.8 ? 'PRESENT' : r < 0.88 ? 'LATE' : r < 0.95 ? 'ABSENT' : 'EXCUSED');

export function createAttendanceStore(role: 'owner' | 'staff' | 'teacher' = 'owner') {
  const groups = groupStore();
  const students = studentStore();
  const sessions = new Map<string, StoredSession>();
  let delayMin = ABSENCE_DELAY_DEFAULT;
  const key = (m: MeetingRef) => `${m.groupId}|${m.date}|${m.startMin}`;
  const isOwner = role === 'owner';
  /** The mock teacher (m2) sees only their own groups, as in the API. */
  const visible = (g: GroupListItem) => role !== 'teacher' || g.teacherId === 'm2';
  const memberIds = (groupId: string) => groups.get(groupId)?.students.map((s) => s.id) ?? [];

  // Seed: every meeting from 1 Dec up to yesterday, plus today's 15:00 meeting (taken, with notices).
  for (let day = '2026-12-01'; day < MOCK_TODAY; day = addDays(day, 1)) {
    for (const g of groups.items().filter((x) => x.active)) {
      for (const s of g.slots.filter((x) => x.weekday === weekdayOf(day))) {
        const taken = at(day, s.startMin + 5);
        const marks = new Map<string, StoredMark>();
        for (const id of memberIds(g.id)) {
          const status = pick(roll(`${id}${day}${g.id}`));
          const sentAt = new Date(Date.parse(taken) + ABSENCE_DELAY_DEFAULT * 60_000).toISOString();
          marks.set(id, { status, guest: false, markedAt: taken, notice: status === 'ABSENT' ? { status: 'SENT', sendAfter: sentAt, sentAt } : null });
        }
        sessions.set(key({ groupId: g.id, date: day, startMin: s.startMin }), { id: `s-${g.id}-${day}-${s.startMin}`, takenAt: taken, endMin: s.endMin, roomName: s.roomName, marks });
      }
    }
  }
  {
    // Today 15:00 (g4): two absent (one notice sent, one corrected late so still pending), one late, one guest.
    const g = groups.items().find((x) => x.id === 'g4')!;
    const slot = g.slots.find((x) => x.weekday === weekdayOf(MOCK_TODAY))!;
    const ids = memberIds(g.id);
    const taken = at(MOCK_TODAY, 15 * 60 + 4);
    const marks = new Map<string, StoredMark>();
    ids.forEach((id, i) => {
      const status: AttendanceStatus = i === 1 || i === 4 ? 'ABSENT' : i === 2 ? 'LATE' : 'PRESENT';
      const markedAt = i === 4 ? at(MOCK_TODAY, 17 * 60 + 32) : taken;
      const sendAfter = new Date(Date.parse(markedAt) + delayMin * 60_000).toISOString();
      const sent = Date.parse(sendAfter) <= NOW;
      marks.set(id, { status, guest: false, markedAt, notice: status === 'ABSENT' ? { status: sent ? 'SENT' : 'PENDING', sendAfter, sentAt: sent ? sendAfter : null } : null });
    });
    const outside = students.all().filter((s) => s.active && !ids.includes(s.id));
    const guest = outside.find((s) => s.grade === g.grade) ?? outside[0];
    if (guest) marks.set(guest.id, { status: 'PRESENT', guest: true, markedAt: taken, notice: null });
    sessions.set(key({ groupId: g.id, date: MOCK_TODAY, startMin: slot.startMin }), { id: `s-g4-today`, takenAt: taken, endMin: slot.endMin, roomName: slot.roomName, marks });
  }

  const later = <T,>(v: T) => new Promise<T>((res) => setTimeout(() => res(v), 200));
  const fail = <T,>(code: ErrorCode, details?: Record<string, unknown>): Promise<Result<T>> => later({ ok: false, code, ...(details ? { details } : {}) });
  const window = (day: string) => editWindow(day, MOCK_TODAY, isOwner);
  /** The mock outbox: a pending notice whose time has come is shown as sent. */
  const settle = (m: StoredMark) => {
    if (m.notice?.status === 'PENDING' && Date.parse(m.notice.sendAfter) <= NOW) m.notice = { ...m.notice, status: 'SENT', sentAt: m.notice.sendAfter };
  };

  function day(date = MOCK_TODAY): AttendanceDay {
    const weekday = weekdayOf(date);
    const list: DaySession[] = groups.items().filter(visible).flatMap((g) => {
      const base = {
        groupId: g.id, groupName: g.name, subject: g.subject, grade: g.grade, active: g.active,
        branchId: g.branchId, branchName: g.branchName, teacherName: g.teacherName, enrolled: g.enrolled,
      };
      const held = [...sessions.entries()].filter(([k]) => k.startsWith(`${g.id}|${date}|`));
      const heldStarts = new Set(held.map(([k]) => Number(k.split('|')[2])));
      const planned = g.active ? g.slots.filter((s) => s.weekday === weekday && !heldStarts.has(s.startMin)) : [];
      return [
        ...planned.map((s) => ({ ...base, startMin: s.startMin, endMin: s.endMin, roomName: s.roomName, sessionId: null, counts: null })),
        ...held.map(([k, s]) => {
          const marks = [...s.marks.values()];
          const counts = countStatuses(marks.map((m) => m.status));
          counts.unmarked = Math.max(0, g.enrolled - marks.filter((m) => !m.guest).length);
          return { ...base, startMin: Number(k.split('|')[2]), endMin: s.endMin, roomName: s.roomName, sessionId: s.id, counts };
        }),
      ];
    }).sort((a, b) => a.startMin - b.startMin || a.groupName.localeCompare(b.groupName, 'ar'));
    return { date, weekday, isToday: date === MOCK_TODAY, editable: window(date) === 'open', timezone: MOCK_TIMEZONE, sessions: list };
  }

  function roster(m: MeetingRef): SessionRoster | null {
    const g = groups.get(m.groupId);
    if (!g || !visible(g)) return null;
    const held = sessions.get(key(m));
    const slot = g.slots.find((s) => s.weekday === weekdayOf(m.date) && s.startMin === m.startMin);
    if (!held && (!slot || !g.active)) return null;
    const people = new Map<string, Omit<RosterStudent, 'status' | 'markedAt' | 'notice' | 'guest' | 'enrolled'>>();
    for (const s of g.students) people.set(s.id, { id: s.id, code: s.code, name: s.name, grade: s.grade, active: s.active });
    for (const id of held?.marks.keys() ?? []) {
      const s = students.all().find((x) => x.id === id)!;
      if (!people.has(id)) people.set(id, { id, code: s.code, name: s.name, grade: s.grade, active: s.active });
    }
    const list: RosterStudent[] = [...people.values()].map((s) => {
      const mark = held?.marks.get(s.id);
      if (mark) settle(mark);
      return {
        ...s, enrolled: g.students.some((x) => x.id === s.id), guest: mark?.guest ?? false,
        status: mark?.status ?? null, markedAt: mark?.markedAt ?? null, notice: mark?.notice ? { ...mark.notice } : null,
      };
    }).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    const w = window(m.date);
    const counts = countStatuses(list.map((s) => s.status));
    return {
      group: { id: g.id, name: g.name, subject: g.subject, grade: g.grade, active: g.active, branchName: g.branchName, teacherName: g.teacherName },
      date: m.date, weekday: weekdayOf(m.date), startMin: m.startMin,
      endMin: held?.endMin ?? slot!.endMin, roomName: held?.roomName ?? slot!.roomName,
      sessionId: held?.id ?? null, takenAt: held?.takenAt ?? null,
      isToday: m.date === MOCK_TODAY, editable: w === 'open', lockReason: w === 'open' ? null : w, timezone: MOCK_TIMEZONE,
      counts, rate: attendanceRate(counts), students: list,
    };
  }

  /** Same checks as the API, in the same order. */
  function save(m: MeetingRef, marks: Mark[]): Promise<Result<SessionRoster>> {
    const w = window(m.date);
    if (w !== 'open') return fail('ATTENDANCE_LOCKED', { reason: w });
    if (new Set(marks.map((x) => x.studentId)).size !== marks.length) return later({ ok: false, code: 'VALIDATION_FAILED', fields: { marks: ['duplicate'] } });
    const r = roster(m);
    if (!r) return fail('NOT_FOUND');
    const members = new Set(r.students.filter((s) => s.enrolled).map((s) => s.id));
    const outsiders = marks.filter((x) => !members.has(x.studentId) && !x.guest).map((x) => x.studentId);
    if (outsiders.length) return fail('NOT_IN_GROUP', { studentIds: outsiders });
    for (const x of marks) {
      if (members.has(x.studentId)) continue;
      if (!GUEST_STATUSES.includes(x.status)) return later({ ok: false, code: 'VALIDATION_FAILED', fields: { marks: ['guestStatus'] } });
      if (!students.all().find((s) => s.id === x.studentId)?.active) return fail('STUDENT_INACTIVE');
    }
    let held = sessions.get(key(m));
    if (!held) {
      held = { id: `s-${Date.now()}`, takenAt: new Date(NOW).toISOString(), endMin: r.endMin, roomName: r.roomName, marks: new Map() };
      sessions.set(key(m), held);
    }
    const now = new Date(NOW).toISOString();
    for (const x of marks) {
      const prev = held.marks.get(x.studentId);
      const guest = !members.has(x.studentId);
      if (prev && prev.status === x.status && prev.guest === guest) continue;
      let notice = prev?.notice ?? null;
      if (x.status === 'ABSENT' && prev?.status !== 'ABSENT' && m.date === MOCK_TODAY) {
        notice = notice?.status === 'SENT' ? notice : { status: 'PENDING', sendAfter: new Date(NOW + delayMin * 60_000).toISOString(), sentAt: null };
      } else if (prev?.status === 'ABSENT' && x.status !== 'ABSENT' && notice?.status === 'PENDING') {
        notice = { ...notice, status: 'CANCELLED' };
      }
      held.marks.set(x.studentId, { status: x.status, guest, markedAt: now, notice });
    }
    return later({ ok: true, data: roster(m)! });
  }

  return {
    role,
    today: MOCK_TODAY,
    nowMin: NOW_MIN,
    day: (date?: string): Promise<Result<AttendanceDay>> => later({ ok: true, data: day(date) }),
    session: (m: MeetingRef): Promise<Result<SessionRoster>> => {
      const r = roster(m);
      return r ? later({ ok: true, data: r }) : fail('NOT_FOUND');
    },
    /** Synchronous first paint for the wireframe pages. */
    peek: (m: MeetingRef) => roster(m),
    peekDay: (date?: string) => day(date),
    save,
    async byCode(m: MeetingRef, code: number, opts: { guest?: boolean } = {}): Promise<Result<{ student: CodePick; roster: SessionRoster }>> {
      const s = students.all().find((x) => x.code === code);
      if (!s) return later({ ok: false, code: 'NOT_FOUND', fields: { code: ['unknown'] } });
      const student: CodePick = { id: s.id, code: s.code, name: s.name, grade: s.grade, active: s.active };
      const r = await save(m, [{ studentId: s.id, status: 'PRESENT', guest: opts.guest }]);
      if (!r.ok) return r.code === 'NOT_IN_GROUP' ? { ok: false, code: 'NOT_IN_GROUP', details: { student } } : r;
      return { ok: true, data: { student, roster: r.data } };
    },
    month(studentId: string, month = MOCK_TODAY.slice(0, 7)): StudentMonth {
      const records: MonthRecord[] = [];
      for (const [k, s] of sessions) {
        const [groupId, date, start] = k.split('|') as [string, string, string];
        const mark = s.marks.get(studentId);
        if (!mark || !date.startsWith(month)) continue;
        const g = groups.get(groupId)!;
        records.push({ date, startMin: Number(start), endMin: s.endMin, groupId, groupName: g.name, subject: g.subject, status: mark.status, guest: mark.guest });
      }
      records.sort((a, b) => b.date.localeCompare(a.date) || b.startMin - a.startMin);
      const counts = countStatuses(records.map((r) => r.status));
      return { month, counts, rate: attendanceRate(counts), records };
    },
    delay: () => delayMin,
    setDelay: (v: number) => { delayMin = v; },
  };
}

export type AttendanceStore = ReturnType<typeof createAttendanceStore>;

const shared = new Map<string, AttendanceStore>();
/** One store per role per tab, so day → sheet → back keeps what was saved. */
export function attendanceStore(role: 'owner' | 'staff' | 'teacher' = 'owner'): AttendanceStore {
  if (!shared.has(role)) shared.set(role, createAttendanceStore(role));
  return shared.get(role)!;
}
