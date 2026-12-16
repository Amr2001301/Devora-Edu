'use client';

import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CalendarDays, CheckCheck, Clock, CloudOff, DoorOpen, History, Lock, ScanLine, Search, UserPlus, Users } from 'lucide-react';
import { GUEST_STATUSES, OWNER_EDIT_DAYS, attendanceRate, countStatuses, foldArabic, translateError, type AttendanceStatus } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { ATTENDANCE_META, TONE_TEXT, AttentionBar, Avatar, Breadcrumbs, Button, Kbd, Pill, ProgressRing, useToast, type AttendanceState } from '@/components/ui';
import { StudentCode } from '@/components/students/common';
import { TimeRange } from '@/components/groups/common';
import { cn } from '@/lib/cn';
import { CountsMeter, NoticeChip, useClock, useDayLabel } from './common';
import type { AttendanceRoutes, CodePick, RosterStudent, SessionActions, SessionRoster } from './types';

const CHOICES: AttendanceStatus[] = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'];
/** Keyboard shortcuts on a focused row: Arabic letters + Latin fallbacks (docs/UX.md §ز). */
const KEYS: Record<string, AttendanceStatus> = { 'ح': 'PRESENT', p: 'PRESENT', 'غ': 'ABSENT', a: 'ABSENT', 'ت': 'LATE', l: 'LATE', 'ع': 'EXCUSED', e: 'EXCUSED' };

type CodeMsg = { tone: 'ok' | 'error'; text: string } | { tone: 'guest'; student: CodePick; code: number } | null;
type Filter = 'ALL' | AttendanceState;

/**
 * W2 — take attendance for one meeting (Detail template). Speed target: 30 students in ≤ 30 s via
 * "all present" then the exceptions; or ≤ 3 s per student by code (saved at once). Marks are a local
 * draft until "save", which sends only what changed. Locked meetings are read-only. Pure view.
 */
