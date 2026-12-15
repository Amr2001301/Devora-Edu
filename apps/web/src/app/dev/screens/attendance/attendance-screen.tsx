'use client';

import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { BellRing, CheckCheck, Clock, CloudOff, DoorOpen, ScanLine, Search, Users, Wallet } from 'lucide-react';
import { usePrefs } from '@/components/providers';
import { ScreenFrame } from '@/components/dev/screen-frame';
import { ATTENDANCE_META, TONE_TEXT, Avatar, Button, Kbd, Meter, ProgressRing, useToast, type AttendanceState } from '@/components/ui';
import { GROUPS, STUDENTS, TODAY_SESSIONS } from '@/mock/data';
import { cn } from '@/lib/cn';

const CHOICES: Exclude<AttendanceState, 'UNMARKED'>[] = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'];
/** Keyboard shortcuts: Arabic letters + Latin fallbacks (docs/UX.md §ز). */
const KEYS: Record<string, AttendanceState> = { 'ح': 'PRESENT', p: 'PRESENT', 'غ': 'ABSENT', a: 'ABSENT', 'ت': 'LATE', l: 'LATE', 'ع': 'EXCUSED', e: 'EXCUSED' };

/**
 * W2 — take attendance for one session (Detail template). Speed target: 30 students in ≤ 30 s
 * via "all present" then exceptions; or ≤ 3 s per student by code.
 */
