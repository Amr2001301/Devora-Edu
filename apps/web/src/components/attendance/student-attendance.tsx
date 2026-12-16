'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarCheck, ChevronLeft, ChevronRight, UserPlus } from 'lucide-react';
import { usePrefs } from '@/components/providers';
import { AttendanceStatus, Button, IconButton, Pill, ProgressRing, SectionCard, Skeleton } from '@/components/ui';
import { TimeRange } from '@/components/groups/common';
import { CountsMeter, useDayLabel } from './common';
import type { MeetingRef, Result, StudentMonth } from './types';

const SHOWN = 6;
const shift = (month: string, n: number) => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

/**
 * Student profile — the month's attendance (slice 6): rate ring, counts, and every meeting with its
 * status, newest first. Month by month back to the student's history. Pure view.
 */
export function StudentAttendanceCard({ load, thisMonth, sessionHref }: {
  load: (month: string) => Promise<Result<StudentMonth>>; thisMonth: string; sessionHref?: (m: MeetingRef) => string;
}) {
  const { t, f, num, date } = usePrefs();
  const dayLabel = useDayLabel();
  const [month, setMonth] = useState(thisMonth);
  const [data, setData] = useState<StudentMonth | 'loading' | 'error'>('loading');
  const [all, setAll] = useState(false);

  useEffect(() => {
    let live = true;
    setData('loading');
    setAll(false);
    void load(month).then((r) => { if (live) setData(r.ok ? r.data : 'error'); });
    return () => { live = false; };
  }, [load, month]);

  const label = date(new Date(`${month}-15T12:00:00.000Z`), { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const m = typeof data === 'object' ? data : null;
  const records = m ? (all ? m.records : m.records.slice(0, SHOWN)) : [];
  const pct = m?.rate == null ? '—' : `${num(Math.round(m.rate * 100))}%`;

  return (
    <SectionCard icon={<CalendarCheck />} title={t.nav.attendance} description={t.attendance.monthBody} padded={false}
      trailing={
        <div className="flex items-center gap-1">
          <IconButton size="sm" label={t.attendance.prevMonth} icon={<ChevronLeft className="flip-rtl size-4" />} onClick={() => setMonth(shift(month, -1))} />
          <span className="min-w-24 text-center text-sm font-medium text-ink" aria-live="polite">{label}</span>
          <IconButton size="sm" label={t.attendance.nextMonth} icon={<ChevronRight className="flip-rtl size-4" />} disabled={month >= thisMonth} onClick={() => setMonth(shift(month, 1))} />
        </div>
      }>
      {data === 'loading' ? (
        <div aria-busy className="flex flex-col gap-3 p-5 sm:p-6"><Skeleton className="h-20 rounded-xl" /><Skeleton className="h-32 rounded-xl" /></div>
      ) : data === 'error' ? (
        <p className="px-6 py-8 text-center text-sm text-danger">{t.states.errorBody}</p>
      ) : m!.records.length === 0 ? (
        <p className="px-6 py-8 text-center text-sm text-ink2">{t.attendance.monthEmpty}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-5 border-b border-line px-5 py-5 sm:px-6">
            <ProgressRing value={m!.rate ?? 0} size={72} stroke={7} className="text-accent" label={`${t.attendance.kpiRate}: ${pct}`}>
              <span className="display tabular text-md font-semibold text-ink">{pct}</span>
            </ProgressRing>
            <div className="min-w-0 flex-1">
              <p className="text-sm text-ink2">{f(t.attendance.monthLine, { count: num(m!.records.length) })}</p>
              <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <span><span className="tabular font-semibold text-ink">{num(m!.counts.present)}</span> {t.attendance.present}</span>
                <span><span className="tabular font-semibold text-ink">{num(m!.counts.late)}</span> {t.attendance.late}</span>
                <span><span className="tabular font-semibold text-ink">{num(m!.counts.excused)}</span> {t.attendance.excused}</span>
                <span><span className="tabular font-semibold text-ink">{num(m!.counts.absent)}</span> {t.attendance.absent}</span>
              </p>
              <CountsMeter counts={m!.counts} className="mt-2.5" />
            </div>
          </div>
          <ul className="divide-y divide-line">
            {records.map((r) => {
              const ref = { groupId: r.groupId, date: r.date, startMin: r.startMin };
              return (
                <li key={`${r.date}-${r.groupId}-${r.startMin}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 sm:px-6">
                  <div className="w-28 shrink-0">
                    <p className="text-sm font-medium text-ink">{dayLabel(r.date, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
                    <TimeRange startMin={r.startMin} endMin={r.endMin} className="text-xs text-ink2" />
                  </div>
                  <p className="min-w-0 flex-1 truncate text-sm text-ink2" title={r.groupName}>
                    {sessionHref ? <Link href={sessionHref(ref)} className="hover:text-brand">{r.groupName}</Link> : r.groupName}
                  </p>
                  {r.guest && <Pill tone="warning" dot={false} icon={<UserPlus aria-hidden className="size-3.5" />}>{t.attendance.guest}</Pill>}
                  <AttendanceStatus state={r.status} size="sm" />
                </li>
              );
            })}
          </ul>
          {m!.records.length > SHOWN && (
            <div className="border-t border-line px-5 py-3 text-center sm:px-6">
              <Button size="sm" variant="ghost" onClick={() => setAll((v) => !v)}>
                {all ? t.attendance.showLess : f(t.attendance.showAll, { count: num(m!.records.length) })}
              </Button>
            </div>
          )}
        </>
      )}
    </SectionCard>
  );
}
