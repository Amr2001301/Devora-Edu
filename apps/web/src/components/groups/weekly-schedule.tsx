'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { MapPin, Plus } from 'lucide-react';
import { WEEK_ORDER } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { PageHeader } from '@/components/shell/app-shell';
import { Button, Card, EmptyState, Select, Skeleton, Tabs, buttonClass } from '@/components/ui';
import { cn } from '@/lib/cn';
import { TimeRange, useWeekdayLabel } from './common';
import type { GroupBranch, GroupListItem, GroupRoutes, RoomOption, TeacherOption } from './types';

interface Block {
  key: string; groupId: string; name: string; subject: string; teacherName: string; roomId: string; roomName: string;
  weekday: number; startMin: number; endMin: number; lane: number; lanes: number;
}

/** Subject → one of a few tones (decoration only: every block also says its subject in words). */
const TONES = [
  'border-accent/40 bg-accent-soft text-accent-strong',
  'border-info/40 bg-info-soft text-info',
  'border-warning/40 bg-warning-soft text-warning',
  'border-line2 bg-card2 text-ink',
  'border-danger/30 bg-danger-soft text-danger',
];
const toneOf = (subject: string) => TONES[[...subject].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % TONES.length]!;

/** Overlapping sessions of one day side by side: greedy lanes, each block knows how many lanes its cluster uses. */
function layDay(items: Omit<Block, 'lane' | 'lanes'>[]): Block[] {
  const sorted = [...items].sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);
  const out: Block[] = [];
  let cluster: Block[] = [];
  let clusterEnd = -1;
  const flush = () => { const n = Math.max(1, ...cluster.map((b) => b.lane + 1)); cluster.forEach((b) => (b.lanes = n)); out.push(...cluster); cluster = []; };
  for (const it of sorted) {
    if (it.startMin >= clusterEnd && cluster.length) flush();
    const used = new Set(cluster.filter((b) => b.endMin > it.startMin).map((b) => b.lane));
    let lane = 0;
    while (used.has(lane)) lane++;
    cluster.push({ ...it, lane, lanes: 1 });
    clusterEnd = Math.max(clusterEnd, it.endMin);
  }
  if (cluster.length) flush();
  return out;
}

/**
 * W11 — weekly schedule (Dashboard template): Saturday-first week grid of active groups for one branch,
 * filtered by teacher or room. Overlapping sessions (different rooms) sit side by side. Phones get day
 * tabs with an agenda. Pure view.
 */
