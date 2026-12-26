'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Ban, Printer, Wallet } from 'lucide-react';
import { dayIn, minuteIn, translateError } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { PageHeader } from '@/components/shell/app-shell';
import { LogoMark } from '@/components/brand/logo';
import { AttentionBar, Button, Input, Modal, buttonClass, useToast } from '@/components/ui';
import { cn } from '@/lib/cn';
import { iso } from '@/lib/bidi';
import { MethodPill, useChargeLabel } from './common';
import type { FinanceRoutes, FinanceViewer, ReceiptActions, ReceiptDetail } from './types';

/**
 * W7 detail — one receipt, laid out to print (only the receipt itself prints). Void with an explicit
 * confirmation and a reason: the owner and the accountant any time, the front desk its own receipts the
 * same center day. A void receipt stays visible, marked, never deleted. Pure view.
 */
export function ReceiptView({ receipt: r, viewer, actions, routes, timezone, today, autoPrint, onChange }: {
  receipt: ReceiptDetail; viewer: FinanceViewer; actions: ReceiptActions; routes: FinanceRoutes;
  timezone: string; today: string; autoPrint?: boolean; onChange: (r: ReceiptDetail) => void;
}) {
  const { t, f, money, date, time, locale } = usePrefs();
  const { show } = useToast();
  const label = useChargeLabel();
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (autoPrint) setTimeout(() => window.print(), 300); }, [autoPrint]);

  const created = new Date(r.createdAt);
  const ownSameDay = r.createdById === viewer.userId && dayIn(created, timezone) === today && !r.closed;
  const canVoid = !r.voided && (viewer.canVoidAny || ownSameDay);
  const when = (d: Date) => `${date(d, { day: 'numeric', month: 'long', year: 'numeric', timeZone: timezone })} · ${time(minuteIn(d, timezone))}`;

  async function confirmVoid() {
    if (reason.trim().length < 3) { setError(t.finance.voidReasonHint); return; }
    setBusy(true);
    const res = await actions.void(r.id, reason.trim());
    setBusy(false);
    if (!res.ok) { setError(res.code === 'VOID_NOT_ALLOWED' ? t.finance.voidNotAllowed : translateError(res.code, locale)); return; }
    setVoiding(false);
    onChange(res.data);
    show({ tone: 'success', title: t.finance.voidDone });
  }

  return (
    <>
      <PageHeader
        crumbs={[{ label: t.nav.receipts, href: routes.receipts() }, { label: r.code }]}
        title={f(t.finance.receiptTitle, { code: r.code })}
        description={`${iso(r.student.name)} · ${when(created)}`}
        actions={<div className="print-hide flex flex-wrap gap-2">
          <Button variant="secondary" iconStart={<Printer className="size-4" />} onClick={() => window.print()}>{t.finance.print}</Button>
          <Link href={routes.collect(r.student.id)} className={buttonClass('secondary')}><Wallet aria-hidden className="size-4" />{t.money.collect}</Link>
          {canVoid && <Button variant="danger" iconStart={<Ban className="size-4" />} onClick={() => { setVoiding(true); setReason(''); setError(undefined); }}>{t.finance.voidCta}</Button>}
        </div>}
      />

      {r.voided && (
        <div className="mb-5">
          <AttentionBar tone="danger" icon={<Ban />} title={t.finance.voidedBanner}
            text={f(t.finance.voidedBannerBody, { name: iso(r.voidedBy ?? '—'), date: r.voidedAt ? when(new Date(r.voidedAt)) : '', reason: iso(r.voidReason ?? '') })} />
        </div>
      )}
      {!r.voided && !canVoid && !viewer.canVoidAny && <p className="print-hide mb-5 text-sm text-ink2">{t.finance.voidNotAllowed}</p>}

      <article aria-label={f(t.finance.receiptTitle, { code: r.code })}
        className="print-area surface relative mx-auto max-w-2xl overflow-hidden rounded-2xl p-6 sm:p-8">
        {r.voided && (
          <span aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="-rotate-12 rounded-2xl border-4 border-danger px-6 py-2 text-2xl sm:px-10 sm:py-3 sm:text-4xl font-bold uppercase tracking-wide text-danger">{t.money.voided}</span>
          </span>
        )}
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
          <div className="flex items-center gap-3">
            <LogoMark size={40} />
            <div>
              <p className="text-md font-semibold text-ink">{r.centerName}</p>
              <p className="text-sm text-ink2">{r.branchName}</p>
            </div>
          </div>
          <div className="text-end">
            <p className="eyebrow">{t.finance.receiptOf}</p>
            <p className="display tabular mt-1 text-xl font-semibold text-ink"><bdi dir="ltr">{r.code}</bdi></p>
          </div>
        </header>

        <dl className="grid gap-4 py-5 text-sm sm:grid-cols-2">
          <div><dt className="text-ink2">{t.finance.receivedFrom}</dt><dd className="mt-0.5 font-semibold text-ink">{r.student.name} <span className="font-normal text-ink2">· <bdi dir="ltr" className="tabular">{r.student.code}</bdi></span></dd></div>
          <div><dt className="text-ink2">{t.finance.issuedAt}</dt><dd className="tabular mt-0.5 text-ink">{when(created)}</dd></div>
        </dl>

        <p className="eyebrow mb-2">{t.finance.forItems}</p>
        <table className="w-full text-sm">
          <caption className="sr-only">{t.finance.forItems}</caption>
          <tbody className="divide-y divide-line">
            {r.lines.map((l) => (
              <tr key={l.chargeId}>
                <td className="py-2.5 pe-3"><span className="font-medium text-ink">{label(l)}</span><span className="block text-xs text-ink2">{l.groupName}</span></td>
                <td className="tabular py-2.5 text-end text-ink">{money(l.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-line2">
              <th scope="row" className="pt-3 text-start font-semibold text-ink">{t.money.total}</th>
              <td className={cn('display tabular pt-3 text-end text-xl font-semibold', r.voided ? 'text-ink2 line-through' : 'text-ink')}>{money(r.amount)}</td>
            </tr>
          </tfoot>
        </table>

        <footer className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-dashed border-line2 pt-4 text-sm">
          <span className="flex items-center gap-2"><span className="text-ink2">{t.finance.methodsLabel}</span><MethodPill method={r.method} /></span>
          {r.reference && <span><span className="text-ink2">{t.finance.reference}: </span><bdi dir="ltr" className="tabular text-ink">{r.reference}</bdi></span>}
          <span className="ms-auto"><span className="text-ink2">{t.finance.issuedBy}: </span><span className="text-ink">{r.createdBy ?? '—'}</span></span>
        </footer>
      </article>

      <Modal open={voiding} onClose={() => setVoiding(false)} title={f(t.finance.voidTitle, { code: r.code })} description={`${iso(r.student.name)} · ${money(r.amount)}`}
        footer={<>
          <Button onClick={() => setVoiding(false)}>{t.common.cancel}</Button>
          <Button variant="danger" loading={busy} iconStart={<Ban className="size-4" />} onClick={() => void confirmVoid()}>{t.finance.voidCta}</Button>
        </>}>
        <p className="mb-4 text-sm text-ink2">{t.finance.voidBody}</p>
        <Input label={t.money.voidReason} required autoFocus maxLength={200} value={reason} hint={t.finance.voidReasonHint} error={error}
          onChange={(e) => { setReason(e.target.value); setError(undefined); }} />
      </Modal>
    </>
  );
}