export function AttendanceScreen({ offline }: { offline: boolean }) {
  const { t, f, locale, time, num } = usePrefs();
  const { show } = useToast();
  const session = TODAY_SESSIONS[1]!;
  const group = GROUPS[0]!;
  const [marks, setMarks] = useState<Record<string, AttendanceState>>(() => Object.fromEntries(STUDENTS.map((s) => [s.id, 'UNMARKED'])));
  const [code, setCode] = useState('');
  const [codeMsg, setCodeMsg] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'ALL' | AttendanceState>('ALL');
  const tiles = useRef<Record<string, HTMLDivElement | null>>({});

  const counts = useMemo(() => {
    const c = { PRESENT: 0, ABSENT: 0, LATE: 0, EXCUSED: 0, UNMARKED: 0 };
    for (const v of Object.values(marks)) c[v] += 1;
    return c;
  }, [marks]);
  const visible = STUDENTS.filter((s) => !query || s.name.includes(query) || s.code.toLowerCase().includes(query.toLowerCase()));

  const set = (id: string, v: AttendanceState) => setMarks((m) => ({ ...m, [id]: v }));

  function allPresent() {
    const before = marks;
    setMarks((m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v === 'UNMARKED' ? 'PRESENT' : v])));
    show({ tone: 'info', title: t.attendance.markAllPresent, action: { label: t.common.undo, onAction: () => setMarks(before) } });
  }

  function byCode(e: React.FormEvent) {
    e.preventDefault();
    const s = STUDENTS.find((x) => x.code.toLowerCase() === code.trim().toLowerCase() || x.code.slice(2) === code.trim());
    if (!s) { setCodeMsg(t.attendance.notInGroup); return; }
    set(s.id, 'PRESENT');
    setCodeMsg(`${s.name} — ${t.attendance.present}`);
    setCode('');
    tiles.current[s.id]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function onTileKey(e: KeyboardEvent, id: string) {
    const v = KEYS[e.key.toLowerCase()];
    if (v) { e.preventDefault(); set(id, v); }
  }

  function save() {
    show({
      title: t.attendance.saved,
      body: f(t.attendance.summary, { present: num(counts.PRESENT), absent: num(counts.ABSENT), late: num(counts.LATE) }),
      action: { label: t.common.undo, onAction: () => {} },
    });
  }

  const marked = STUDENTS.length - counts.UNMARKED;
  const attended = counts.PRESENT + counts.LATE;
  const FILTERS: { id: 'ALL' | AttendanceState; label: string; count: number }[] = [
    { id: 'ALL', label: t.common.all, count: STUDENTS.length },
    { id: 'UNMARKED', label: t.attendance.unmarked, count: counts.UNMARKED },
    { id: 'PRESENT', label: t.attendance.present, count: counts.PRESENT },
    { id: 'ABSENT', label: t.attendance.absent, count: counts.ABSENT },
    { id: 'LATE', label: t.attendance.late, count: counts.LATE },
  ];
  const rows = visible.filter((s) => filter === 'ALL' || marks[s.id] === filter);
  const summary = counts.ABSENT > 0
    ? f(t.attendance.absentNotice, { count: num(counts.ABSENT) })
    : f(t.attendance.summary, { present: num(counts.PRESENT), absent: num(counts.ABSENT), late: num(counts.LATE) });

  return (
    <ScreenFrame mobileTitle={t.nav.attendance}>
      {offline && (
        <div role="status" className="mb-6 flex items-start gap-3 rounded-xl border border-warning/30 bg-warning-soft p-4 text-sm text-warning">
          <CloudOff aria-hidden className="mt-0.5 size-4 shrink-0" />
          <p><strong className="font-semibold">{t.attendance.syncing}</strong> {t.attendance.offline}</p>
        </div>
      )}

      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow mb-2 flex items-center gap-2">
            <span aria-hidden className="relative flex size-2"><span className="absolute inset-0 animate-ping rounded-full bg-accent opacity-60" /><span className="relative size-2 rounded-full bg-accent" /></span>
            {t.nav.attendance} · {t.today.inProgress}
          </p>
          <h1 className="display text-2xl font-semibold lg:text-3xl">{group.name[locale]}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink2">
            <span className="flex items-center gap-1.5"><Users aria-hidden className="size-4 text-ink3" />{group.teacher}</span>
            <span className="flex items-center gap-1.5"><DoorOpen aria-hidden className="size-4 text-ink3" />{group.room}</span>
            <span className="flex items-center gap-1.5"><Clock aria-hidden className="size-4 text-ink3" /><span className="tabular">{time(session.start)} – {time(session.end)}</span></span>
          </p>
        </div>
        <Button variant="neutral" iconStart={<CheckCheck className="size-4" />} onClick={allPresent} disabled={counts.UNMARKED === 0}>{t.attendance.markAllPresent}</Button>
      </div>

      <div className="grid grid-cols-1 gap-6 pb-28 lg:grid-cols-12 lg:pb-0">
        <div className="min-w-0 lg:col-span-8">
          {/* Command bar: scan/type a code (the fastest path), or search the roster. */}
          <div className="surface flex flex-col rounded-2xl p-2 sm:flex-row sm:items-center">
            <form onSubmit={byCode} className="flex min-w-0 flex-1 items-center gap-3 px-3">
              <label htmlFor="code" className="flex shrink-0 items-center text-accent"><ScanLine aria-hidden className="size-5" /><span className="sr-only">{t.attendance.byCode}</span></label>
              <input
                id="code"
                autoFocus
                value={code}
                onChange={(e) => { setCode(e.target.value); setCodeMsg(null); }}
                placeholder={t.attendance.codePlaceholder}
                inputMode="text"
                autoComplete="off"
                className="tabular h-12 w-full min-w-0 bg-transparent text-md text-ink outline-none placeholder:text-ink2"
              />
              <Kbd>Enter</Kbd>
            </form>
            <div className="relative border-line max-sm:mt-1 max-sm:border-t max-sm:pt-1 sm:w-64 sm:border-s">
              <Search aria-hidden className="pointer-events-none absolute inset-y-0 start-4 my-auto size-4 text-ink2" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t.students.searchPlaceholder} placeholder={t.students.searchPlaceholder} className="h-12 w-full bg-transparent pe-3 ps-11 text-sm text-ink outline-none placeholder:text-ink2" />
            </div>
          </div>
          <p aria-live="polite" className={cn('min-h-6 px-2 pt-2 text-sm', codeMsg === t.attendance.notInGroup ? 'text-danger' : 'text-success')}>{codeMsg}</p>

          {/* Filter chips (icon + text + count). */}
          <div role="group" aria-label={t.common.filter} className="mb-3 flex gap-2 overflow-x-auto pb-1">
            {FILTERS.map((fl) => {
              const on = filter === fl.id;
              const meta = fl.id === 'ALL' ? null : ATTENDANCE_META[fl.id];
              return (
                <button
                  key={fl.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setFilter(fl.id)}
                  className={cn('inline-flex h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-base',
                    on ? 'border-transparent bg-btn text-btn-ink' : 'border-line bg-card text-ink2 hover:text-ink')}
                >
                  {meta && <meta.Icon aria-hidden className="size-4" />}
                  {fl.label}
                  <span className={cn('tabular rounded-full px-1.5 text-xs', on ? 'bg-btn-ink/15' : 'bg-card2')}>{num(fl.count)}</span>
                </button>
              );
            })}
          </div>

          {/* Roster: one calm list; each row carries its own segmented status control. */}
          <ul className="surface overflow-hidden rounded-2xl" aria-label={t.nav.attendance}>
            {rows.map((s, i) => {
              const mark = marks[s.id]!;
              return (
                <li key={s.id} className="border-t border-line first:border-t-0">
                  <div
                    ref={(el) => { tiles.current[s.id] = el; }}
                    tabIndex={0}
                    onKeyDown={(e) => onTileKey(e, s.id)}
                    aria-label={`${s.name}: ${t.attendance[ATTENDANCE_META[mark].key]}`}
                    className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 transition-base hover:bg-card2/60 focus-visible:bg-card2 focus-visible:outline-none sm:px-5"
                  >
                    <span aria-hidden className="tabular hidden w-6 text-xs text-ink2 sm:block">{num(i + 1)}</span>
                    <Avatar name={s.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium" title={s.name}>{s.name}</p>
                      <p className="flex items-center gap-2 text-xs text-ink2">
                        <bdi dir="ltr" className="tabular">{s.code}</bdi>
                        {s.balance > 0 && <span className="flex items-center gap-1 text-warning"><Wallet aria-hidden className="size-3" />{t.money.overdue}</span>}
                      </p>
                    </div>
                    <div role="radiogroup" aria-label={s.name} className="flex shrink-0 gap-1 rounded-full border border-line bg-card2 p-1 max-sm:w-full max-sm:justify-between">
                      {CHOICES.map((c) => {
                        const { Icon, key, tone } = ATTENDANCE_META[c];
                        const on = mark === c;
                        return (
                          <button
                            key={c}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            tabIndex={-1}
                            onClick={() => set(s.id, c)}
                            className={cn(
                              'flex h-8 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-medium transition-base max-sm:flex-1 max-sm:px-1',
                              on ? cn('bg-card shadow-sm ring-1 ring-current/25', TONE_TEXT[tone]) : 'text-ink2 hover:bg-card hover:text-ink',
                            )}
                          >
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
            {rows.length === 0 && <li className="px-5 py-10 text-center text-sm text-ink2">{t.students.noMatchTitle}</li>}
          </ul>
        </div>

        {/* Live summary + save (desktop). Sticky so the save action never scrolls away. */}
        <aside className="hidden lg:col-span-4 lg:block">
          <div className="surface sticky top-24 rounded-2xl p-6">
            <p className="eyebrow">{t.attendance.liveSummary}</p>
            <div className="mt-5 flex items-center gap-5">
              <ProgressRing value={attended / STUDENTS.length} size={104} stroke={9} className="text-accent" label={f(t.today.checkedIn, { present: num(attended), total: num(STUDENTS.length) })}>
                <span className="text-center leading-tight">
                  <span className="display tabular block text-xl font-semibold text-ink">{num(Math.round((attended / STUDENTS.length) * 100))}%</span>
                  <span className="block text-xs text-ink2">{t.attendance.present}</span>
                </span>
              </ProgressRing>
              <div className="min-w-0">
                <p className="display tabular text-3xl font-semibold text-ink">{num(marked)}<span className="text-lg text-ink2">/{num(STUDENTS.length)}</span></p>
                <p className="mt-1 text-sm text-ink2">{f(t.today.checkedIn, { present: num(marked), total: num(STUDENTS.length) })}</p>
              </div>
            </div>

            <dl className="mt-6 flex flex-col gap-1">
              {(['PRESENT', 'LATE', 'EXCUSED', 'ABSENT', 'UNMARKED'] as const).map((k) => {
                const { Icon, tone, key } = ATTENDANCE_META[k];
                return (
                  <div key={k} className="flex items-center justify-between rounded-md px-2 py-1.5 text-sm">
                    <dt className={cn('flex items-center gap-2', TONE_TEXT[tone])}><Icon aria-hidden className="size-4" /><span className="text-ink">{t.attendance[key]}</span></dt>
                    <dd className="tabular font-semibold text-ink">{num(counts[k])}</dd>
                  </div>
                );
              })}
            </dl>
            <Meter
              className="mt-4"
              label={t.nav.attendance}
              parts={[
                { value: counts.PRESENT, className: 'bg-accent', label: `${num(counts.PRESENT)} ${t.attendance.present}` },
                { value: counts.LATE, className: 'bg-warning', label: `${num(counts.LATE)} ${t.attendance.late}` },
                { value: counts.EXCUSED, className: 'bg-info', label: `${num(counts.EXCUSED)} ${t.attendance.excused}` },
                { value: counts.ABSENT, className: 'bg-danger', label: `${num(counts.ABSENT)} ${t.attendance.absent}` },
              ]}
            />
            {counts.ABSENT > 0 && <p className="mt-4 flex items-start gap-2 rounded-md bg-info-soft p-3 text-sm text-info"><BellRing aria-hidden className="mt-0.5 size-4 shrink-0" />{summary}</p>}
            <Button className="mt-6" variant="primary" size="lg" block onClick={save} disabled={marked === 0}>{t.attendance.saveAttendance}</Button>
            <p className="mt-4 flex flex-wrap items-center justify-center gap-1.5 text-xs text-ink2">
              {(locale === 'ar' ? ['ح', 'غ', 'ت', 'ع'] : ['P', 'A', 'L', 'E']).map((k) => <Kbd key={k}>{k}</Kbd>)}
              <span className="ms-1">{t.attendance.shortcutsShort}</span>
            </p>
          </div>
        </aside>
      </div>

      {/* Phones/tablets: sticky save bar with the live summary. */}
      <div className="glass fixed inset-x-0 bottom-0 z-10 border-t border-line md:start-19 lg:hidden">
        <div className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <p className="text-sm text-ink2">{summary}</p>
          <Button className="w-full sm:ms-auto sm:w-auto" variant="primary" size="lg" onClick={save} disabled={marked === 0}>{t.attendance.saveAttendance}</Button>
        </div>
      </div>
    </ScreenFrame>
  );
}
