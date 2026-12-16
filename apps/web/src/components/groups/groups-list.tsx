'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarRange, CircleAlert, Clock3, GraduationCap, LayoutGrid, MapPin, Plus, Search, Users } from 'lucide-react';
import { foldArabic, type Grade } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { PageHeader } from '@/components/shell/app-shell';
import { Avatar, Button, Card, EmptyState, Input, KpiCard, Pill, Select, Skeleton, Tabs, buttonClass } from '@/components/ui';
import { useGradeLabel, useGradeOptions } from '@/components/students/common';
import { GroupStatus, SeatsMeter, SlotChip, fillLevel, sortByWeek, weeklyHours } from './common';
import type { GroupBranch, GroupListItem, GroupRoutes, TeacherOption } from './types';

type Status = 'all' | 'active' | 'inactive';

/**
 * W10 — groups (List template): KPI strip, status tabs, search and filters, then one card per group
 * (subject, grade, teacher, weekly times, seats). A center has tens of groups, so filtering is local.
 * `canManage` hides the create action for teachers. Pure view.
 */
export function GroupsList({ groups, teachers, branches, routes, canManage = true, onRetry }: {
  groups: GroupListItem[] | 'loading' | 'error';
  teachers: TeacherOption[];
  branches: GroupBranch[];
  routes: GroupRoutes;
  canManage?: boolean;
  onRetry?: () => void;
}) {
  const { t, f, num } = usePrefs();
  const gradeOptions = useGradeOptions();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<Status>('active');
  const [grade, setGrade] = useState<Grade | ''>('');
  const [teacherId, setTeacherId] = useState('');
  const [branchId, setBranchId] = useState('');
  const list = Array.isArray(groups) ? groups : [];
  const multiBranch = branches.length > 1;

  const base = useMemo(() => {
    const needle = foldArabic(q.trim());
    return list.filter((g) =>
      (!needle || foldArabic(`${g.name} ${g.subject} ${g.teacherName}`).includes(needle)) &&
      (!grade || g.grade === grade) && (!teacherId || g.teacherId === teacherId) && (!branchId || g.branchId === branchId));
  }, [list, q, grade, teacherId, branchId]);
  const shown = base.filter((g) => (status === 'active' ? g.active : status === 'inactive' ? !g.active : true));

  const active = list.filter((g) => g.active);
  const seats = active.reduce((s, g) => s + g.capacity, 0);
  const taken = active.reduce((s, g) => s + g.enrolled, 0);
  const full = active.filter((g) => fillLevel(g.enrolled, g.capacity) === 'full').length;
  const sessions = active.reduce((s, g) => s + g.slots.length, 0);
  const hours = weeklyHours(active.flatMap((g) => g.slots));
  const loading = groups === 'loading';
  const filtered = !!(q || grade || teacherId || branchId);

  const create = canManage && <Link href={routes.create} className={buttonClass('primary')}><Plus aria-hidden className="size-4" />{t.groups.new}</Link>;

  return (
    <>
      <PageHeader
        eyebrow={`${t.nav.groupDaily} · ${t.nav.groups}`}
        title={t.groups.title}
        description={loading ? t.common.loading : f(t.groups.count, { count: num(active.length) })}
        actions={<div className="flex flex-wrap gap-2">
          <Link href={routes.schedule} className={buttonClass('secondary')}><CalendarRange aria-hidden className="size-4" />{t.groups.schedule}</Link>
          {create}
        </div>}
      />

      <dl aria-label={t.groups.summaryLabel} className="mb-6 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <KpiCard loading={loading} icon={<LayoutGrid />} label={t.groups.kpiActive} value={num(active.length)} line={f(t.groups.kpiActiveLine, { count: num(list.length) })} />
        <KpiCard loading={loading} icon={<Users />} label={t.groups.kpiSeats} value={`${num(seats ? Math.round((taken / seats) * 100) : 0)}%`}
          bar={seats ? taken / seats : 0} line={f(t.groups.kpiSeatsLine, { enrolled: num(taken), capacity: num(seats) })} />
        <KpiCard loading={loading} icon={<CircleAlert />} label={t.groups.kpiFull} value={num(full)} warn={full > 0} line={t.groups.kpiFullLine} />
        <KpiCard loading={loading} icon={<Clock3 />} label={t.groups.kpiWeekly} value={num(sessions)} line={f(t.groups.kpiWeeklyLine, { hours: num(hours) })} />
      </dl>

      {groups === 'error' ? (
        <Card padded={false}>
          <EmptyState kind="error" title={t.states.errorTitle} body={t.states.errorBody} action={onRetry && <Button onClick={onRetry}>{t.common.retry}</Button>} />
        </Card>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-end gap-3">
            <Tabs
              label={t.groups.statusLabel} value={status} onChange={(v) => setStatus(v as Status)}
              items={[
                { id: 'active', label: t.groups.tabActive, count: base.filter((g) => g.active).length },
                { id: 'inactive', label: t.groups.tabInactive, count: base.filter((g) => !g.active).length },
                { id: 'all', label: t.common.all, count: base.length },
              ]}
            />
            <Input label={t.groups.searchPlaceholder} hideLabel type="search" placeholder={t.groups.searchPlaceholder} iconStart={<Search />}
              className="min-w-60 flex-1 sm:max-w-sm" value={q} onChange={(e) => setQ(e.target.value)} />
            <Select label={t.groups.teacher} className="w-44 [&>label]:sr-only" value={teacherId} placeholder={t.groups.allTeachers}
              options={teachers.map((x) => ({ value: x.id, label: x.name }))} onChange={(e) => setTeacherId(e.target.value)} />
            <Select label={t.groups.grade} className="w-44 [&>label]:sr-only" value={grade} placeholder={t.groups.allGrades}
              options={gradeOptions} onChange={(e) => setGrade(e.target.value as Grade | '')} />
            {multiBranch && (
              <Select label={t.groups.branch} className="w-44 [&>label]:sr-only" value={branchId} placeholder={t.groups.allBranches}
                options={branches.map((b) => ({ value: b.id, label: b.name }))} onChange={(e) => setBranchId(e.target.value)} />
            )}
          </div>

          {loading ? (
            <div aria-busy className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2].map((i) => <Skeleton key={i} className="h-60 rounded-2xl" />)}
            </div>
          ) : shown.length === 0 ? (
            <Card padded={false}>
              {list.length === 0 ? (
                <EmptyState kind="students" title={t.groups.emptyTitle} body={t.groups.emptyBody} action={create || undefined} />
              ) : (
                <EmptyState kind="search" title={t.groups.noMatchTitle} body={t.groups.noMatchBody}
                  action={filtered ? <Button onClick={() => { setQ(''); setGrade(''); setTeacherId(''); setBranchId(''); }}>{t.common.all}</Button> : undefined} />
              )}
            </Card>
          ) : (
            <ul aria-label={t.groups.list} className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {shown.map((g) => <GroupCard key={g.id} group={g} href={routes.detail(g.id)} multiBranch={multiBranch} />)}
            </ul>
          )}
        </>
      )}
    </>
  );
}

