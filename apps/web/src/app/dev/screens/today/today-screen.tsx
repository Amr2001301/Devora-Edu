'use client';

import Link from 'next/link';
import { ArrowRight, BellRing, CalendarCheck2, CircleCheck, Clock, DoorOpen, TrendingUp, UserPlus, Wallet } from 'lucide-react';
import { usePrefs } from '@/components/providers';
import { ScreenFrame, parseState } from '@/components/dev/screen-frame';
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, Skeleton } from '@/components/ui';
import { KPIS, STUDENTS, TODAY_SESSIONS, CENTER, CURRENT_USER, type MockSession } from '@/mock/data';
import { cn } from '@/lib/cn';

/** W1 — "Today" (Dashboard template): one main number, the next action, and short "next" lists. */
export function TodayScreen({ state }: { state?: string }) {
  const { t, f, locale, money, time, num, date } = usePrefs();
  const view = parseState(state);
  const next = TODAY_SESSIONS.find((s) => s.status !== 'done')!;
  const absent = STUDENTS.filter((s) => s.attendance === 'ABSENT').slice(0, 5);
  const overdue = STUDENTS.filter((s) => s.balance > 0).sort((a, b) => b.balance - a.balance).slice(0, 5);
  const delta = Math.round(((KPIS.collectedToday - KPIS.collectedYesterday) / KPIS.collectedYesterday) * 100);

  return (
    <ScreenFrame mobileTitle={t.nav.today}>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ink2">{date(new Date('2026-12-15T10:00:00Z'), { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1 className="mt-1 text-2xl font-semibold">{f(t.today.greeting, { name: CURRENT_USER.name.split(' ')[0]! })}</h1>
          <p className="mt-1 text-ink2">{f(t.today.subtitle, { branch: CENTER.branches[0]!.name })}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button iconStart={<UserPlus className="size-4" />}>{t.today.newStudent}</Button>
          <Link href="/dev/screens/collect"><Button variant="neutral" iconStart={<Wallet className="size-4" />}>{t.money.collect}</Button></Link>
        </div>
      </div>

      {view === 'error' ? (
        <Card padded={false}><EmptyState kind="error" title={t.states.errorTitle} body={t.states.errorBody} action={<Button>{t.common.retry}</Button>} /></Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12" aria-busy={view === 'loading' || undefined}>
          {/* The one main number on this screen. */}
          <Card className="lg:col-span-5">
            <p className="text-sm font-medium text-ink2">{t.today.collectedToday}</p>
            {view === 'loading' ? <Skeleton className="mt-3 h-10 w-48" /> : (
              <>
                <p className="tabular mt-2 text-2xl font-semibold text-ink">{money(KPIS.collectedToday)}</p>
                <p className="mt-2 flex items-center gap-1.5 text-sm text-success">
                  <TrendingUp aria-hidden className="flip-rtl size-4" />
                  <span className="tabular">{num(delta)}%</span>
                  <span className="text-ink2">{t.today.vsYesterday}</span>
                </p>
              </>
            )}
            <div className="mt-6 grid grid-cols-2 gap-3 border-t border-line pt-5">
              <div>
                <p className="text-xs text-ink2">{t.today.absences}</p>
                <p className="tabular mt-1 text-lg font-semibold">{view === 'loading' ? '—' : num(KPIS.absencesToday)}</p>
              </div>
              <div>
                <p className="text-xs text-ink2">{t.money.overdue}</p>
                <p className="tabular mt-1 text-lg font-semibold">{view === 'loading' ? '—' : `${num(KPIS.overdueStudents)} ${t.common.students}`}</p>
              </div>
            </div>
          </Card>

          {/* The next action. */}
          <Card className="relative overflow-hidden lg:col-span-7">
            {view === 'empty' ? (
              <EmptyState kind="calendar" className="py-6" title={t.today.noSessionsTitle} body={t.today.noSessionsBody} action={<Button>{t.today.openSchedule}</Button>} />
            ) : view === 'loading' ? (
              <div className="space-y-3"><Skeleton className="h-4 w-32" /><Skeleton className="h-7 w-2/3" /><Skeleton className="h-4 w-1/2" /><Skeleton className="mt-6 h-12 w-48" /></div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium text-ink2">{t.today.next}</p>
                  <Badge tone={next.status === 'inProgress' ? 'accent' : 'info'} icon={<Clock aria-hidden />}>
                    {next.status === 'inProgress' ? t.today.inProgress : f(t.today.startsIn, { min: 35 })}
                  </Badge>
                </div>
                <h2 className="mt-3 text-xl font-semibold">{next.group.name[locale]}</h2>
                <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink2">
                  <span>{next.group.teacher}</span>
                  <span className="flex items-center gap-1"><DoorOpen aria-hidden className="size-4" />{next.group.room}</span>
                  <span className="tabular">{time(next.start)} – {time(next.end)}</span>
                </p>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Link href="/dev/screens/attendance">
                    <Button variant="primary" size="lg" iconStart={<CalendarCheck2 className="size-5" />}>{t.today.takeAttendance}</Button>
                  </Link>
                  <span className="text-sm text-ink2">{num(next.group.enrolled)} {t.common.students}</span>
                </div>
              </>
            )}
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader title={t.today.sessionsToday} action={<Button size="sm" variant="ghost">{t.common.viewAll}</Button>} />
            {view === 'empty' ? <p className="py-6 text-center text-sm text-ink2">{t.today.noSessionsTitle}</p> : (
              <ol className="flex flex-col">
                {TODAY_SESSIONS.map((s) => <SessionRow key={s.id} s={s} loading={view === 'loading'} />)}
              </ol>
            )}
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader title={t.today.overdue} description={view === 'loading' ? undefined : `${money(KPIS.overdueTotal)} · ${num(KPIS.overdueStudents)} ${t.common.students}`} action={<Button size="sm" variant="ghost" iconEnd={<ArrowRight className="flip-rtl size-4" />}>{t.common.viewAll}</Button>} />
            {view === 'empty' ? (
              <p className="flex items-center justify-center gap-2 py-6 text-sm text-success"><CircleCheck aria-hidden className="size-4" />{t.parent.allPaid}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-line">
                {overdue.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 py-3">
                    {view === 'loading' ? <Skeleton className="h-8 w-full" /> : (
                      <>
                        <Avatar name={s.name} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{s.name}</p>
                          <p className="truncate text-xs text-ink2">{s.parentName} · <span dir="ltr">{s.parentPhone}</span></p>
                        </div>
                        <span className="tabular text-sm font-medium text-danger">{money(s.balance)}</span>
                        <Button size="sm" variant="secondary" iconStart={<BellRing className="size-4" />} className="max-sm:hidden">{t.today.remind}</Button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="lg:col-span-12">
            <CardHeader title={t.today.absences} description={t.attendance.absentNotice.replace('{count}', num(absent.length))} />
            <div className="flex flex-wrap gap-2">
              {absent.map((s) => (
                <span key={s.id} className="inline-flex items-center gap-2 rounded-full border border-line bg-card2 py-1 pe-3 ps-1 text-sm">
                  <Avatar name={s.name} size="sm" />
                  <span className="max-w-48 truncate">{s.name}</span>
                </span>
              ))}
            </div>
          </Card>
        </div>
      )}
    </ScreenFrame>
  );
}

function SessionRow({ s, loading }: { s: MockSession; loading: boolean }) {
  const { t, locale, time } = usePrefs();
  if (loading) return <li className="py-3"><Skeleton className="h-10 w-full" /></li>;
  const tone = s.status === 'done' ? 'neutral' : s.status === 'inProgress' ? 'accent' : 'info';
  return (
    <li className="flex items-center gap-4 border-t border-line py-3 first:border-t-0">
      <span className={cn('tabular w-16 shrink-0 text-sm', s.status === 'done' ? 'text-ink2' : 'font-medium text-ink')}>{time(s.start)}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{s.group.name[locale]}</p>
        <p className="truncate text-xs text-ink2">{s.group.teacher} · {s.group.room}</p>
      </div>
      <Badge size="sm" tone={tone}>{t.today[s.status]}</Badge>
    </li>
  );
}
