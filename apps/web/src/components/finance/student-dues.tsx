'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CircleCheck, Wallet } from 'lucide-react';
import { usePrefs } from '@/components/providers';
import { Pill, SectionCard, Skeleton, buttonClass } from '@/components/ui';
import { cn } from '@/lib/cn';
import { DueState, MethodPill, useChargeLabel } from './common';
import type { FinanceRoutes, Result, StudentDues } from './types';

const SHOWN = 4;

/**
 * Student profile — fees (slice 7): due now / overdue / upcoming, the oldest open items, the last
 * receipts, and a straight path to collecting. Pure view.
 */
export function StudentDuesCard({ load, routes }: { load: () => Promise<Result<StudentDues>>; routes: FinanceRoutes }) {
  const { t, f, num, money, date } = usePrefs();
  const label = useChargeLabel();
  const [data, setData] = useState<StudentDues | 'loading' | 'error'>('loading');

  useEffect(() => {
    let live = true;
    void load().then((r) => { if (live) setData(r.ok ? r.data : 'error'); });
    return () => { live = false; };
  }, [load]);

  const d = typeof data === 'object' ? data : null;
  return (
    <SectionCard icon={<Wallet />} title={t.finance.profileTitle} description={t.finance.profileBody} padded={false}
      trailing={d && <Link href={routes.collect(d.student.id)} className={buttonClass(d.totals.due ? 'primary' : 'secondary', 'sm')}><Wallet aria-hidden className="size-3.5" />{t.money.collect}</Link>}>
      {data === 'loading' ? (
        <div aria-busy className="p-5 sm:p-6"><Skeleton className="h-24 rounded-xl" /></div>
      ) : data === 'error' ? (
        <p className="px-6 py-8 text-center text-sm text-danger">{t.states.errorBody}</p>
      ) : (
        <>
          <dl className="grid grid-cols-3 gap-3 border-b border-line p-5 sm:p-6">
            {[
              { k: t.finance.dueNow, v: d!.totals.due, cls: 'text-ink' },
              { k: t.finance.overdueTotal, v: d!.totals.overdue, cls: d!.totals.overdue ? 'text-danger' : 'text-ink2' },
              { k: t.finance.upcoming, v: d!.totals.upcoming, cls: 'text-ink2' },
            ].map((x) => (
              <div key={x.k}><dt className="text-xs text-ink2">{x.k}</dt><dd className={cn('tabular mt-0.5 text-md font-semibold', x.cls)}>{money(x.v)}</dd></div>
            ))}
          </dl>
          {d!.charges.length === 0 ? (
            <p className="flex items-center gap-2 px-5 py-4 text-sm text-success sm:px-6"><CircleCheck aria-hidden className="size-4" />{t.finance.profileClear}</p>
          ) : (
            <ul aria-label={t.finance.chargesTitle} className="divide-y divide-line">
              {d!.charges.slice(0, SHOWN).map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-5 py-3 sm:px-6">
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-ink">{label(c)}</span><span className="block truncate text-xs text-ink2">{c.groupName}</span></span>
                  <DueState dueDate={c.dueDate} today={d!.today} remaining={c.remaining} />
                  <span className="tabular w-24 text-end text-sm font-semibold text-ink">{money(c.remaining)}</span>
                </li>
              ))}
              {d!.charges.length > SHOWN && (
                <li className="px-5 py-2.5 text-sm sm:px-6"><Link href={routes.collect(d!.student.id)} className="text-brand hover:underline">{f(t.finance.profileMore, { count: num(d!.charges.length - SHOWN) })}</Link></li>
              )}
            </ul>
          )}
          {d!.receipts.length > 0 && (
            <div className="border-t border-line px-5 py-4 sm:px-6">
              <p className="eyebrow mb-2">{t.finance.recentReceipts}</p>
              <ul className="flex flex-col gap-2">
                {d!.receipts.slice(0, 3).map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-2 text-sm">
                    <Link href={routes.receipt(r.id)} className="tabular font-medium text-ink hover:text-brand"><bdi dir="ltr">{r.code}</bdi></Link>
                    <span className="text-ink2">{date(new Date(r.createdAt), { day: 'numeric', month: 'short' })}</span>
                    <MethodPill method={r.method} />
                    {r.voided && <Pill tone="danger" dot={false}>{t.money.voided}</Pill>}
                    <span className={cn('tabular ms-auto font-semibold', r.voided ? 'text-ink2 line-through' : 'text-ink')}>{money(r.amount)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </SectionCard>
  );
}
