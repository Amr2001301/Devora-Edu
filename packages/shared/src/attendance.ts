/**
 * Attendance rules shared by the API, the web and (later) the mobile app.
 * Dates are calendar days in the center's time zone, written YYYY-MM-DD.
 */

export const ATTENDANCE_STATUSES = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

/** A guest (not enrolled in the group) is only ever recorded as attending. */
export const GUEST_STATUSES: readonly AttendanceStatus[] = ['PRESENT', 'LATE'];

/** How far back the owner may still record or correct attendance. Others: today only. */
export const OWNER_EDIT_DAYS = 30;

/** Delay before an absence notice goes out, so a mistaken "absent" can be corrected first. */
export const ABSENCE_DELAY_DEFAULT = 15;
export const ABSENCE_DELAY_MAX = 240;

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a real calendar day written YYYY-MM-DD. */
export function isDay(s: string): boolean {
  const m = DAY.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

/** The calendar day `at` falls on in `timeZone`. */
export function dayIn(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}

/** Minutes since midnight of `at` in `timeZone`. */
export function minuteIn(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get('hour') * 60 + get('minute');
}

/** 0 = Sunday … 6 = Saturday (same as GroupSlot.weekday). */
export function weekdayOf(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

/** Whole days from `a` to `b` (positive when b is later). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/** Offset of `timeZone` from UTC at instant `at`, in minutes (Cairo summer: +180). */
function offsetMinutes(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((asUtc - at.getTime()) / 60_000);
}

/** The UTC instants where `day` starts and ends (exclusive) in `timeZone`; DST-safe. */
export function dayBounds(day: string, timeZone: string): { start: Date; end: Date } {
  const at = (d: string) => {
    const guess = Date.parse(`${d}T00:00:00Z`);
    let t = guess - offsetMinutes(new Date(guess), timeZone) * 60_000;
    t = guess - offsetMinutes(new Date(t), timeZone) * 60_000;
    return new Date(t);
  };
  return { start: at(day), end: at(addDays(day, 1)) };
}

export type EditWindow = 'open' | 'future' | 'closed';

/** Whether attendance on `day` can be recorded or changed now. */
export function editWindow(day: string, today: string, isOwner: boolean): EditWindow {
  const back = daysBetween(day, today);
  if (back < 0) return 'future';
  if (back === 0) return 'open';
  return isOwner && back <= OWNER_EDIT_DAYS ? 'open' : 'closed';
}

export interface AttendanceCounts { present: number; absent: number; late: number; excused: number; unmarked: number }

export function countStatuses(statuses: (AttendanceStatus | null)[]): AttendanceCounts {
  const c: AttendanceCounts = { present: 0, absent: 0, late: 0, excused: 0, unmarked: 0 };
  for (const s of statuses) {
    if (s === 'PRESENT') c.present++;
    else if (s === 'ABSENT') c.absent++;
    else if (s === 'LATE') c.late++;
    else if (s === 'EXCUSED') c.excused++;
    else c.unmarked++;
  }
  return c;
}

/** Attendance rate: attended (present + late) over marked, excused left out. Null when nothing counts. */
export function attendanceRate(c: AttendanceCounts): number | null {
  const base = c.present + c.late + c.absent;
  return base ? (c.present + c.late) / base : null;
}
