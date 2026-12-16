/**
 * Weekly schedule rules shared by the API (enforcement) and clients (early warnings).
 * Times are minutes from midnight in the center's time zone; weekdays follow JS `Date#getDay`
 * (0 = Sunday … 6 = Saturday) so they map to calendar dates without a lookup table.
 */
export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** The Egyptian week starts on Saturday: display order for schedules. */
export const WEEK_ORDER: readonly Weekday[] = [6, 0, 1, 2, 3, 4, 5];

export const WEEKDAY_LABELS: Record<Weekday, { ar: string; en: string }> = {
  0: { ar: 'الأحد', en: 'Sunday' },
  1: { ar: 'الاتنين', en: 'Monday' },
  2: { ar: 'التلات', en: 'Tuesday' },
  3: { ar: 'الأربع', en: 'Wednesday' },
  4: { ar: 'الخميس', en: 'Thursday' },
  5: { ar: 'الجمعة', en: 'Friday' },
  6: { ar: 'السبت', en: 'Saturday' },
};

/** A session must last 15 minutes to 6 hours and stay inside one day. */
export const MIN_SLOT_MINUTES = 15;
export const MAX_SLOT_MINUTES = 6 * 60;
export const MAX_SLOTS_PER_GROUP = 7;

export interface Slot {
  weekday: number;
  startMin: number;
  endMin: number;
  roomId: string;
}

export function validSlot(s: Pick<Slot, 'weekday' | 'startMin' | 'endMin'>): boolean {
  const len = s.endMin - s.startMin;
  return (
    Number.isInteger(s.weekday) && s.weekday >= 0 && s.weekday <= 6 &&
    Number.isInteger(s.startMin) && Number.isInteger(s.endMin) &&
    s.startMin >= 0 && s.endMin <= 24 * 60 && len >= MIN_SLOT_MINUTES && len <= MAX_SLOT_MINUTES
  );
}

/** Half-open intervals on the same weekday: 4:00–5:00 and 5:00–6:00 do not overlap. */
export function slotsOverlap(a: Pick<Slot, 'weekday' | 'startMin' | 'endMin'>, b: Pick<Slot, 'weekday' | 'startMin' | 'endMin'>): boolean {
  return a.weekday === b.weekday && a.startMin < b.endMin && b.startMin < a.endMin;
}

/** A slot already booked by another active group. */
export interface BookedSlot extends Slot {
  groupId: string;
  groupName: string;
  teacherId: string;
}

export interface ScheduleConflict {
  kind: 'room' | 'teacher';
  /** Index of the candidate slot that clashes. */
  slot: number;
  groupId: string;
  groupName: string;
  weekday: number;
  startMin: number;
  endMin: number;
}

/**
 * Room and teacher clashes between a group's candidate slots and slots booked by other groups.
 * `selfId` (when editing) is ignored so a group never clashes with itself.
 */
export function findConflicts(candidate: { teacherId: string; slots: Slot[]; selfId?: string }, booked: BookedSlot[]): ScheduleConflict[] {
  const out: ScheduleConflict[] = [];
  candidate.slots.forEach((s, slot) => {
    for (const b of booked) {
      if (b.groupId === candidate.selfId || !slotsOverlap(s, b)) continue;
      const kind = b.roomId === s.roomId ? 'room' : b.teacherId === candidate.teacherId ? 'teacher' : null;
      if (kind) out.push({ kind, slot, groupId: b.groupId, groupName: b.groupName, weekday: b.weekday, startMin: b.startMin, endMin: b.endMin });
    }
  });
  return out;
}

/** Indexes of the group's own slots that overlap each other (a group cannot be in two places at once). */
export function selfOverlaps(slots: Pick<Slot, 'weekday' | 'startMin' | 'endMin'>[]): number[] {
  const bad = new Set<number>();
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      if (slotsOverlap(slots[i]!, slots[j]!)) { bad.add(i); bad.add(j); }
    }
  }
  return [...bad].sort((a, b) => a - b);
}

/** "16:30" for 990 (24-hour, Latin digits: clients format for display). */
export function minutesToHhmm(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

/** 990 for "16:30"; null when not a valid time of day (24:00 is allowed as an end time). */
export function hhmmToMinutes(s: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2]);
  if (min > 59 || h > 24 || (h === 24 && min > 0)) return null;
  return h * 60 + min;
}