export function SessionSheet({ roster: r, actions, routes, offline, onChange }: {
  roster: SessionRoster; actions: SessionActions; routes: AttendanceRoutes; offline?: boolean; onChange: (r: SessionRoster) => void;
}) {
  const { t, f, num, locale } = usePrefs();
  const { show } = useToast();
  const dayLabel = useDayLabel();
  const clock = useClock(r.timezone);
  const [draft, setDraft] = useState<Record<string, AttendanceStatus>>({});
  const [code, setCode] = useState('');
  const [codeMsg, setCodeMsg] = useState<CodeMsg>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');
  const [busy, setBusy] = useState<'save' | 'code' | null>(null);
  const rows = useRef<Record<string, HTMLDivElement | null>>({});

  const statusOf = (s: RosterStudent): AttendanceStatus | null => draft[s.id] ?? s.status;
  const changed = Object.keys(draft).filter((id) => draft[id] !== r.students.find((s) => s.id === id)?.status);
  const counts = useMemo(() => countStatuses(r.students.map((s) => draft[s.id] ?? s.status)), [r.students, draft]);
  const rate = attendanceRate(counts);
  const total = r.students.length;
  const marked = total - counts.unmarked;
  const editable = r.editable;

  const set = (id: string, v: AttendanceStatus) => setDraft((d) => ({ ...d, [id]: v }));

  function allPresent() {
    const before = draft;
    setDraft((d) => {
      const next = { ...d };
      for (const s of r.students) if (!statusOf(s)) next[s.id] = 'PRESENT';
      return next;
    });
    show({ tone: 'info', title: t.attendance.markAllPresent, action: { label: t.common.undo, onAction: () => setDraft(before) } });
  }

  async function save() {
    if (!changed.length) return;
    setBusy('save');
    const res = await actions.save(changed.map((id) => ({ studentId: id, status: draft[id]!, guest: r.students.find((s) => s.id === id)?.guest || undefined })));
    setBusy(null);
    if (!res.ok) { show({ tone: 'error', title: translateError(res.code, locale) }); return; }
    setDraft({});
    onChange(res.data);
    const c = res.data.counts;
    show({ tone: 'success', title: t.attendance.saved, body: f(t.attendance.summary, { present: num(c.present), absent: num(c.absent), late: num(c.late) }) });
  }

  async function byCode(guest = false, value = code) {
    const n = Number(value.trim());
    if (!Number.isInteger(n) || n <= 0) { setCodeMsg({ tone: 'error', text: t.attendance.unknownCode }); return; }
    setBusy('code');
    const res = await actions.byCode(n, { guest });
    setBusy(null);
    if (!res.ok) {
      const student = res.details?.student as CodePick | undefined;
      if (res.code === 'NOT_IN_GROUP' && student) setCodeMsg({ tone: 'guest', student, code: n });
      else setCodeMsg({ tone: 'error', text: res.code === 'NOT_FOUND' ? t.attendance.unknownCode : translateError(res.code, locale) });
      return;
    }
    const { student, roster } = res.data;
    setDraft((d) => { const { [student.id]: _, ...rest } = d; return rest; });
    onChange(roster);
    setCode('');
    setCodeMsg({ tone: 'ok', text: guest ? f(t.attendance.addedGuest, { name: student.name }) : f(t.attendance.markedByCode, { name: student.name }) });
    requestAnimationFrame(() => rows.current[student.id]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  }

  function onRowKey(e: KeyboardEvent<HTMLDivElement>, s: RosterStudent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const list = Object.values(rows.current).filter(Boolean) as HTMLDivElement[];
      const i = list.indexOf(e.currentTarget);
      list[i + (e.key === 'ArrowDown' ? 1 : -1)]?.focus();
      return;
    }
    const v = KEYS[e.key.toLowerCase()];
    if (!v || !editable || (s.guest && !GUEST_STATUSES.includes(v))) return;
    e.preventDefault();
    set(s.id, v);
  }

  const term = foldArabic(query.trim());
  const visible = r.students
    .filter((s) => !term || foldArabic(s.name).includes(term) || String(s.code) === query.trim())
    .filter((s) => filter === 'ALL' || (statusOf(s) ?? 'UNMARKED') === filter);
  const FILTERS: { id: Filter; label: string; count: number }[] = [
    { id: 'ALL', label: t.common.all, count: total },
    { id: 'UNMARKED', label: t.attendance.unmarked, count: counts.unmarked },
    { id: 'PRESENT', label: t.attendance.present, count: counts.present },
    { id: 'ABSENT', label: t.attendance.absent, count: counts.absent },
    { id: 'LATE', label: t.attendance.late, count: counts.late },
    { id: 'EXCUSED', label: t.attendance.excused, count: counts.excused },
  ];
  const absentNoNotice = r.students.filter((s) => statusOf(s) === 'ABSENT' && s.notice?.status !== 'SENT').length;
  const summary = f(t.attendance.summary, { present: num(counts.present), absent: num(counts.absent), late: num(counts.late) });
  const saveLabel = changed.length ? f(t.attendance.saveCount, { count: num(changed.length) }) : t.attendance.saveAttendance;

  return (
    <>
      {offline && (
        <div role="status" className="mb-6 flex items-start gap-3 rounded-xl border border-warning/30 bg-warning-soft p-4 text-sm text-warning">
          <CloudOff aria-hidden className="mt-0.5 size-4 shrink-0" />
          <p><strong className="font-semibold">{t.attendance.syncing}</strong> {t.attendance.offline}</p>
        </div>
      )}

      <section aria-labelledby="session-title" className="surface relative mb-5 overflow-hidden rounded-2xl">
        <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_100%_0%,var(--glow-accent),transparent_55%)] ltr:bg-[radial-gradient(120%_90%_at_0%_0%,var(--glow-accent),transparent_55%)]" />
        <div className="relative flex flex-col gap-5 p-5 sm:p-7">
          <Breadcrumbs items={[{ label: t.nav.attendance, href: routes.day(r.date) }, { label: r.group.name }]} />
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0">
              <p className="eyebrow mb-2 flex items-center gap-2">
                {r.isToday && <span aria-hidden className="relative flex size-2"><span className="absolute inset-0 animate-ping rounded-full bg-accent opacity-60" /><span className="relative size-2 rounded-full bg-accent" /></span>}
                {dayLabel(r.date)}
              </p>
              <h1 id="session-title" className="display text-2xl font-semibold leading-tight text-ink [overflow-wrap:anywhere] lg:text-3xl">{r.group.name}</h1>
              <p className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-ink2">
                <span className="flex items-center gap-1.5"><Users aria-hidden className="size-4 text-ink3" />{r.group.teacherName}</span>
                <span className="flex items-center gap-1.5"><DoorOpen aria-hidden className="size-4 text-ink3" />{r.roomName}</span>
                <span className="flex items-center gap-1.5"><Clock aria-hidden className="size-4 text-ink3" /><TimeRange startMin={r.startMin} endMin={r.endMin} /></span>
                <span className="flex items-center gap-1.5"><History aria-hidden className="size-4 text-ink3" />{r.takenAt ? f(t.attendance.takenAt, { time: clock(r.takenAt) }) : t.attendance.notTakenYet}</span>
              </p>
            </div>
            {editable && (
              <Button variant="secondary" iconStart={<CheckCheck className="size-4" />} onClick={allPresent} disabled={counts.unmarked === 0}>{t.attendance.markAllPresent}</Button>
            )}
          </div>
        </div>
      </section>

      {r.lockReason && (
        <div className="mb-5">
          <AttentionBar tone="info" icon={r.lockReason === 'future' ? <CalendarDays /> : <Lock />}
            title={r.lockReason === 'future' ? t.attendance.futureTitle : t.attendance.lockedTitle}
            text={r.lockReason === 'future' ? t.attendance.futureBody : f(t.attendance.pastLockedBody, { days: num(OWNER_EDIT_DAYS) })} />
        </div>
      )}
      {editable && !r.isToday && (
        <div className="mb-5">
          <AttentionBar tone="warning" icon={<History />} title={t.attendance.pastEditTitle} text={t.attendance.pastEditBody} />
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 pb-28 lg:grid-cols-12 lg:pb-0">
        <div className="min-w-0 lg:col-span-8">
          <div className="surface flex flex-col rounded-2xl p-2 sm:flex-row sm:items-center">
            {editable && (
              <form onSubmit={(e) => { e.preventDefault(); void byCode(); }} className="flex min-w-0 flex-1 items-center gap-3 px-3">
                <label htmlFor="code" className="flex shrink-0 items-center text-accent"><ScanLine aria-hidden className="size-5" /><span className="sr-only">{t.attendance.byCode}</span></label>
                <input
                  id="code"
                  autoFocus
                  value={code}
                  onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); setCodeMsg(null); }}
                  placeholder={t.attendance.codePlaceholder}
                  inputMode="numeric"
                  autoComplete="off"
                  disabled={busy === 'code'}
                  className="tabular h-12 w-full min-w-0 bg-transparent text-md text-ink outline-none placeholder:text-ink2"
                />
                <Kbd>Enter</Kbd>
              </form>
            )}
            <div className={cn('relative border-line', editable && 'max-sm:mt-1 max-sm:border-t max-sm:pt-1 sm:w-64 sm:border-s', !editable && 'flex-1')}>
              <Search aria-hidden className="pointer-events-none absolute inset-y-0 start-4 my-auto size-4 text-ink2" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t.students.searchPlaceholder} placeholder={t.students.searchPlaceholder} className="h-12 w-full bg-transparent pe-3 ps-11 text-sm text-ink outline-none placeholder:text-ink2" />
            </div>
          </div>
          <div aria-live="polite" className="min-h-6 px-2 pt-2 text-sm">
            {codeMsg?.tone === 'guest' ? (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-warning">
                <p className="min-w-0 flex-1">{f(t.attendance.notInGroupNamed, { name: codeMsg.student.name })} <span className="text-ink2">{t.attendance.guestHint}</span></p>
                <Button size="sm" variant="secondary" loading={busy === 'code'} iconStart={<UserPlus className="size-4" />} onClick={() => void byCode(true, String(codeMsg.code))}>{t.attendance.addAsGuest}</Button>
              </div>
            ) : codeMsg && <p className={codeMsg.tone === 'error' ? 'text-danger' : 'text-success'}>{codeMsg.text}</p>}
          </div>

          <div role="group" aria-label={t.common.filter} className="mb-3 flex gap-2 overflow-x-auto pb-1">
            {FILTERS.map((fl) => {
              const on = filter === fl.id;
              const meta = fl.id === 'ALL' ? null : ATTENDANCE_META[fl.id];
              return (
                <button key={fl.id} type="button" aria-pressed={on} onClick={() => setFilter(fl.id)}
                  className={cn('inline-flex h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-base',
                    on ? 'border-transparent bg-btn text-btn-ink' : 'border-line bg-card text-ink2 hover:text-ink')}>
                  {meta && <meta.Icon aria-hidden className="size-4" />}
                  {fl.label}
                  <span className={cn('tabular rounded-full px-1.5 text-xs', on ? 'bg-btn-ink/15' : 'bg-card2')}>{num(fl.count)}</span>
                </button>
              );
            })}
          </div>

          <ul className="surface overflow-hidden rounded-2xl" aria-label={t.attendance.roster}>
            {visible.map((s, i) => {
              const mark = statusOf(s);
              const dirty = s.id in draft && draft[s.id] !== s.status;
              const shown = (mark ?? 'UNMARKED') as AttendanceState;
              return (
                <li key={s.id} className="border-t border-line first:border-t-0">
                  <div
                    ref={(el) => { rows.current[s.id] = el; }}
                    tabIndex={0}
                    onKeyDown={(e) => onRowKey(e, s)}
                    aria-label={`${s.name}: ${t.attendance[ATTENDANCE_META[shown].key]}`}
                    className={cn('flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 transition-base hover:bg-card2/60 focus-visible:bg-card2 focus-visible:outline-none sm:px-5',
                      dirty && 'bg-accent-soft/40')}
                  >
                    <span aria-hidden className="tabular hidden w-6 text-xs text-ink2 sm:block">{num(i + 1)}</span>
                    <Avatar name={s.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium" title={s.name}>{s.name}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink2">
                        <StudentCode code={s.code} />
                        {s.guest && <Pill tone="warning" dot={false} icon={<UserPlus aria-hidden className="size-3.5" />}>{t.attendance.guest}</Pill>}
                        {!s.active && <Pill tone="neutral">{t.students.inactive}</Pill>}
                        {dirty && <Pill tone="accent">{t.attendance.unsaved}</Pill>}
                        {!dirty && s.notice && <NoticeChip notice={s.notice} timeZone={r.timezone} />}
                      </div>
                    </div>
                    <div role="radiogroup" aria-label={s.name} aria-disabled={!editable || undefined}
                      className="flex shrink-0 gap-1 rounded-full border border-line bg-card2 p-1 max-sm:w-full max-sm:justify-between">
                      {CHOICES.map((c) => {
                        const { Icon, key, tone } = ATTENDANCE_META[c];
                        const on = mark === c;
                        const allowed = editable && (!s.guest || GUEST_STATUSES.includes(c));
                        return (
                          <button key={c} type="button" role="radio" aria-checked={on} tabIndex={-1} disabled={!allowed}
                            title={s.guest && !GUEST_STATUSES.includes(c) ? t.attendance.guestOnly : undefined}
                            onClick={() => set(s.id, c)}
                            className={cn(
                              'flex h-8 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-medium transition-base disabled:cursor-not-allowed max-sm:flex-1 max-sm:px-1',
                              on ? cn('bg-card shadow-sm ring-1 ring-current/25', TONE_TEXT[tone]) : 'text-ink2 enabled:hover:bg-card enabled:hover:text-ink disabled:opacity-50',
                            )}>
                            <Icon aria-hidden className="size-4 shrink-0" />
                            <span>{t.attendance[key]}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </li>
              );
            })}
            {visible.length === 0 && <li className="px-5 py-10 text-center text-sm text-ink2">{total ? t.students.noMatchTitle : t.attendance.emptyRoster}</li>}
          </ul>
        </div>

        <aside className="hidden lg:col-span-4 lg:block">
          <div className="surface sticky top-24 rounded-2xl p-6">
            <p className="eyebrow">{t.attendance.liveSummary}</p>
            <div className="mt-5 flex items-center gap-5">
              <ProgressRing value={rate ?? 0} size={104} stroke={9} className="text-accent" label={`${t.attendance.kpiRate}: ${rate === null ? '—' : `${num(Math.round(rate * 100))}%`}`}>
                <span className="text-center leading-tight">
                  <span className="display tabular block text-xl font-semibold text-ink">{rate === null ? '—' : `${num(Math.round(rate * 100))}%`}</span>
                  <span className="block text-xs text-ink2">{t.attendance.kpiRate}</span>
                </span>
              </ProgressRing>
              <div className="min-w-0">
                <p className="display tabular text-3xl font-semibold text-ink">{num(marked)}<span className="text-lg text-ink2">/{num(total)}</span></p>
                <p className="mt-1 text-sm text-ink2">{f(t.today.checkedIn, { present: num(marked), total: num(total) })}</p>
              </div>
            </div>
            <dl className="mt-6 flex flex-col gap-1">
              {(['PRESENT', 'LATE', 'EXCUSED', 'ABSENT', 'UNMARKED'] as const).map((k) => {
                const { Icon, tone, key } = ATTENDANCE_META[k];
                const value = counts[key];
                return (
                  <div key={k} className="flex items-center justify-between rounded-md px-2 py-1.5 text-sm">
                    <dt className={cn('flex items-center gap-2', TONE_TEXT[tone])}><Icon aria-hidden className="size-4" /><span className="text-ink">{t.attendance[key]}</span></dt>
                    <dd className="tabular font-semibold text-ink">{num(value)}</dd>
                  </div>
                );
              })}
            </dl>
            <CountsMeter counts={counts} className="mt-4" />
            <NoticeHint today={r.isToday} absent={absentNoNotice} />
            {editable && (
              <>
                <Button className="mt-6" variant="primary" size="lg" block loading={busy === 'save'} onClick={() => void save()} disabled={!changed.length}>{saveLabel}</Button>
                <p className="mt-4 flex flex-wrap items-center justify-center gap-1.5 text-xs text-ink2">
                  {(locale === 'ar' ? ['ح', 'غ', 'ت', 'ع'] : ['P', 'A', 'L', 'E']).map((k) => <Kbd key={k}>{k}</Kbd>)}
                  <span className="ms-1">{t.attendance.shortcutsShort}</span>
                </p>
              </>
            )}
          </div>
        </aside>
      </div>

      {editable && changed.length > 0 && (
        <div role="region" aria-label={t.attendance.unsaved} className="glass fixed inset-x-0 bottom-0 z-10 border-t border-line md:start-19 lg:hidden">
          <div className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
            <p className="text-sm text-ink2">{summary}</p>
            <Button className="w-full sm:ms-auto sm:w-auto" variant="primary" size="lg" loading={busy === 'save'} onClick={() => void save()} disabled={!changed.length}>{saveLabel}</Button>
          </div>
        </div>
      )}
    </>
  );
}

function NoticeHint({ today, absent }: { today: boolean; absent: number }) {
  const { t, f, num } = usePrefs();
  if (!today) return <p className="mt-4 rounded-md bg-card2 p-3 text-sm text-ink2">{t.attendance.noNoticePast}</p>;
  if (!absent) return null;
  return <p className="mt-4 rounded-md bg-info-soft p-3 text-sm text-info">{f(t.attendance.absentNotice, { count: num(absent) })}</p>;
}
