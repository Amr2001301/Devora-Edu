'use client';

import Link from 'next/link';
import {
  ArrowRight, BellRing, Check, Phone, CalendarCheck2, CircleCheck, Clock, DoorOpen, Receipt, TrendingDown, TrendingUp, UserCheck, UserPlus, UserX, Users, Wallet,
} from 'lucide-react';
import { usePrefs } from '@/components/providers';
import { ScreenFrame, parseState } from '@/components/dev/screen-frame';
import { Avatar, Badge, Button, buttonClass, useToast, Card, CardHeader, EmptyState, Meter, ProgressRing, Skeleton, Sparkline } from '@/components/ui';
import { KPIS, STUDENTS, TODAY_SESSIONS, CENTER, CURRENT_USER, type MockSession, type MockStudent } from '@/mock/data';
import { cn } from '@/lib/cn';
import { telHref, whatsappHref } from '@/lib/contact';
import { WhatsAppIcon } from '@/components/icons/whatsapp';
import { useState } from 'react';

const NOW = new Date('2026-12-15T10:00:00Z');

/** W1 — "Today" (Dashboard template): one hero number, the next action, then short "what needs me" lists. */
export function TodayScreen({ state }: { state?: string }) {
  const { t, f, locale, money, time, num, date } = usePrefs();
  const view = parseState(state);
  const loading = view === 'loading';
  const next = TODAY_SESSIONS.find((s) => s.status !== 'done')!;
  const absent = STUDENTS.filter((s) => s.attendance === 'ABSENT').slice(0, 6);
  const overdue = STUDENTS.filter((s) => s.balance > 0).sort((a, b) => b.balance - a.balance).slice(0, 5);
  const delta = Math.round(((KPIS.collectedToday - KPIS.collectedYesterday) / KPIS.collectedYesterday) * 100);
  const monthShare = KPIS.monthCollected / KPIS.monthTarget;
  const days = KPIS.week.map((_, i) => date(new Date(NOW.getTime() - (6 - i) * 864e5), { weekday: 'short' }));

  return (
    <ScreenFrame mobileTitle={t.nav.today}>
      {/* Greeting + the two most common actions. */}
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow">{date(NOW, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1 className="display mt-2 text-2xl font-semibold sm:text-3xl">{f(t.today.greeting, { name: CURRENT_USER.name.split(' ')[0]! })}</h1>
          <p className="mt-2 text-ink2">{f(t.today.subtitle, { branch: CENTER.branches[0]!.name })}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button iconStart={<UserPlus className="size-4" />}>{t.today.newStudent}</Button>
          <Link href="/dev/screens/collect"><Button variant="neutral" iconStart={<Wallet className="size-4" />}>{t.money.collect}</Button></Link>
        </div>
      </div>

      {view === 'error' ? (
        <Card padded={false}><EmptyState kind="error" title={t.states.errorTitle} body={t.states.errorBody} action={<Button>{t.common.retry}</Button>} /></Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6" aria-busy={loading || undefined}>
          {/* Hero: the one main number, navy in both themes. */}
          <section data-theme="dark" aria-labelledby="hero-label" className="surface-hero relative isolate overflow-hidden rounded-3xl p-6 sm:p-8 lg:col-span-8">
            <div aria-hidden className="texture-grid pointer-events-none absolute inset-0 -z-10 opacity-60" />
            <div className="flex flex-wrap items-start justify-between gap-6">
              <div className="min-w-0">
                <p id="hero-label" className="eyebrow flex items-center gap-2"><Receipt aria-hidden className="size-3.5 text-accent" />{t.today.collectedToday}</p>
                {loading ? <Skeleton className="mt-4 h-12 w-64" /> : (
                  <p className="display display-xl tabular mt-3 text-3xl font-semibold text-ink sm:text-4xl">{money(KPIS.collectedToday)}</p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                  <Badge size="sm" tone="success" icon={<TrendingUp aria-hidden className="flip-rtl" />}>
                    <bdi dir="ltr" className="tabular">+{num(delta)}%</bdi>
                  </Badge>
                  <span className="text-ink2">{t.today.vsYesterday}</span>
                  <span aria-hidden className="text-ink3">·</span>
                  <span className="text-ink2">{f(t.today.receipts, { count: num(KPIS.receiptsToday) })}</span>
                </div>
              </div>
              {/* Month progress */}
              <div className="flex items-center gap-4 rounded-xl border border-line bg-card/60 p-4 backdrop-blur-xs">
                <ProgressRing value={monthShare} size={64} stroke={6} className="text-accent" label={`${num(Math.round(monthShare * 100))}% ${t.today.monthTarget}`}>
                  <span className="tabular text-sm font-semibold text-ink">{num(Math.round(monthShare * 100))}%</span>
                </ProgressRing>
                <div className="leading-tight">
                  <p className="eyebrow">{t.today.monthProgress}</p>
                  <p className="tabular mt-1.5 text-md font-semibold text-ink">{money(KPIS.monthCollected)}</p>
                  <p className="mt-0.5 text-xs text-ink2">{t.today.monthTarget} · <span className="tabular">{money(KPIS.monthTarget)}</span></p>
                </div>
              </div>
            </div>

            <div className="mt-8">
              {loading ? <Skeleton className="h-24 w-full" /> : (
                <Sparkline values={KPIS.week} className="text-accent" label={`${t.today.last7Days}: ${KPIS.week.map((v) => money(v)).join('، ')}`} />
              )}
              <div className="mt-3 flex justify-between text-xs text-ink2" aria-hidden>
                {days.map((d, i) => <span key={i} className={cn(i === days.length - 1 && 'font-medium text-ink')}>{d}</span>)}
              </div>
            </div>
          </section>

          {/* The next action. */}
          <Card className="flex flex-col lg:col-span-4">
            {view === 'empty' ? (
              <EmptyState kind="calendar" className="my-auto py-6" title={t.today.noSessionsTitle} body={t.today.noSessionsBody} action={<Button>{t.today.openSchedule}</Button>} />
            ) : loading ? (
              <div className="space-y-3"><Skeleton className="h-4 w-32" /><Skeleton className="h-7 w-2/3" /><Skeleton className="h-4 w-1/2" /><Skeleton className="mt-6 h-12 w-full" /></div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3">
                  <p className="eyebrow">{t.today.next}</p>
                  {next.status === 'inProgress' ? (
                    <Badge size="sm" tone="accent" icon={<span aria-hidden className="relative flex size-2"><span className="absolute inset-0 animate-ping rounded-full bg-accent opacity-60" /><span className="relative size-2 rounded-full bg-accent" /></span>}>
                      {t.today.inProgress}
                    </Badge>
                  ) : (
                    <Badge size="sm" tone="info" icon={<Clock aria-hidden />}>{f(t.today.startsIn, { min: 35 })}</Badge>
                  )}
                </div>
                <h2 className="mt-4 text-xl font-semibold leading-snug">{next.group.name[locale]}</h2>
                <dl className="mt-4 grid gap-2.5 text-sm text-ink2">
                  <div className="flex items-center gap-2.5"><dt className="sr-only">{t.students.name}</dt><Users aria-hidden className="size-4 text-ink3" /><dd>{next.group.teacher}</dd></div>
                  <div className="flex items-center gap-2.5"><dt className="sr-only">{t.today.room}</dt><DoorOpen aria-hidden className="size-4 text-ink3" /><dd>{next.group.room}</dd></div>
                  <div className="flex items-center gap-2.5"><dt className="sr-only">{t.common.today}</dt><Clock aria-hidden className="size-4 text-ink3" /><dd className="tabular">{time(next.start)} – {time(next.end)}</dd></div>
                </dl>
                {next.present !== undefined && (
                  <div className="mt-5">
                    <Meter
                      label={t.nav.attendance}
                      parts={[
                        { value: next.present, className: 'bg-accent', label: `${num(next.present)} ${t.attendance.present}` },
                        { value: next.absent ?? 0, className: 'bg-danger', label: `${num(next.absent ?? 0)} ${t.attendance.absent}` },
                        { value: next.group.enrolled - next.present - (next.absent ?? 0), className: 'bg-line2', label: t.attendance.unmarked },
                      ]}
                    />
                    <p className="mt-2 text-xs text-ink2">{f(t.today.checkedIn, { present: num(next.present), total: num(next.group.enrolled) })}</p>
                  </div>
                )}
                <Link href="/dev/screens/attendance" className="mt-auto pt-6">
                  <Button variant="primary" size="lg" block iconStart={<CalendarCheck2 className="size-5" />}>{t.today.takeAttendance}</Button>
                </Link>
              </>
            )}
          </Card>

          {/* KPI cards: Devora navy figure cards (same family as Devora Real Estate), one per metric. */}
          <dl aria-label={t.today.vsLastWeek} className="grid grid-cols-2 gap-3.5 lg:col-span-12 xl:grid-cols-4">
            <Kpi loading={loading} icon={<UserCheck />} label={t.today.attendanceRate} series={KPIS.trend.attendance} good="up"
              value={num(Math.round(KPIS.attendanceRate * 100))} unit="%" bar={KPIS.attendanceRate} />
            <Kpi loading={loading} icon={<UserX />} label={t.today.absences} series={KPIS.trend.absences} good="down"
              value={num(KPIS.absencesToday)} unit={t.common.students} line={t.today.notified} />
            <Kpi loading={loading} icon={<Wallet />} label={t.money.overdue} series={KPIS.trend.overdue} good="down"
              value={num(KPIS.overdueTotal / 100)} unit={t.common.egp} line={`${num(KPIS.overdueStudents)} ${t.common.students} ${t.today.followUp}`} />
            <Kpi loading={loading} icon={<Users />} label={t.today.activeStudents} series={KPIS.trend.active} good="up"
              value={num(KPIS.activeStudents)} unit={t.common.students} line={f(t.today.newThisMonth, { count: num(KPIS.newThisMonth) })} />
          </dl>

          {/* Today's schedule as a timeline. */}
          <Card className="lg:col-span-5">
            <CardHeader icon={<CalendarCheck2 />} title={t.today.sessionsToday} description={`${num(TODAY_SESSIONS.length)} · ${date(NOW, { day: 'numeric', month: 'long' })}`} action={<Button size="sm" variant="ghost">{t.common.viewAll}</Button>} />
            {view === 'empty' ? <p className="py-6 text-center text-sm text-ink2">{t.today.noSessionsTitle}</p> : (
              <ol className="relative">
                {TODAY_SESSIONS.map((s, i) => <SessionRow key={s.id} s={s} last={i === TODAY_SESSIONS.length - 1} loading={loading} />)}
              </ol>
            )}
          </Card>

          {/* Who needs a follow-up. */}
          <Card className="lg:col-span-7">
            <CardHeader
              icon={<BellRing />}
              title={t.today.overdue}
              description={loading ? undefined : `${money(KPIS.overdueTotal)} · ${num(KPIS.overdueStudents)} ${t.common.students}`}
              action={<Button size="sm" variant="ghost" iconEnd={<ArrowRight className="flip-rtl size-4" />}>{t.common.viewAll}</Button>}
            />
            {view === 'empty' ? (
              <p className="flex items-center justify-center gap-2 py-6 text-sm text-success"><CircleCheck aria-hidden className="size-4" />{t.parent.allPaid}</p>
            ) : (
              <ul className="@container -mx-2 flex flex-col">
                {overdue.map((s) => <OverdueRow key={s.id} s={s} loading={loading} />)}
              </ul>
            )}
          </Card>

          <Card className="lg:col-span-12">
            <CardHeader icon={<UserX />} title={t.today.absences} description={f(t.attendance.absentNotice, { count: num(absent.length) })} />
            <div className="flex flex-wrap gap-2">
              {absent.map((s) => (
                <span key={s.id} className="inline-flex items-center gap-2 rounded-full border border-line bg-card2 py-1 pe-3.5 ps-1 text-sm">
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

/**
 * One KPI: label, big value, change vs last week (arrow + sign + text, never color alone) and an 8-week trend.
 * `good` says which direction is an improvement, so fewer absences shows as positive.
 */
/**
 * KPI figure card (Devora navy band, both themes): label + icon, big figure with a small unit,
 * then a bottom row with an optional rate bar or a plain line, and the change vs last week as a chip
 * (sign + arrow + color; `good` decides which direction counts as better).
 */
function Kpi({ icon, label, value, unit, line, bar, series, good, loading }: {
  icon: React.ReactNode; label: string; value: string; unit?: string; line?: string; bar?: number;
  series: number[]; good: 'up' | 'down'; loading?: boolean;
}) {
  const { num } = usePrefs();
  const now = series[series.length - 1]!;
  const prev = series[series.length - 2]!;
  const pct = prev ? Math.round(((now - prev) / prev) * 1000) / 10 : 0;
  const up = pct >= 0;
  const improved = good === 'up' ? up : !up;
  const Arrow = up ? TrendingUp : TrendingDown;
  return (
    <div data-theme="dark" className="surface-navy relative isolate min-w-0 overflow-hidden rounded-2xl px-4 py-4 transition-base hover:-translate-y-0.5 sm:px-5 sm:py-4.5">
      <span aria-hidden className="pointer-events-none absolute -end-10 -top-10 -z-10 size-32 rounded-full bg-[radial-gradient(circle,var(--glow-accent),transparent_70%)]" />
      <dt className="flex items-center justify-between gap-3 text-sm font-medium text-ink2">
        <span className="truncate">{label}</span>
        <span aria-hidden className="flex shrink-0 text-accent [&>svg]:size-5">{icon}</span>
      </dt>
      <dd className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 whitespace-nowrap">
        {loading ? <Skeleton className="h-8 w-24" /> : (
          <>
            <bdi dir="ltr" className="display tabular text-2xl font-semibold leading-none text-ink sm:text-3xl">{value}</bdi>
            {unit && <span className="text-sm font-medium text-ink2">{unit}</span>}
          </>
        )}
      </dd>
      <dd className="mt-3.5 flex min-h-6 items-center gap-3">
        {bar !== undefined && (
          <span aria-hidden className="h-1.5 min-w-10 flex-1 overflow-hidden rounded-full bg-line2">
            <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.round(Math.max(0, Math.min(1, bar)) * 100)}%` }} />
          </span>
        )}
        {line && <span className="min-w-0 flex-1 truncate text-xs text-ink2 max-sm:hidden">{line}</span>}
        <span className={cn('ms-auto inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold', improved ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger')}>
          <Arrow aria-hidden className="flip-rtl size-3.5" />
          <bdi dir="ltr" className="tabular">{up ? '+' : '−'}{num(Math.abs(pct))}%</bdi>
        </span>
      </dd>
    </div>
  );
}

function SessionRow({ s, last, loading }: { s: MockSession; last: boolean; loading: boolean }) {
  const { t, locale, time, num } = usePrefs();
  if (loading) return <li className="py-3"><Skeleton className="h-12 w-full" /></li>;
  const tone = s.status === 'done' ? 'neutral' : s.status === 'inProgress' ? 'accent' : 'info';
  return (
    <li className="relative flex gap-4 pb-5 last:pb-0">
      <span className={cn('tabular w-14 shrink-0 pt-0.5 text-sm', s.status === 'done' ? 'text-ink2' : 'font-semibold text-ink')}>{time(s.start)}</span>
      {/* Rail + node */}
      <span aria-hidden className="relative flex w-3 shrink-0 justify-center">
        {!last && <span className="absolute top-4 -bottom-5 w-px bg-line2" />}
        <span className={cn(
          'relative mt-1.5 size-3 rounded-full border-2',
          s.status === 'done' && 'border-line2 bg-card2',
          s.status === 'inProgress' && 'border-accent bg-accent ring-4 ring-accent-soft',
          s.status === 'upcoming' && 'border-info bg-card',
        )} />
      </span>
      <div className={cn('min-w-0 flex-1 rounded-md border p-3', s.status === 'inProgress' ? 'border-accent/30 bg-accent-soft' : 'border-line bg-card2/50')}>
        <div className="flex items-start justify-between gap-2">
          <p className={cn('truncate text-sm font-medium', s.status === 'done' && 'text-ink2')}>{s.group.name[locale]}</p>
          <Badge size="sm" tone={tone} icon={s.status === 'done' ? <CircleCheck aria-hidden /> : <Clock aria-hidden />}>{t.today[s.status]}</Badge>
        </div>
        <p className="mt-1 truncate text-xs text-ink2">
          {s.group.teacher} · {s.group.room}
          {s.present !== undefined && <> · <span className="tabular">{num(s.present)}/{num(s.group.enrolled)}</span> {t.attendance.present}</>}
        </p>
      </div>
    </li>
  );
}

/** One parent to follow up: amount + how late, and one-tap call / WhatsApp / in-app reminder. */
function OverdueRow({ s, loading }: { s: MockStudent; loading: boolean }) {
  const { t, f, money, num } = usePrefs();
  const { show } = useToast();
  const [reminded, setReminded] = useState(false);
  if (loading) return <li className="px-2 py-3"><Skeleton className="h-10 w-full" /></li>;
  const tel = telHref(s.parentPhone);
  const wa = whatsappHref(s.parentPhone, f(t.today.reminderMessage, {
    parent: s.parentName, center: CENTER.name, amount: money(s.balance), student: s.name,
  }));
  const days = f(s.overdueDays <= 10 ? t.today.overdueForFew : t.today.overdueFor, { days: num(s.overdueDays) });
  const remind = () => {
    // Mock: the real in-app/SMS reminder goes through the notifications interface (no real provider yet).
    setReminded(true);
    show({ tone: 'success', title: f(t.today.reminderSent, { name: s.parentName }) });
  };
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2.5 rounded-md px-2 py-3 transition-base hover:bg-card2">
      <Avatar name={s.name} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{s.name}</p>
        <p className="truncate text-xs text-ink2">{s.parentName} · <span dir="ltr" className="tabular [unicode-bidi:plaintext]">{s.parentPhone}</span></p>
      </div>
      <div className="shrink-0 text-end">
        <p className="tabular text-sm font-semibold text-danger">{money(s.balance)}</p>
        <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-ink2"><Clock aria-hidden className="size-3" />{days}</p>
      </div>
      <div className="flex w-full shrink-0 items-center gap-1.5 ps-11 @lg:w-auto @lg:ps-0">
        {tel && (
          <a href={tel} title={f(t.today.callParent, { name: s.parentName })} className={buttonClass('secondary', 'sm', 'flex-1 px-2.5 @lg:flex-none')}>
            <Phone aria-hidden className="size-4 text-brand" />
            <span className="@lg:sr-only">{t.today.call}</span>
            <span className="sr-only"> — {s.parentName}</span>
          </a>
        )}
        {wa && (
          <a href={wa} target="_blank" rel="noopener noreferrer" title={f(t.today.whatsappParent, { name: s.parentName })} className={buttonClass('secondary', 'sm', 'flex-1 px-2.5 @lg:flex-none')}>
            <WhatsAppIcon className="size-4 text-accent" />
            <span className="@lg:sr-only">{t.today.whatsapp}</span>
            <span className="sr-only"> — {s.parentName}</span>
          </a>
        )}
        <Button size="sm" variant={reminded ? 'ghost' : 'secondary'} disabled={reminded} onClick={remind}
          iconStart={reminded ? <Check className="size-4 text-success" /> : <BellRing className="size-4" />} className="flex-1 @lg:flex-none">
          {reminded ? t.today.reminded : t.today.remindShort}
        </Button>
      </div>
    </li>
  );
}
