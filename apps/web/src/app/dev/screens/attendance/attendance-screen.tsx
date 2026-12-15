'use client';

import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CheckCheck, CloudOff, DoorOpen, ScanLine, Search } from 'lucide-react';
import { usePrefs } from '@/components/providers';
import { ScreenFrame } from '@/components/dev/screen-frame';
import { ATTENDANCE_META, TONE_TEXT, Avatar, Badge, Button, Card, Kbd, useToast, type AttendanceState } from '@/components/ui';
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

  return (
    <ScreenFrame mobileTitle={t.nav.attendance}>
      {offline && (
        <div role="status" className="mb-4 flex items-start gap-3 rounded-lg border border-warning/30 bg-warning-soft p-3 text-sm text-warning">
          <CloudOff aria-hidden className="mt-0.5 size-4 shrink-0" />
          <p><strong className="font-semibold">{t.attendance.syncing}</strong> {t.attendance.offline}</p>
        </div>
      )}

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold">{group.name[locale]}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink2">
            <span>{group.teacher}</span>
            <span className="flex items-center gap-1"><DoorOpen aria-hidden className="size-4" />{group.room}</span>
            <span className="tabular">{time(session.start)} – {time(session.end)}</span>
          </p>
        </div>
        <Button variant="neutral" iconStart={<CheckCheck className="size-4" />} onClick={allPresent} disabled={counts.UNMARKED === 0}>{t.attendance.markAllPresent}</Button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <form onSubmit={byCode} className="flex flex-col gap-2">
            <label htmlFor="code" className="flex items-center gap-2 text-sm font-medium"><ScanLine aria-hidden className="size-4 text-ink2" />{t.attendance.byCode}</label>
            <input
              id="code"
              autoFocus
              value={code}
              onChange={(e) => { setCode(e.target.value); setCodeMsg(null); }}
              placeholder={t.attendance.codePlaceholder}
              inputMode="text"
              className="h-[var(--control-lg)] w-full min-w-0 rounded-md border border-line2 bg-card px-4 text-lg tabular text-ink placeholder:text-md placeholder:text-ink2 focus:border-focus focus:outline-none focus:ring-3 focus:ring-focus/20"
            />
            <p aria-live="polite" className={cn('min-h-5 text-sm', codeMsg === t.attendance.notInGroup ? 'text-danger' : 'text-success')}>{codeMsg}</p>
          </form>
        </Card>
        {/* Phones: the sticky bar already shows the counts, so the list starts higher. */}
        <Card className="hidden md:block lg:col-span-7">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED', 'UNMARKED'] as const).map((k) => {
              const { Icon, tone, key } = ATTENDANCE_META[k];
              return (
                <div key={k} className="rounded-md bg-card2 p-3">
                  <p className={cn('flex items-center gap-1.5 text-xs font-medium', TONE_TEXT[tone])}><Icon aria-hidden className="size-3.5" />{t.attendance[key]}</p>
                  <p className="tabular mt-1 text-xl font-semibold">{num(counts[k])}</p>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-ink2">{t.attendance.shortcuts}</p>
        </Card>
      </div>

      <div className="mt-6 flex items-center gap-3">
        <div className="relative max-w-xs flex-1">
          <Search aria-hidden className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-ink2" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t.students.searchPlaceholder} placeholder={t.students.searchPlaceholder} className="h-10 w-full rounded-sm border border-line2 bg-card ps-9 pe-3 text-sm placeholder:text-ink2 focus:border-focus focus:outline-none" />
        </div>
        <p className="text-sm text-ink2">{f(t.students.count, { count: num(STUDENTS.length) })}</p>
      </div>

      <ul className="mt-4 grid gap-3 pb-28 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" aria-label={t.nav.attendance}>
        {visible.map((s) => {
          const mark = marks[s.id]!;
          return (
            <li key={s.id}>
              <div
                ref={(el) => { tiles.current[s.id] = el; }}
                tabIndex={0}
                onKeyDown={(e) => onTileKey(e, s.id)}
                aria-label={`${s.name}: ${t.attendance[ATTENDANCE_META[mark].key]}`}
                className={cn(
                  'rounded-lg border bg-card p-3 transition-base focus-visible:outline-2 focus-visible:outline-focus',
                  mark === 'UNMARKED' ? 'border-line' : mark === 'PRESENT' ? 'border-success/40' : mark === 'ABSENT' ? 'border-danger/40' : mark === 'LATE' ? 'border-warning/40' : 'border-info/40',
                )}
              >
                <div className="flex items-center gap-3">
                  <Avatar name={s.name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium" title={s.name}>{s.name}</p>
                    <p className="tabular text-xs text-ink2"><bdi dir="ltr">{s.code}</bdi></p>
                  </div>
                  {s.balance > 0 && <Badge size="sm" tone="warning">{t.money.overdue}</Badge>}
                </div>
                <div role="radiogroup" aria-label={s.name} className="mt-3 grid grid-cols-4 gap-1 rounded-md bg-card2 p-1">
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
                          'flex h-9 items-center justify-center gap-1 rounded-sm text-xs font-medium transition-base',
                          on ? cn('bg-card shadow-sm', TONE_TEXT[tone]) : 'text-ink2 hover:text-ink',
                        )}
                      >
                        <Icon aria-hidden className="size-3.5 shrink-0" />
                        <span className="truncate">{t.attendance[key]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {/* Sticky save bar (Form/Detail pattern). */}
      <div className="glass fixed inset-x-0 bottom-0 z-10 border-t border-line md:ps-19 lg:ps-64">
        <div className="mx-auto flex max-w-content flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <p className="text-sm text-ink2">
            {counts.ABSENT > 0 ? f(t.attendance.absentNotice, { count: num(counts.ABSENT) }) : f(t.attendance.summary, { present: num(counts.PRESENT), absent: num(counts.ABSENT), late: num(counts.LATE) })}
          </p>
          <span className="ms-auto hidden items-center gap-1 text-xs text-ink2 md:flex"><Kbd>ح</Kbd><Kbd>غ</Kbd><Kbd>ت</Kbd><Kbd>ع</Kbd></span>
          <Button className="w-full sm:w-auto" variant="primary" size="lg" onClick={save} disabled={counts.UNMARKED === STUDENTS.length}>{t.attendance.saveAttendance}</Button>
        </div>
      </div>
    </ScreenFrame>
  );
}
