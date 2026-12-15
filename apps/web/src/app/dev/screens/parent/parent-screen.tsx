'use client';

import { useState } from 'react';
import { ArrowRight, Bell, CalendarCheck2, CircleCheck, CircleX, House, Megaphone, Wallet } from 'lucide-react';
import { usePrefs } from '@/components/providers';
import { MockBanner } from '@/components/dev/mock-banner';
import { LogoMark } from '@/components/brand/logo';
import { Avatar, Badge, Card, IconButton } from '@/components/ui';
import { CHILDREN } from '@/mock/data';
import { cn } from '@/lib/cn';

/**
 * M1 — parent app home (web wireframe of the Flutter screen). Target: know today's attendance
 * and what's due within 5 s without tapping. Text ≥ 16, big touch targets, 4 tabs max.
 */
export function ParentScreen() {
  const { t, f, locale, money } = usePrefs();
  const [tab, setTab] = useState('home');
  const tabs = [
    { id: 'home', label: t.parent.home, icon: House },
    { id: 'attendance', label: t.parent.attendance, icon: CalendarCheck2 },
    { id: 'fees', label: t.parent.fees, icon: Wallet },
    { id: 'news', label: t.parent.announcements, icon: Megaphone },
  ];

  return (
    <div className="min-h-dvh bg-card2">
      <MockBanner />
      {/* Phone-width column; full screen on real phones. */}
      <div className="relative mx-auto min-h-[calc(100dvh-var(--space-8))] max-w-md bg-bg pb-28 sm:my-6 sm:overflow-hidden sm:rounded-3xl sm:border sm:border-line sm:shadow-lg">
        {/* Navy header in both themes: greeting + the two answers a parent wants first. */}
        <header data-theme="dark" className="surface-hero relative isolate overflow-hidden rounded-b-3xl px-5 pb-6 pt-6 sm:rounded-t-3xl">
          <div aria-hidden className="texture-grid pointer-events-none absolute inset-0 -z-10" />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <LogoMark size={36} />
              <div>
                <p className="text-sm text-ink2">{t.app.name}</p>
                <h1 className="text-xl font-semibold text-ink">{f(t.parent.greeting, { name: 'أم يوسف' })}</h1>
              </div>
            </div>
            <IconButton label={t.header.notifications} size="lg" icon={<span className="relative"><Bell className="size-6" /><span aria-hidden className="absolute -end-0.5 -top-0.5 size-2.5 rounded-full bg-danger ring-2 ring-bg2" /></span>} />
          </div>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-line bg-card/60 p-4 backdrop-blur-xs">
              <p className="eyebrow">{t.parent.todaySummary}</p>
              <ul className="mt-2 flex flex-col gap-1.5 text-sm">
                {CHILDREN.map((c) => (
                  <li key={c.name} className={cn('flex items-center gap-1.5', c.status === 'present' ? 'text-success' : 'text-danger')}>
                    {c.status === 'present' ? <CircleCheck aria-hidden className="size-4 shrink-0" /> : <CircleX aria-hidden className="size-4 shrink-0" />}
                    <span className="truncate text-ink">{c.name.split(' ')[0]}</span>
                    <span className="truncate">{c.status === 'present' ? t.attendance.present : t.attendance.absent}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col rounded-2xl border border-line bg-card/60 p-4 backdrop-blur-xs">
              <p className="eyebrow">{t.parent.totalDue}</p>
              <p className="display tabular mt-1.5 text-xl font-semibold text-ink">{money(CHILDREN.reduce((sum, c) => sum + c.due, 0))}</p>
              <a href="#fees" className="mt-auto inline-flex items-center gap-1 pt-2 text-sm font-medium text-accent">
                {t.parent.feesDetails}<ArrowRight aria-hidden className="flip-rtl size-4" />
              </a>
            </div>
          </div>
        </header>

        <main className="flex flex-col gap-4 px-5 pt-6">
          <h2 className="eyebrow">{t.parent.children}</h2>
          {CHILDREN.map((c) => (
            <Card key={c.name} className="rounded-3xl">
              <div className="flex items-center gap-3">
                <Avatar name={c.name} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-lg font-semibold">{c.name}</p>
                  <p className="text-md text-ink2">{c.grade[locale]}</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className={cn('rounded-xl border p-3', c.status === 'present' ? 'border-success/20 bg-success-soft text-success' : c.status === 'absent' ? 'border-danger/20 bg-danger-soft text-danger' : 'border-line bg-card2 text-ink2')}>
                  {c.status === 'present' ? <CircleCheck aria-hidden className="size-6" /> : <CircleX aria-hidden className="size-6" />}
                  <p className="mt-2 text-md font-semibold">{c.status === 'present' ? t.parent.attendedToday : c.status === 'absent' ? t.parent.absentToday : t.parent.noSessionToday}</p>
                </div>
                <div className={cn('rounded-xl border p-3', c.due ? 'border-warning/20 bg-warning-soft text-warning' : 'border-line bg-card2 text-ink2')}>
                  <Wallet aria-hidden className="size-6" />
                  <p className="tabular mt-2 text-md font-semibold">{c.due ? `${t.parent.dueAmount} ${money(c.due)}` : t.parent.allPaid}</p>
                </div>
              </div>
              {c.lastGrade && (
                <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-md">
                  <span className="text-ink2">{t.parent.lastGrade} · {c.lastGrade.subject[locale]}</span>
                  <Badge tone="accent"><span className="tabular" dir="ltr">{c.lastGrade.score}/{c.lastGrade.max}</span></Badge>
                </div>
              )}
              <p className="mt-2 text-sm text-ink2">{t.today.next}: {c.next[locale]}</p>
            </Card>
          ))}

          <Card className="rounded-2xl">
            <p className="flex items-center gap-2 text-sm font-medium text-ink2"><Megaphone aria-hidden className="size-4" />{t.parent.latest}</p>
            <p className="mt-2 text-md">{locale === 'ar' ? 'حصة المراجعة النهائية لفيزياء 3ث يوم الجمعة الساعة 2 الضهر في قاعة 1.' : 'Final Physics G12 revision on Friday at 2pm in Room 1.'}</p>
          </Card>
        </main>

        {/* Devora glass/pill bottom nav: the active tab expands with its label, others are icons. */}
        <nav aria-label={t.nav.menu} className="fixed inset-x-0 bottom-4 z-10 mx-auto w-[calc(100%-var(--space-8))] max-w-sm sm:absolute">
          <ul className="glass flex items-center justify-between rounded-full border border-line p-1.5 shadow-md">
            {tabs.map(({ id, label, icon: Icon }) => {
              const active = tab === id;
              return (
                <li key={id} className={cn('transition-all duration-[var(--dur-slow)] ease-standard', active ? 'flex-[2]' : 'flex-1')}>
                  <button
                    type="button"
                    onClick={() => setTab(id)}
                    aria-current={active ? 'page' : undefined}
                    aria-label={active ? undefined : label}
                    className={cn('flex h-12 w-full items-center justify-center gap-2 rounded-full text-md font-medium transition-base', active ? 'bg-accent-strong text-accent-ink' : 'text-ink2 hover:text-ink')}
                  >
                    <Icon aria-hidden className="size-6 shrink-0" />
                    {active && <span className="truncate">{label}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </div>
  );
}
