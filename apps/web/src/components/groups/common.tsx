'use client';

import { CircleCheck, CirclePause, Clock3, TriangleAlert } from 'lucide-react';
import { WEEK_ORDER, WEEKDAY_LABELS } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { Pill } from '@/components/ui';
import { cn } from '@/lib/cn';
import type { ConflictInfo, GroupSlot } from './types';

export function useWeekdayLabel() {
  const { locale } = usePrefs();
  return (d: number) => WEEKDAY_LABELS[d as keyof typeof WEEKDAY_LABELS]?.[locale] ?? String(d);
}

/** Saturday first (Egyptian week). */
export const sortByWeek = <T extends { weekday: number; startMin: number }>(slots: T[]) =>
  [...slots].sort((a, b) => WEEK_ORDER.indexOf(a.weekday as never) - WEEK_ORDER.indexOf(b.weekday as never) || a.startMin - b.startMin);

/** "4:00 م – 5:30 م" in one direction-safe run. */
export function TimeRange({ startMin, endMin, className }: { startMin: number; endMin: number; className?: string }) {
  const { time } = usePrefs();
  return <bdi className={cn('tabular whitespace-nowrap', className)}>{time(startMin)} – {time(endMin)}</bdi>;
}

/** One weekly time as a compact chip: day + time (+ room). */
export function SlotChip({ slot, showRoom = false }: { slot: Pick<GroupSlot, 'weekday' | 'startMin' | 'endMin'> & { roomName?: string }; showRoom?: boolean }) {
  const day = useWeekdayLabel();
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-card2 px-2.5 py-1 text-xs text-ink">
      <Clock3 aria-hidden className="size-3.5 text-ink3" />
      <span className="font-semibold">{day(slot.weekday)}</span>
      <TimeRange startMin={slot.startMin} endMin={slot.endMin} className="text-ink2" />
      {showRoom && slot.roomName && <span className="text-ink2">· {slot.roomName}</span>}
    </span>
  );
}

/** Weekly teaching time in hours (one decimal at most). */
export const weeklyHours = (slots: Pick<GroupSlot, 'startMin' | 'endMin'>[]) =>
  Math.round((slots.reduce((sum, s) => sum + (s.endMin - s.startMin), 0) / 60) * 10) / 10;

export type FillLevel = 'ok' | 'almost' | 'full';
export const fillLevel = (enrolled: number, capacity: number): FillLevel =>
  enrolled >= capacity ? 'full' : enrolled / capacity >= 0.85 ? 'almost' : 'ok';

/** Seats bar + "12 من 14" + a word for almost/full (never color alone). */
export function SeatsMeter({ enrolled, capacity, className }: { enrolled: number; capacity: number; className?: string }) {
  const { t, f, num } = usePrefs();
  const level = fillLevel(enrolled, capacity);
  const pct = Math.min(100, Math.round((enrolled / Math.max(1, capacity)) * 100));
  return (
    <div className={cn('min-w-0', className)}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-ink2">{t.groups.seatsLabel}</span>
        <span className="flex items-center gap-1.5">
          {level !== 'ok' && (
            <span className={cn('inline-flex items-center gap-1 font-semibold', level === 'full' ? 'text-danger' : 'text-warning')}>
              <TriangleAlert aria-hidden className="size-3.5" />{level === 'full' ? t.groups.full : t.groups.almostFull}
            </span>
          )}
          <bdi className="tabular font-semibold text-ink">{f(t.groups.seats, { enrolled: num(enrolled), capacity: num(capacity) })}</bdi>
        </span>
      </div>
      <span aria-hidden className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-line">
        <span className={cn('block h-full rounded-full', level === 'full' ? 'bg-danger' : level === 'almost' ? 'bg-warning' : 'bg-accent')} style={{ width: `${pct}%` }} />
      </span>
    </div>
  );
}

export function GroupStatus({ active }: { active: boolean }) {
  const { t } = usePrefs();
  return active
    ? <Pill tone="success" dot={false} icon={<CircleCheck aria-hidden className="size-3.5" />}>{t.groups.active}</Pill>
    : <Pill tone="warning" dot={false} icon={<CirclePause aria-hidden className="size-3.5" />}>{t.groups.inactive}</Pill>;
}

/** One line per clash, in the user's words. */
export function useConflictText() {
  const { t, f, time } = usePrefs();
  const day = useWeekdayLabel();
  return (c: ConflictInfo, roomName: string) => {
    const vars = { day: day(c.weekday), from: time(c.startMin), to: time(c.endMin), group: c.groupName ?? '', room: roomName };
    if (!c.groupName) return f(t.group.conflictHidden, vars);
    return f(c.kind === 'room' ? t.group.conflictRoom : t.group.conflictTeacher, vars);
  };
}
