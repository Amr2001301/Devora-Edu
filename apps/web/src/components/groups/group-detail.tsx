'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Armchair, CalendarDays, CalendarRange, CirclePause, Clock3, Eye, GraduationCap, MapPin, Pencil, Power, Search, UserMinus, UserPlus, Users, Wallet } from 'lucide-react';
import { translateError } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { AttentionBar, Avatar, Breadcrumbs, Button, IconButton, Input, KpiCard, Modal, Pill, SectionCard, Spinner, buttonClass, useToast } from '@/components/ui';
import { StudentCode, useGradeLabel } from '@/components/students/common';
import { cn } from '@/lib/cn';
import { GroupStatus, SeatsMeter, TimeRange, fillLevel, sortByWeek, useWeekdayLabel, weeklyHours } from './common';
import type { GroupDetail, GroupDetailActions, GroupRoutes, GroupStudent, Result, StudentPick } from './types';

type Dialog = { kind: 'add' } | { kind: 'remove'; student: GroupStudent } | { kind: 'deactivate' } | null;

/**
 * W17 — group page (Detail template): hero with subject, grade, teacher and status; KPI strip; students
 * (add by name/code, remove keeps history); weekly times. Teachers get the same page read-only. Pure view.
 */
export function GroupDetailView({ group: g, actions, routes, canManage = true, onChange, fees = false }: {
  group: GroupDetail; actions: GroupDetailActions; routes: GroupRoutes; canManage?: boolean; onChange: (g: GroupDetail) => void;
  /** Show the price (slice 7, managers only: teachers see no money). */
  fees?: boolean;
}) {
  const { t, f, num, date, locale, money } = usePrefs();
  const { show } = useToast();
  const gradeLabel = useGradeLabel();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const level = fillLevel(g.enrolled, g.capacity);
  const hours = weeklyHours(g.slots);

  async function run(call: () => Promise<Result<GroupDetail>>, done: string) {
    setBusy(true);
    const r = await call();
    setBusy(false);
    if (r.ok) { onChange(r.data); setDialog(null); show({ tone: 'success', title: done }); }
    else show({ tone: 'error', title: translateError(r.code, locale) });
    return r;
  }

  return (
    <>
      <section aria-labelledby="group-name" className="surface relative mb-5 overflow-hidden rounded-2xl">
        <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_100%_0%,var(--glow-accent),transparent_55%)] ltr:bg-[radial-gradient(120%_90%_at_0%_0%,var(--glow-accent),transparent_55%)]" />
        <div className="relative flex flex-col gap-5 p-5 sm:p-7">
          <Breadcrumbs items={[{ label: t.nav.groups, href: routes.list }, { label: g.name }]} />
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-center gap-4 sm:gap-5">
              <span aria-hidden className="flex size-16 shrink-0 items-center justify-center rounded-2xl border border-accent/30 bg-gradient-to-br from-accent-soft to-card text-accent-strong shadow-xs">
                <Users className="size-7" />
              </span>
              <div className="min-w-0">
                <h1 id="group-name" className="display text-2xl font-semibold leading-tight text-ink [overflow-wrap:anywhere] sm:text-3xl">{g.name}</h1>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <Pill tone="accent" dot={false}>{g.subject}</Pill>
                  <Pill tone="info" dot={false} icon={<GraduationCap aria-hidden className="size-3.5" />}>{gradeLabel(g.grade)}</Pill>
                  <GroupStatus active={g.active} />
                  <Pill tone="neutral" dot={false} icon={<MapPin aria-hidden className="size-3.5" />}>{g.branchName}</Pill>
                </div>
                <p className="mt-2.5 flex flex-wrap items-center gap-2 text-sm text-ink2">
                  <Avatar name={g.teacherName} size="sm" />
                  <span>{t.groups.teacher}:</span><span className="font-medium text-ink">{g.teacherName}</span>
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 max-sm:[&>*]:grow">
              <Link href={routes.schedule} className={buttonClass('secondary')}><CalendarRange aria-hidden className="size-4" />{t.groups.schedule}</Link>
              {canManage
                ? <Link href={routes.edit(g.id)} className={buttonClass('primary')}><Pencil aria-hidden className="size-4" />{t.group.edit}</Link>
                : <Pill tone="neutral" dot={false} icon={<Eye aria-hidden className="size-3.5" />}>{t.group.readOnly}</Pill>}
            </div>
          </div>
        </div>
      </section>

      {!g.active && (
        <div className="mb-5">
          <AttentionBar icon={<CirclePause />} title={t.group.inactiveTitle} text={t.group.inactiveBanner}>
            {canManage && (
              <Button variant="primary" loading={busy} iconStart={<Power className="size-4" />}
                onClick={() => void run(() => actions.setActive(true), f(t.group.activated, { name: g.name }))}>{t.group.activate}</Button>
            )}
          </AttentionBar>
        </div>
      )}
      {!canManage && <div className="mb-5"><AttentionBar tone="info" icon={<Eye />} title={t.group.readOnly} text={t.group.teacherView} /></div>}

      <dl aria-label={t.group.summaryLabel} className="mb-6 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <KpiCard icon={<Users />} label={t.group.kpiStudents} value={`${num(g.enrolled)}/${num(g.capacity)}`} bar={g.enrolled / Math.max(1, g.capacity)} warn={level !== 'ok'}
          line={level === 'full' ? t.groups.full : level === 'almost' ? t.groups.almostFull : f(t.groups.seatsLeft, { count: num(g.capacity - g.enrolled) })} />
        <KpiCard icon={<Clock3 />} label={t.group.kpiSessions} value={num(g.slots.length)} line={f(t.group.kpiSessionsLine, { hours: num(hours) })} />
        <KpiCard icon={<Armchair />} label={t.group.kpiFree} value={num(Math.max(0, g.capacity - g.enrolled))} line={f(t.group.kpiFreeLine, { capacity: num(g.capacity) })} />
        {fees && canManage ? (
          <KpiCard icon={<Wallet />} label={t.finance.feeTitle} value={g.feeType ? money(g.feeAmount) : '—'}
            line={!g.feeType ? t.finance.feeNoneSub : g.feeType === 'COURSE' ? f(t.finance.unitCOURSE, { n: num(g.installments) }) : t.finance[`fee${g.feeType}`]} />
        ) : <KpiCard icon={<CalendarDays />} label={t.student.kpiSince} value={date(new Date(g.createdAt), { month: 'short' })} line={date(new Date(g.createdAt), { year: 'numeric' })} />}
      </dl>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-8">
          <SectionCard icon={<Users />} title={t.group.studentsTitle} description={t.group.studentsBody} padded={false}
            trailing={canManage && g.active && <Button size="sm" iconStart={<UserPlus className="size-4" />} onClick={() => setDialog({ kind: 'add' })}>{t.group.addStudent}</Button>}>
            <div className="border-b border-line px-5 py-4 sm:px-6"><SeatsMeter enrolled={g.enrolled} capacity={g.capacity} /></div>
            {g.students.length === 0 ? (
              <p className="px-6 py-8 text-center text-sm text-ink2">{t.group.noStudents}</p>
            ) : (
              <ul aria-label={t.group.studentsTitle} className="divide-y divide-line">
                {g.students.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 px-5 py-3 sm:px-6">
                    <Avatar name={s.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      {canManage
                        ? <Link href={routes.student(s.id)} className="block truncate font-medium text-ink hover:text-brand hover:underline">{s.name}</Link>
                        : <p className="truncate font-medium text-ink">{s.name}</p>}
                      <p className="mt-0.5 text-xs text-ink2">{f(t.group.joined, { date: date(new Date(s.joinedAt), { dateStyle: 'medium' }) })}</p>
                    </div>
                    <StudentCode code={s.code} />
                    {canManage && (
                      <IconButton size="sm" label={f(t.group.removeStudent, { name: s.name })} icon={<UserMinus className="size-4" />} onClick={() => setDialog({ kind: 'remove', student: s })} />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </div>

        <aside className="flex min-w-0 flex-col gap-6 lg:col-span-4">
          <ScheduleCard group={g} />
          {canManage && g.active && (
            <SectionCard icon={<Power />} title={t.group.statusCard}>
              <p className="text-sm leading-relaxed text-ink2">{t.group.deactivateBody}</p>
              <Button className="mt-4" variant="danger" iconStart={<CirclePause className="size-4" />} onClick={() => setDialog({ kind: 'deactivate' })}>{t.group.deactivate}</Button>
            </SectionCard>
          )}
        </aside>
      </div>

      <AddStudentDialog open={dialog?.kind === 'add'} group={g} busy={busy} search={actions.searchStudents}
        onClose={() => setDialog(null)}
        onAdd={(s) => void run(() => actions.enroll(s.id), f(t.group.enrolled, { name: s.name }))} />

      <Modal open={dialog?.kind === 'remove'} onClose={() => setDialog(null)} size="sm"
        title={dialog?.kind === 'remove' ? f(t.group.removeTitle, { name: dialog.student.name }) : ''} description={t.group.removeBody}
        footer={dialog?.kind === 'remove' && (<>
          <Button variant="ghost" onClick={() => setDialog(null)}>{t.common.cancel}</Button>
          <Button variant="danger" loading={busy} onClick={() => void run(() => actions.unenroll(dialog.student.id), f(t.group.removed, { name: dialog.student.name }))}>{t.group.removeConfirm}</Button>
        </>)} />

      <Modal open={dialog?.kind === 'deactivate'} onClose={() => setDialog(null)} size="sm" title={f(t.group.deactivateTitle, { name: g.name })} description={t.group.deactivateBody}
        footer={<>
          <Button variant="ghost" onClick={() => setDialog(null)}>{t.common.cancel}</Button>
          <Button variant="danger" loading={busy} onClick={() => void run(() => actions.setActive(false), f(t.group.deactivated, { name: g.name }))}>{t.group.deactivate}</Button>
        </>} />
    </>
  );
}

function ScheduleCard({ group: g }: { group: GroupDetail }) {
  const { t, f, num } = usePrefs();
  const day = useWeekdayLabel();
  return (
    <SectionCard icon={<Clock3 />} title={t.group.scheduleTitle} description={t.group.scheduleBody} padded={false}>
      <ul className="divide-y divide-line">
        {sortByWeek(g.slots).map((s, i) => (
          <li key={i} className="flex items-center gap-3 px-5 py-3.5 sm:px-6">
            <span className="flex size-11 shrink-0 flex-col items-center justify-center rounded-xl border border-line bg-card2 text-xs font-semibold leading-tight text-ink">
              {day(s.weekday)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-ink"><TimeRange startMin={s.startMin} endMin={s.endMin} /></p>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-ink2">
                <MapPin aria-hidden className="size-3.5" />{s.roomName} · {f(t.group.duration, { minutes: num(s.endMin - s.startMin) })}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

/** Search by name or code; shows who is already in, other grades and dropped-out students (disabled, with a word). */
function AddStudentDialog({ open, group, busy, search, onClose, onAdd }: {
  open: boolean; group: GroupDetail; busy: boolean; search: GroupDetailActions['searchStudents']; onClose: () => void; onAdd: (s: StudentPick) => void;
}) {
  const { t, f, num } = usePrefs();
  const gradeLabel = useGradeLabel();
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<StudentPick[] | null>(null);
  const seq = useRef(0);
  const full = group.enrolled >= group.capacity;

  useEffect(() => {
    if (!open) { setQ(''); setHits(null); return; }
    const n = ++seq.current;
    const id = setTimeout(async () => {
      const r = await search(q);
      if (n === seq.current) setHits(r.ok ? r.data : []);
    }, 200);
    return () => clearTimeout(id);
  }, [q, open, search]);

  const inGroup = new Set(group.students.map((s) => s.id));
  return (
    <Modal open={open} onClose={onClose} title={f(t.group.addStudentTitle, { name: group.name })} description={t.group.addStudentBody}>
      {full && <p role="status" className="mb-4 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-ink">{f(t.group.fullHint, { capacity: num(group.capacity) })}</p>}
      <Input label={t.group.searchStudent} hideLabel type="search" autoFocus iconStart={<Search />} placeholder={t.group.searchStudent} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="mt-4 min-h-40">
        {hits === null ? (
          <div className="flex justify-center py-8"><Spinner /></div>
        ) : hits.length === 0 ? (
          <p className="py-8 text-center text-sm text-ink2">{t.group.noResults}</p>
        ) : (
          <ul aria-label={t.group.searchStudent} className="divide-y divide-line rounded-xl border border-line">
            {hits.map((s) => {
              const already = inGroup.has(s.id);
              const blocked = already || !s.active || full;
              return (
                <li key={s.id} className={cn('flex items-center gap-3 px-4 py-2.5', blocked && 'opacity-80')}>
                  <Avatar name={s.name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-ink">{s.name}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-ink2">
                      <bdi dir="ltr" className="tabular">#{s.code}</bdi> · {gradeLabel(s.grade)}
                      {s.grade !== group.grade && <Pill tone="warning" dot={false} className="!px-2 !py-0">{t.group.otherGrade}</Pill>}
                    </p>
                  </div>
                  {already ? <Pill tone="success">{t.group.inGroup}</Pill>
                    : !s.active ? <Pill tone="warning">{t.students.inactive}</Pill>
                    : <Button size="sm" variant="primary" disabled={full} loading={busy} aria-label={`${t.group.add} ${s.name}`} onClick={() => onAdd(s)}>{t.group.add}</Button>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Modal>
  );
}