function GroupCard({ group: g, href, multiBranch }: { group: GroupListItem; href: string; multiBranch: boolean }) {
  const { t, f } = usePrefs();
  const gradeLabel = useGradeLabel();
  return (
    <li className="surface group relative flex min-w-0 flex-col overflow-hidden rounded-2xl transition-base hover:-translate-y-0.5 hover:shadow-md">
      <span aria-hidden className={g.active ? 'h-1 bg-gradient-to-l from-accent/70 to-brand/50' : 'h-1 bg-line2'} />
      <div className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="display text-md font-semibold leading-snug text-ink [overflow-wrap:anywhere]">
              {/* The whole card is clickable through this link's stretched area. */}
              <Link href={href} aria-label={f(t.groups.open, { name: g.name })} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-2xl focus-visible:after:ring-3 focus-visible:after:ring-focus/30">
                {g.name}
              </Link>
            </h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Pill tone="accent" dot={false}>{g.subject}</Pill>
              <Pill tone="info" dot={false} icon={<GraduationCap aria-hidden className="size-3.5" />}>{gradeLabel(g.grade)}</Pill>
              {multiBranch && <Pill tone="neutral" dot={false} icon={<MapPin aria-hidden className="size-3.5" />}>{g.branchName}</Pill>}
            </div>
          </div>
          <GroupStatus active={g.active} />
        </div>
        <p className="flex items-center gap-2.5 text-sm">
          <Avatar name={g.teacherName} size="sm" />
          <span className="min-w-0">
            <span className="block text-xs text-ink2">{t.groups.teacher}</span>
            <span className="block truncate font-medium text-ink">{g.teacherName}</span>
          </span>
        </p>
        <div className="flex flex-wrap gap-1.5">
          {sortByWeek(g.slots).map((s, i) => <SlotChip key={i} slot={s} showRoom />)}
        </div>
        <SeatsMeter className="mt-auto" enrolled={g.enrolled} capacity={g.capacity} />
      </div>
    </li>
  );
}