export function WeeklySchedule({ groups, branches, rooms, teachers, routes, canManage = true, today = new Date().getDay() }: {
  groups: GroupListItem[] | 'loading' | 'error';
  branches: GroupBranch[];
  rooms: RoomOption[];
  teachers: TeacherOption[];
  routes: GroupRoutes;
  canManage?: boolean;
  /** Weekday shown first on phones (0 = Sunday). */
  today?: number;
}) {
  const { t, f, num, time } = usePrefs();
  const day = useWeekdayLabel();
  const [branchId, setBranchId] = useState(branches[0]?.id ?? '');
  const [teacherId, setTeacherId] = useState('');
  const [roomId, setRoomId] = useState('');
  const [mobileDay, setMobileDay] = useState(String(today));
  const list = Array.isArray(groups) ? groups : [];

  const blocks = useMemo(() => {
    const raw = list
      .filter((g) => g.active && (!branchId || g.branchId === branchId) && (!teacherId || g.teacherId === teacherId))
      .flatMap((g) => g.slots.filter((s) => !roomId || s.roomId === roomId).map((s, i) => ({
        key: `${g.id}-${i}`, groupId: g.id, name: g.name, subject: g.subject, teacherName: g.teacherName,
        roomId: s.roomId, roomName: s.roomName, weekday: s.weekday, startMin: s.startMin, endMin: s.endMin,
      })));
    return Object.fromEntries(WEEK_ORDER.map((d) => [d, layDay(raw.filter((b) => b.weekday === d))])) as Record<number, Block[]>;
  }, [list, branchId, teacherId, roomId]);

  const all = Object.values(blocks).flat();
  const startHour = all.length ? Math.min(9, Math.floor(Math.min(...all.map((b) => b.startMin)) / 60)) : 9;
  const endHour = all.length ? Math.max(21, Math.ceil(Math.max(...all.map((b) => b.endMin)) / 60)) : 21;
  const span = (endHour - startHour) * 60;
  const hours = Array.from({ length: endHour - startHour }, (_, i) => startHour + i);
  const label = (b: Block) => f(t.schedule.session, { group: b.name, teacher: b.teacherName, room: b.roomName, from: time(b.startMin), to: time(b.endMin) });

  const filters = (
    <div className="mb-5 flex flex-wrap items-end gap-3">
      {branches.length > 1 && (
        <Select label={t.groups.branch} className="w-48 [&>label]:sr-only" value={branchId}
          options={branches.map((b) => ({ value: b.id, label: b.name }))} onChange={(e) => { setBranchId(e.target.value); setRoomId(''); }} />
      )}
      <Select label={t.groups.teacher} className="w-48 [&>label]:sr-only" value={teacherId} placeholder={t.groups.allTeachers}
        options={teachers.map((x) => ({ value: x.id, label: x.name }))} onChange={(e) => setTeacherId(e.target.value)} />
      <Select label={t.groups.room} className="w-48 [&>label]:sr-only" value={roomId} placeholder={t.schedule.allRooms}
        options={rooms.filter((r) => r.branchId === branchId && r.active).map((r) => ({ value: r.id, label: r.name }))} onChange={(e) => setRoomId(e.target.value)} />
      <p className="ms-auto text-sm text-ink2">{f(t.schedule.sessions, { count: num(all.length) })}</p>
    </div>
  );

  return (
    <>
      <PageHeader
        crumbs={[{ label: t.nav.groups, href: routes.list }, { label: t.schedule.title }]}
        title={t.schedule.title}
        description={t.schedule.description}
        actions={canManage ? <Link href={routes.create} className={buttonClass('primary')}><Plus aria-hidden className="size-4" />{t.groups.new}</Link> : undefined}
      />
      {groups === 'error' ? (
        <Card padded={false}><EmptyState kind="error" title={t.states.errorTitle} body={t.states.errorBody} /></Card>
      ) : groups === 'loading' ? (
        <Skeleton className="h-[32rem] rounded-2xl" />
      ) : (
        <>
          {filters}
          {all.length === 0 ? (
            <Card padded={false}>
              <EmptyState kind="search" title={t.schedule.emptyWeek} body={t.groups.noMatchBody}
                action={(teacherId || roomId) ? <Button onClick={() => { setTeacherId(''); setRoomId(''); }}>{t.common.all}</Button> : undefined} />
            </Card>
          ) : (
            <>
              {/* Desktop: week grid. */}
              <section aria-label={t.schedule.grid} className="surface hidden overflow-hidden rounded-2xl lg:block">
                <div className="grid grid-cols-[5rem_repeat(7,minmax(0,1fr))] border-b border-line bg-card2/60">
                  <span />
                  {WEEK_ORDER.map((d) => (
                    <p key={d} className={cn('px-2 py-3 text-center text-sm font-semibold', d === today ? 'text-accent-strong' : 'text-ink')}>
                      {day(d)}
                      <span className="block text-xs font-regular text-ink2">{f(t.schedule.sessions, { count: num(blocks[d]!.length) })}</span>
                    </p>
                  ))}
                </div>
                <div className="grid grid-cols-[5rem_repeat(7,minmax(0,1fr))]">
                  <div aria-hidden className="relative border-e border-line" style={{ height: `${hours.length * 4}rem` }}>
                    {hours.map((h, i) => (
                      <span key={h} className="absolute inset-x-0 -translate-y-1/2 whitespace-nowrap px-2 text-end text-xs tabular text-ink2" style={{ top: `${(i / hours.length) * 100}%` }}>
                        {i === 0 ? '' : time(h * 60)}
                      </span>
                    ))}
                  </div>
                  {WEEK_ORDER.map((d) => (
                    <div key={d} className={cn('relative border-e border-line last:border-e-0', d === today && 'bg-accent-soft/20')}>
                      {hours.map((h, i) => (
                        <span key={h} aria-hidden className="absolute inset-x-0 border-t border-line/70" style={{ top: `${(i / hours.length) * 100}%` }} />
                      ))}
                      <ul aria-label={day(d)}>
                        {blocks[d]!.map((b) => (
                          <li key={b.key} className="absolute p-0.5"
                            style={{
                              top: `${((b.startMin - startHour * 60) / span) * 100}%`,
                              height: `${((b.endMin - b.startMin) / span) * 100}%`,
                              insetInlineStart: `${(b.lane / b.lanes) * 100}%`,
                              width: `${100 / b.lanes}%`,
                            }}>
                            <Link href={routes.detail(b.groupId)} title={label(b)}
                              className={cn('flex h-full flex-col gap-0.5 overflow-hidden rounded-lg border px-2 py-1.5 text-xs leading-tight shadow-xs transition-base hover:shadow-md focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-focus/40', toneOf(b.subject))}>
                              <span className="sr-only">{b.name}، </span>
                              <span className="truncate font-semibold">{b.subject}</span>
                              <TimeRange startMin={b.startMin} endMin={b.endMin} className="truncate text-ink" />
                              <span className="truncate text-ink2">{b.teacherName}</span>
                              <span className="truncate text-ink2">{b.roomName}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>

              {/* Phones and tablets: day tabs + agenda. */}
              <div className="lg:hidden">
                <Tabs label={t.schedule.dayTabs} value={mobileDay} onChange={setMobileDay}
                  items={WEEK_ORDER.map((d) => ({ id: String(d), label: day(d), count: blocks[d]!.length }))} />
                <ul aria-label={day(Number(mobileDay))} className="mt-4 flex flex-col gap-3">
                  {blocks[Number(mobileDay)]!.length === 0 && <li className="surface rounded-2xl px-5 py-8 text-center text-sm text-ink2">{t.schedule.emptyDay}</li>}
                  {[...blocks[Number(mobileDay)]!].sort((a, b) => a.startMin - b.startMin).map((b) => (
                    <li key={b.key}>
                      <Link href={routes.detail(b.groupId)} className="surface flex items-stretch gap-4 rounded-2xl p-4 transition-base hover:shadow-md">
                        <span className={cn('w-1.5 shrink-0 rounded-full border', toneOf(b.subject))} aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold text-ink"><TimeRange startMin={b.startMin} endMin={b.endMin} /></span>
                          <span className="mt-1 block truncate text-sm text-ink">{b.name}</span>
                          <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink2">
                            <span>{b.teacherName}</span>
                            <span className="inline-flex items-center gap-1"><MapPin aria-hidden className="size-3.5" />{b.roomName}</span>
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}
