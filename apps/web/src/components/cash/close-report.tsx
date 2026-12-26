'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { Ban, Printer } from 'lucide-react';
import { minuteIn } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { PageHeader } from '@/components/shell/app-shell';
import { LogoMark } from '@/components/brand/logo';
import { Button, Pill } from '@/components/ui';
import { MethodPill } from '@/components/finance/common';
import { cn } from '@/lib/cn';
import { iso } from '@/lib/bidi';
import { DifferencePill } from './common';
import type { CashRoutes, DrawerCloseDetail } from './types';

/** One drawer close, laid out to print: the math, the count, what was handed over and carried, and every item it took in. Pure view. */
export function CloseReportView({ close: c, centerName, routes, timezone }: { close: DrawerCloseDetail; centerName: string; routes: CashRoutes; timezone: string }) {
  const { t, f, num, money, date, time } = usePrefs();
  const when = (s: string) => { const d = new Date(s); return `${date(d, { day: 'numeric', month: 'long', year: 'numeric', timeZone: timezone })} · ${time(minuteIn(d, timezone))}`; };
  const at = (s: string) => time(minuteIn(new Date(s), timezone));
  const title = f(t.cash.reportTitle, { n: num(c.number) });
  const row = (label: string, value: ReactNode, strong = false, sign?: string) => (
    <tr className={cn(strong && 'border-t-2 border-line2')}>
      <th scope="row" className={cn('py-2 pe-3 text-start', strong ? 'font-semibold text-ink' : 'font-normal text-ink2')}>{label}</th>
      <td className={cn('tabular py-2 text-end', strong ? 'text-lg font-semibold text-ink' : 'text-ink')}>{sign && <span aria-hidden className="me-1 text-ink2">{sign}</span>}{value}</td>
    </tr>
  );

  return (
    <>
      <PageHeader crumbs={[{ label: t.cash.drawerTitle, href: routes.drawer(c.branchId) }, { label: t.cash.history, href: routes.closes }, { label: f(t.cash.closeNo, { n: num(c.number) }) }]}
        title={title} description={`${iso(c.branchName)} · ${when(c.closedAt)}`}
        actions={<div className="print-hide"><Button variant="secondary" iconStart={<Printer className="size-4" />} onClick={() => window.print()}>{t.common.print}</Button></div>} />

      <article aria-label={title} className="print-area surface mx-auto max-w-3xl rounded-2xl p-6 sm:p-8">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
          <div className="flex items-center gap-3">
            <LogoMark size={40} />
            <div><p className="text-md font-semibold text-ink">{centerName}</p><p className="text-sm text-ink2">{c.branchName}</p></div>
          </div>
          <div className="text-end">
            <p className="eyebrow">{t.cash.reportOf}</p>
            <p className="display tabular mt-1 text-xl font-semibold text-ink">{f(t.cash.closeNo, { n: num(c.number) })}</p>
          </div>
        </header>

        <dl className="grid gap-4 py-5 text-sm sm:grid-cols-3">
          <div><dt className="text-ink2">{t.cash.periodFrom}</dt><dd className="tabular mt-0.5 text-ink">{c.openedAt ? when(c.openedAt) : t.cash.firstClose}</dd></div>
          <div><dt className="text-ink2">{t.cash.periodTo}</dt><dd className="tabular mt-0.5 text-ink">{when(c.closedAt)}</dd></div>
          <div><dt className="text-ink2">{t.cash.colClosedBy}</dt><dd className="mt-0.5 font-semibold text-ink">{c.closedBy ?? '—'}</dd></div>
        </dl>

        <div className="grid gap-6 md:grid-cols-2">
          <table className="w-full text-sm">
            <caption className="eyebrow mb-2 text-start">{t.cash.mathTitle}</caption>
            <tbody className="divide-y divide-line">
              {row(t.cash.opening, money(c.opening))}
              {row(f(t.cash.cashInCount, { count: num(c.receipts.filter((r) => r.method === 'CASH' && !r.voided).length) }), money(c.cashIn), false, '+')}
              {row(t.cash.cashOut, money(c.cashOut), false, '−')}
              {c.reversals !== 0 && row(t.cash.reversals, money(Math.abs(c.reversals)), false, c.reversals < 0 ? '−' : '+')}
              {row(t.cash.expected, money(c.expected), true)}
            </tbody>
          </table>
          <table className="w-full text-sm">
            <caption className="eyebrow mb-2 text-start">{t.cash.countTitle}</caption>
            <tbody className="divide-y divide-line">
              {row(t.cash.counted, money(c.counted))}
              {row(t.cash.difference, <DifferencePill difference={c.difference} />)}
              {row(t.cash.handedOver, money(c.handedOver))}
              {row(t.cash.carried, money(c.carried), true)}
            </tbody>
          </table>
        </div>
        {c.differenceReason && <p className="mt-4 rounded-xl border border-line bg-card2 px-4 py-3 text-sm"><span className="font-semibold text-ink">{t.cash.differenceReason}: </span><span className="text-ink2">{c.differenceReason}</span></p>}
        {c.note && <p className="mt-3 text-sm"><span className="font-semibold text-ink">{t.cash.note}: </span><span className="text-ink2">{c.note}</span></p>}
        {c.digitalIn > 0 && <p className="mt-3 text-xs text-ink2">{f(t.cash.digitalNote, { amount: money(c.digitalIn) })}</p>}

        <h2 className="eyebrow mb-2 mt-8">{f(t.cash.reportReceipts, { count: num(c.receipts.length) })}</h2>
        {c.receipts.length ? (
          <table className="w-full text-sm">
            <caption className="sr-only">{t.cash.tabReceipts}</caption>
            <tbody className="divide-y divide-line">
              {c.receipts.map((r) => (
                <tr key={r.id}>
                  <td className="tabular py-2 pe-3 text-ink2">{at(r.createdAt)}</td>
                  <td className="py-2 pe-3"><Link href={routes.receipt(r.id)} className="tabular font-semibold text-ink hover:text-brand"><bdi dir="ltr">{r.code}</bdi></Link></td>
                  <td className="max-w-40 truncate py-2 pe-3 text-ink">{r.student.name}</td>
                  <td className="py-2 pe-3 max-sm:hidden"><MethodPill method={r.method} /></td>
                  <td className={cn('tabular whitespace-nowrap py-2 text-end', r.voided ? 'text-ink2 line-through' : r.method === 'CASH' ? 'font-semibold text-ink' : 'text-ink2')}>
                    {r.voided && <span className="sr-only">{t.finance.statusVoid} </span>}{money(r.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="text-sm text-ink2">{t.cash.noReceipts}</p>}

        <h2 className="eyebrow mb-2 mt-6">{f(t.cash.reportExpenses, { count: num(c.expenses.length) })}</h2>
        {c.expenses.length ? (
          <table className="w-full text-sm">
            <caption className="sr-only">{t.cash.tabExpenses}</caption>
            <tbody className="divide-y divide-line">
              {c.expenses.map((e) => (
                <tr key={e.id}>
                  <td className="tabular py-2 pe-3 text-ink2">{at(e.createdAt)}</td>
                  <td className="py-2 pe-3 text-ink">{e.description}{e.voided && <Pill tone="danger" dot={false} className="ms-2" icon={<Ban aria-hidden className="size-3" />}>{t.finance.statusVoid}</Pill>}</td>
                  <td className="py-2 pe-3 text-ink2 max-sm:hidden">{e.createdBy ?? '—'}</td>
                  <td className={cn('tabular whitespace-nowrap py-2 text-end', e.voided ? 'text-ink2 line-through' : 'font-semibold text-ink')}>−{money(e.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="text-sm text-ink2">{t.cash.noDrawerExpenses}</p>}

        {c.reversalItems.length > 0 && (
          <>
            <h2 className="eyebrow mb-2 mt-6">{t.cash.tabReversals}</h2>
            <table className="w-full text-sm">
              <caption className="sr-only">{t.cash.tabReversals}</caption>
              <tbody className="divide-y divide-line">
                {c.reversalItems.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 pe-3 text-ink">{r.kind === 'RECEIPT' ? f(t.cash.reversalReceipt, { code: r.label }) : f(t.cash.reversalExpense, { name: iso(r.label) })}
                      {r.reason && <span className="block text-xs text-ink2">{r.reason}</span>}</td>
                    <td className="tabular whitespace-nowrap py-2 text-end font-semibold text-ink">{r.amount > 0 ? '+' : '−'}{money(Math.abs(r.amount))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
        <footer className="mt-8 border-t border-dashed border-line2 pt-4 text-xs text-ink2">{t.cash.finalFooter}</footer>
      </article>
    </>
  );
}
