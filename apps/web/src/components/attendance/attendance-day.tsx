'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { BellRing, CalendarCheck2, CalendarClock, ChevronLeft, ChevronRight, CircleDashed, ClipboardCheck, DoorOpen, Lock, MapPin, Percent, UserRound, Users } from 'lucide-react';
import { OWNER_EDIT_DAYS, addDays, attendanceRate, type AttendanceCounts } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { PageHeader } from '@/components/shell/app-shell';
import { AttentionBar, Button, Card, EmptyState, KpiCard, Pill, Skeleton, Tabs, buttonClass } from '@/components/ui';
import { TimeRange } from '@/components/groups/common';
import { cn } from '@/lib/cn';
import { CountsMeter, useDayLabel } from './common';
import type { AttendanceDay, AttendanceRoutes, DaySession } from './types';

type Phase = 'live' | 'done' | 'soon' | 'later';

/**
 * W18 — the day's sessions (List template). One card per meeting, in time order: what is running now,
 * what was taken (counts + rate), what still needs taking. Day navigation for corrections and history.
 * `nowMin` is the center's clock (minutes from midnight); it only matters on today. Pure view.
 */
export function AttendanceDayView({ day, today, nowMin, routes, onRetry }: {
  day: AttendanceDay | 'loading' | 'error'; today: string; nowMin: number; routes: AttendanceRoutes; onRetry?: () => void;
}) {
  const { t, f, num } = usePrefs();
  const dayLabel = useDayLabel();
  const [branch, setBranch] = useState('all');
  const loading = day === 'loading';
  const data = typeof day === 'object' ? day : null;
  const date = data?.date ?? today;

  const branches = useMemo(() => {
    const seen = new Map<string, string>();
    for (const s of data?.sessions ?? []) seen.set(s.branchId, s.branchName);
    return [...seen.entries()].map(([id, name]) => ({ id, name }));
  }, [data]);
  const sessions = (data?.sessions ?? []).filter((s) => branch === 'all' || s.branchId === branch);
  const phase = (s: DaySession): Phase => {
    if (!data?.isToday) return date < today ? 'done' : 'later';
    if (nowMin >= s.endMin) return 'done';
    if (nowMin >= s.startMin) return 'live';
    return s.startMin - nowMin <= 60 ? 'soon' : 'later';
  };

  const held = sessions.filter((s) => s.counts);
  const total: AttendanceCounts = held.reduce((a, s) => ({
    present: a.present + s.counts!.present, absent: a.absent + s.counts!.absent, late: a.late + s.counts!.late,
    excused: a.excused + s.counts!.excused, unmarked: a.unmarked + s.counts!.unmarked,
  }), { present: 0, absent: 0, late: 0, excused: 0, unmarked: 0 });
  const rate = attendanceRate(total);
  const due = sessions.filter((s) => !s.counts && (phase(s) === 'live' || phase(s) === 'done'));
  const isPast = date < today;

  return (
    <>
      <PageHeader
        title={t.nav.attendance}
        eyebrow={data?.isToday ? t.attendance.dayToday : t.nav.groupDaily}
        description={dayLabel(date)}
        actions={
          <nav aria-label={t.attendance.dayNav} className="flex items-center gap-2">
            <Link href={routes.day(addDays(date, -1))} aria-label={t.attendance.prevDay} title={t.attendance.prevDay} className={buttonClass('secondary', 'md', 'px-3')}>
              <ChevronLeft aria-hidden className="flip-rtl size-4" />
            </Link>
            {date !== today && <Link href={routes.day()} className={buttonClass('secondary')}><CalendarCheck2 aria-hidden className="size-4" />{t.attendance.backToToday}</Link>}
            <Link href={routes.day(addDays(date, 1))} aria-label={t.attendance.nextDay} title={t.attendance.nextDay} className={buttonClass('secondary', 'md', 'px-3')}>
              <ChevronRight aria-hidden className="flip-rtl size-4" />
            </Link>
          </nav>
        }
      />

      <dl aria-label={t.attendance.daySummary} className="mb-6 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <KpiCard loading={loading} icon={<CalendarClock />} label={t.attendance.kpiSessions} value={num(sessions.length)} line={f(t.attendance.kpiSessionsLine, { count: num(held.length) })} />
        <KpiCard loading={loading} icon={<Percent />} label={t.attendance.kpiRate} value={rate === null ? '—' : `${num(Math.round(rate * 100))}%`} bar={rate ?? undefined}
          line={f(t.today.checkedIn, { present: num(total.present + total.late), total: num(total.present + total.late + total.absent + total.excused) })} />
        <KpiCard loading={loading} icon={<BellRing />} label={t.attendance.kpiAbsent} value={num(total.absent)} warn={total.absent > 0} line={t.attendance.kpiAbsentLine} />
        <KpiCard loading={loading} icon={<CircleDashed />} label={t.attendance.kpiDue} value={num(due.length)} warn={due.length > 0} line={t.attendance.kpiDueLine} />
      </dl>

      {data && !data.editable && (
        <div className="mb-5">
          {isPast
            ? <AttentionBar tone="info" icon={<Lock />} title={t.attendance.pastLockedTitle} text={f(t.attendance.pastLockedBody, { days: num(OWNER_EDIT_DAYS) })} />
            : <AttentionBar tone="info" icon={<CalendarClock />} title={t.attendance.futureTitle} text={t.attendance.futureBody} />}
        </div>
      )}

      {branches.length > 1 && (
        <div className="mb-4">
          <Tabs label={t.student.branch} value={branch} onChange={setBranch}
            items={[{ id: 'all', label: t.student.all }, ...branches.map((b) => ({ id: b.id, label: b.name }))]} />
        </div>
      )}

      {day === 'error' ? (
        <Card padded={false}>
          <EmptyState kind="error" title={t.states.errorTitle} body={t.states.errorBody} action={onRetry && <Button variant="secondary" onClick={onRetry}>{t.common.retry}</Button>} />
        </Card>
      ) : loading ? (
        <div aria-busy className="flex flex-col gap-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-32 rounded-2xl" />)}</div>
      ) : sessions.length === 0 ? (
        <Card padded={false}>
          <EmptyState kind="calendar" title={t.attendance.emptyDayTitle} body={t.attendance.emptyDayBody} />
        </Card>
      ) : (
        <ol aria-label={t.attendance.daySessions} className="flex flex-col gap-3">
          {sessions.map((s) => (
            <li key={`${s.groupId}-${s.startMin}`}>
              <SessionCard s={s} phase={phase(s)} editable={data!.editable} isPast={isPast} nowMin={nowMin}
                href={routes.session({ groupId: s.groupId, date, startMin: s.startMin })} />
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

function SessionCard({ s, phase, editable, isPast, nowMin, href }: {
  s: DaySession; phase: Phase; editable: boolean; isPast: boolean; nowMin: number; href: string;
}) {
  const { t, f, num } = usePrefs();
  const c = s.counts;
  const rate = c ? attendanceRate(c) : null;
  const marked = c ? c.present + c.late + c.absent + c.excused : 0;

  const status = {
    live: <Pill tone="accent" icon={<span aria-hidden className="relative flex size-2"><span className="absolute inset-0 animate-ping rounded-full bg-accent opacity-60" /><span className="relative size-2 rounded-full bg-accent" /></span>}>{t.today.inProgress}</Pill>,
    done: <Pill tone="neutral">{t.today.done}</Pill>,
    soon: <Pill tone="info">{f(t.today.startsIn, { min: num(s.startMin - nowMin) })}</Pill>,
    later: <Pill tone="neutral" dot={false}>{t.today.upcoming}</Pill>,
  }[phase];

  let action;
  if (c) action = <Link href={href} className={buttonClass('secondary')}>{editable ? t.attendance.edit : t.attendance.view}</Link>;
  else if (editable) action = <Link href={href} className={buttonClass(phase === 'live' || phase === 'done' ? 'primary' : 'secondary')}><ClipboardCheck aria-hidden className="size-4" />{t.attendance.take}</Link>;
  else if (isPast) action = <Pill tone="warning" icon={<CircleDashed aria-hidden className="size-3.5" />}>{t.attendance.notTaken}</Pill>;
  else action = <Pill tone="neutral" dot={false} icon={<CalendarClock aria-hidden className="size-3.5" />}>{t.attendance.notYet}</Pill>;

  return (
    <article aria-label={s.groupName} className={cn('surface flex flex-col gap-4 rounded-2xl p-4 sm:p-5 lg:flex-row lg:items-center', phase === 'live' && 'ring-1 ring-accent/40')}>
      <div className="flex shrink-0 items-center gap-3 lg:w-40 lg:flex-col lg:items-start lg:gap-2">
        <TimeRange startMin={s.startMin} endMin={s.endMin} className="display text-md font-semibold text-ink" />
        {status}
      </div>
      <div className="min-w-0 flex-1 lg:border-s lg:border-line lg:ps-5">
        <h2 className="truncate text-md font-semibold text-ink" title={s.groupName}>
          <Link href={href} className="hover:text-brand focus-visible:text-brand">{s.groupName}</Link>
        </h2>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-ink2">
          <span className="flex items-center gap-1.5"><UserRound aria-hidden className="size-4 text-ink3" />{s.teacherName}</span>
          <span className="flex items-center gap-1.5"><DoorOpen aria-hidden className="size-4 text-ink3" />{s.roomName}</span>
          <span className="flex items-center gap-1.5"><MapPin aria-hidden className="size-4 text-ink3" />{s.branchName}</span>
          <span className="flex items-center gap-1.5"><Users aria-hidden className="size-4 text-ink3" />{f(t.students.count, { count: num(s.enrolled) })}</span>
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-4 lg:w-[22rem] lg:justify-end">
        {c && (
          <div className="min-w-0 flex-1">
            <p className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-ink2">{f(t.attendance.attendedOf, { present: num(c.present + c.late), total: num(marked) })}</span>
              {rate !== null && <span className="tabular font-semibold text-ink">{num(Math.round(rate * 100))}%</span>}
            </p>
            <CountsMeter counts={c} className="mt-2" />
            {c.absent > 0 && <p className="mt-1.5 flex items-center gap-1.5 text-xs text-danger"><BellRing aria-hidden className="size-3.5" />{f(t.attendance.absentCount, { count: num(c.absent) })}</p>}
          </div>
        )}
        <div className="shrink-0 max-sm:w-full max-sm:[&>*]:w-full">{action}</div>
      </div>
    </article>
  );
}
