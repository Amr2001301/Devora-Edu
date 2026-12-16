'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { LayoutGrid, LogOut, Plus } from 'lucide-react';
import { translateError, type Grade } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { Button, IconButton, Modal, Pill, SectionCard, Spinner, useToast } from '@/components/ui';
import { SeatsMeter, SlotChip, sortByWeek } from '@/components/groups/common';
import { cn } from '@/lib/cn';
import { useGradeLabel } from './common';
import type { JoinableGroup, Result, StudentDetail, StudentGroup, StudentGroupActions } from './types';

/**
 * W4 groups section (slice 5): the groups a student attends now, with their weekly times, plus
 * "add to group" (active groups, same grade first) and "leave". History stays on the server.
 */
export function StudentGroupsCard({ student, actions, groupHref, onChange }: {
  student: StudentDetail; actions: StudentGroupActions; groupHref: (id: string) => string; onChange: (s: StudentDetail) => void;
}) {
  const { t, f, date, locale } = usePrefs();
  const { show } = useToast();
  const [joinOpen, setJoinOpen] = useState(false);
  const [leaving, setLeaving] = useState<StudentGroup | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(call: () => Promise<Result<StudentDetail>>, done: string) {
    setBusy(true);
    const r = await call();
    setBusy(false);
    if (r.ok) { onChange(r.data); show({ tone: 'success', title: done }); return true; }
    show({ tone: 'error', title: translateError(r.code, locale) });
    return false;
  }

  return (
    <>
      <SectionCard icon={<LayoutGrid />} title={t.student.groupsTitle} description={t.student.groupsBody} padded={false}
        trailing={student.active
          ? <Button size="sm" variant="ghost" iconStart={<Plus className="size-4" />} onClick={() => setJoinOpen(true)}>{t.student.joinGroup}</Button>
          : undefined}>
        {student.groups.length ? (
          <ul className="divide-y divide-line">
            {student.groups.map((g) => (
              <li key={g.id} className="flex items-start gap-3 px-5 py-4 sm:px-6">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={groupHref(g.id)} className="font-semibold text-ink underline-offset-4 hover:text-brand hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-focus/30 [overflow-wrap:anywhere]">{g.name}</Link>
                    {!g.active && <Pill tone="warning">{t.groups.inactive}</Pill>}
                  </div>
                  <p className="mt-1 text-sm text-ink2">{[g.subject, g.teacherName, g.branchName].join(' · ')} · {f(t.group.joined, { date: date(new Date(g.joinedAt), { dateStyle: 'medium' }) })}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {sortByWeek(g.slots).map((s, i) => <SlotChip key={i} slot={s} />)}
                  </div>
                </div>
                <IconButton size="sm" label={f(t.student.leaveGroup, { name: g.name })} icon={<LogOut className="size-4" />} onClick={() => setLeaving(g)} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-5 rounded-xl border border-dashed border-line2 px-4 py-5 text-center text-sm text-ink2 sm:m-6">{t.student.noGroups}</p>
        )}
      </SectionCard>

      <JoinGroupDialog
        open={joinOpen} student={student} busy={busy} load={actions.joinable} onClose={() => setJoinOpen(false)}
        onJoin={async (g) => { if (await run(() => actions.join(g.id), f(t.student.joinedGroup, { name: g.name }))) setJoinOpen(false); }}
      />

      <Modal
        open={!!leaving} onClose={() => setLeaving(null)} size="sm"
        title={leaving ? f(t.student.leaveTitle, { name: leaving.name }) : ''} description={t.group.removeBody}
        footer={leaving && <>
          <Button onClick={() => setLeaving(null)}>{t.common.cancel}</Button>
          <Button variant="danger" loading={busy} iconStart={<LogOut className="size-4" />}
            onClick={async () => { if (await run(() => actions.leave(leaving.id), f(t.student.leftGroup, { name: leaving.name }))) setLeaving(null); }}>
            {t.group.removeConfirm}
          </Button>
        </>}
      />
    </>
  );
}

function JoinGroupDialog({ open, student, busy, load, onClose, onJoin }: {
  open: boolean; student: StudentDetail; busy: boolean; load: StudentGroupActions['joinable']; onClose: () => void; onJoin: (g: JoinableGroup) => void;
}) {
  const { t, f } = usePrefs();
  const gradeLabel = useGradeLabel();
  const [groups, setGroups] = useState<JoinableGroup[] | null>(null);

  useEffect(() => {
    if (!open) { setGroups(null); return; }
    let live = true;
    load().then((r) => { if (live) setGroups(r.ok ? r.data : []); });
    return () => { live = false; };
  }, [open, load]);

  const mine = new Set(student.groups.map((g) => g.id));
  const same = (groups ?? []).filter((g) => g.grade === student.grade);
  const other = (groups ?? []).filter((g) => g.grade !== student.grade);

  return (
    <Modal open={open} onClose={onClose} title={f(t.student.joinTitle, { name: student.name })} description={t.student.joinBody}>
      {groups === null ? (
        <div className="flex justify-center py-8"><Spinner /></div>
      ) : groups.length === 0 ? (
        <p className="py-8 text-center text-sm text-ink2">{t.groups.emptyTitle}</p>
      ) : (
        <div className="flex flex-col gap-5">
          {[{ title: t.student.sameGrade, list: same }, { title: t.student.otherGrades, list: other }].filter((s) => s.list.length).map((sec) => (
            <section key={sec.title}>
              <h3 className="mb-2 text-sm font-semibold text-ink2">{sec.title}</h3>
              <ul className="divide-y divide-line rounded-xl border border-line">
                {sec.list.map((g) => <JoinRow key={g.id} g={g} grade={gradeLabel(g.grade as Grade)} already={mine.has(g.id)} busy={busy} onJoin={() => onJoin(g)} />)}
              </ul>
            </section>
          ))}
        </div>
      )}
    </Modal>
  );
}

function JoinRow({ g, grade, already, busy, onJoin }: { g: JoinableGroup; grade: string; already: boolean; busy: boolean; onJoin: () => void }) {
  const { t } = usePrefs();
  const full = g.enrolled >= g.capacity;
  return (
    <li className={cn('flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center', (already || full) && 'opacity-90')}>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-ink [overflow-wrap:anywhere]">{g.name}</p>
        <p className="mt-0.5 text-xs text-ink2">{[g.subject, grade, g.teacherName].join(' · ')}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">{sortByWeek(g.slots).map((s, i) => <SlotChip key={i} slot={s} />)}</div>
        <SeatsMeter enrolled={g.enrolled} capacity={g.capacity} className="mt-2 max-w-60" />
      </div>
      {already ? <Pill tone="success">{t.student.alreadyIn}</Pill>
        : <Button size="sm" variant="primary" disabled={full} loading={busy} aria-label={`${t.student.join} ${g.name}`} onClick={onJoin}>{t.student.join}</Button>}
    </li>
  );
}
