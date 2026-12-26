'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Ban, CheckCircle2, CircleAlert, History, Lock, MinusCircle, ReceiptText, RefreshCw, Undo2, Vault } from 'lucide-react';
import { minuteIn, parseMoney, translateError } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { PageHeader } from '@/components/shell/app-shell';
import { AttentionBar, Button, Card, EmptyState, Input, Modal, Pill, SectionCard, Select, Skeleton, Table, Tabs, buttonClass, type Column } from '@/components/ui';
import { MethodPill } from '@/components/finance/common';
import { poundsText } from '@/components/finance/common';
import { cn } from '@/lib/cn';
import { iso } from '@/lib/bidi';
import { CategoryPill, DifferencePill, ExpenseForm, ExpenseModal, MoneyInput } from './common';
import type { CashRoutes, CashViewer, DrawerActions, DrawerCloseDetail, DrawerReceipt, Expense, OpenDrawer, ReversalItem } from './types';

/**
 * W9 — the branch cash drawer (Dashboard + Form): what should be in the drawer since the last close
 * (change carried over + cash taken − cash paid out ± reversals), what went in and out, and the close:
 * count, hand over, the rest carries over. A difference needs a reason; the close is final. Pure view.
 */
export function DrawerView({ initial, branchId: firstBranch, branches, viewer, actions, routes, today, timezone }: {
  initial: OpenDrawer | null; branchId: string; branches: { id: string; name: string }[]; viewer: CashViewer;
  actions: DrawerActions; routes: CashRoutes; today: string; timezone: string;
}) {
  const { t, f, num, money, date, time, locale } = usePrefs();
  const [branchId, setBranchId] = useState(firstBranch);
  const [data, setData] = useState<OpenDrawer | null>(initial);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!initial);
  const [tab, setTab] = useState('receipts');
  const [adding, setAdding] = useState(false);
  const [openExpense, setOpenExpense] = useState<Expense | null>(null);
  const [closed, setClosed] = useState<DrawerCloseDetail | null>(null);

  const reload = useCallback(async (id = branchId) => {
    setLoading(true);
    const r = await actions.load(id);
    setLoading(false);
    if (r.ok) { setData(r.data); setError(null); } else setError(translateError(r.code, locale));
  }, [actions, branchId, locale]);
  useEffect(() => { if (!initial) void reload(firstBranch); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const when = (iso: string) => { const d = new Date(iso); return `${date(d, { weekday: 'long', day: 'numeric', month: 'long', timeZone: timezone })} · ${time(minuteIn(d, timezone))}`; };
  const at = (iso: string) => time(minuteIn(new Date(iso), timezone));

  const receiptCols: Column<DrawerReceipt>[] = [
    { key: 'code', header: t.finance.colNumber, cell: (r) => <Link href={routes.receipt(r.id)} className="tabular whitespace-nowrap font-semibold text-ink hover:text-brand focus-visible:text-brand"><bdi dir="ltr">{r.code}</bdi></Link> },
    { key: 'time', header: t.finance.colTime, cell: (r) => <span className="tabular whitespace-nowrap text-ink2">{at(r.createdAt)}</span> },
    { key: 'student', header: t.finance.colStudent, cell: (r) => <span className="block max-w-48 truncate font-medium text-ink">{r.student.name}</span> },
    { key: 'method', header: t.finance.colMethod, hideBelow: 'md', cell: (r) => <MethodPill method={r.method} /> },
    { key: 'amount', header: t.finance.colAmount, numeric: true, cell: (r) => r.voided
      ? <span className="inline-flex items-center gap-2"><Pill tone="danger" dot={false} icon={<Ban aria-hidden className="size-3.5" />}>{t.finance.statusVoid}</Pill><span className="whitespace-nowrap text-ink2 line-through">{money(r.amount)}</span></span>
      : <span className={cn('whitespace-nowrap font-semibold', r.method === 'CASH' ? 'text-ink' : 'text-ink2')}>{r.method === 'CASH' ? '+' : ''}{money(r.amount)}</span> },
  ];
  const expenseCols: Column<Expense>[] = [
    { key: 'time', header: t.finance.colTime, cell: (e) => <span className="tabular whitespace-nowrap text-ink2">{at(e.createdAt)}</span> },
    { key: 'desc', header: t.cash.description, cell: (e) => <span className="block max-w-56 truncate font-medium text-ink">{e.description}</span> },
    { key: 'cat', header: t.cash.category, hideBelow: 'md', cell: (e) => <CategoryPill category={e.category} /> },
    { key: 'by', header: t.finance.colBy, hideBelow: 'lg', cell: (e) => <span className="text-ink2">{e.createdBy ?? '—'}</span> },
    { key: 'amount', header: t.finance.colAmount, numeric: true, cell: (e) => e.voided
      ? <span className="inline-flex items-center gap-2"><Pill tone="danger" dot={false} icon={<Ban aria-hidden className="size-3.5" />}>{t.finance.statusVoid}</Pill><span className="whitespace-nowrap text-ink2 line-through">{money(e.amount)}</span></span>
      : <span className="whitespace-nowrap font-semibold text-ink">−{money(e.amount)}</span> },
  ];
  const reversalCols: Column<ReversalItem>[] = [
    { key: 'what', header: t.cash.reversalWhat, cell: (r) => (
      <span className="min-w-0"><span className="block font-medium text-ink">{r.kind === 'RECEIPT' ? f(t.cash.reversalReceipt, { code: r.label }) : f(t.cash.reversalExpense, { name: iso(r.label) })}</span>
        {r.reason && <span className="block max-w-72 truncate text-xs text-ink2">{r.reason}</span>}</span>
    ) },
    { key: 'amount', header: t.finance.colAmount, numeric: true, cell: (r) => <span className="whitespace-nowrap font-semibold text-ink">{r.amount > 0 ? '+' : '−'}{money(Math.abs(r.amount))}</span> },
  ];

  const empty = data && !data.receipts.length && !data.expenses.length && !data.reversalItems.length;

  return (
    <>
      <PageHeader title={t.cash.drawerTitle}
        description={data ? (data.since ? f(t.cash.sinceLast, { when: when(data.since) }) : t.cash.sinceNever) : t.cash.drawerBody}
        actions={<>
          <Button variant="secondary" iconStart={<MinusCircle className="size-4" />} disabled={!data} onClick={() => setAdding(true)}>{t.cash.drawerExpenseCta}</Button>
          <Link href={routes.closes} className={buttonClass('secondary')}><History aria-hidden className="size-4" />{t.cash.history}</Link>
        </>} />

      {branches.length > 1 && (
        <div className="mb-5 max-w-xs">
          <Select label={t.student.branch} value={branchId} options={branches.map((b) => ({ value: b.id, label: b.name }))}
            onChange={(e) => { setBranchId(e.target.value); setClosed(null); void reload(e.target.value); }} />
        </div>
      )}

      {closed && (
        <div className="mb-5">
          <AttentionBar tone="info" icon={<CheckCircle2 />} title={f(t.cash.closedTitle, { n: num(closed.number), branch: iso(closed.branchName) })}
            text={f(t.cash.closedBody, { handed: money(closed.handedOver), carried: money(closed.carried) })}>
            <Link href={routes.close(closed.id)} className={buttonClass('secondary', 'sm')}>{t.cash.viewReport}</Link>
          </AttentionBar>
        </div>
      )}

      {error ? (
        <Card padded={false}><EmptyState kind="error" title={error} body={t.states.errorBody} action={<Button onClick={() => void reload()}>{t.common.retry}</Button>} /></Card>
      ) : (
        // Mobile reads math → close → activity; desktop keeps the close beside both.
        <div className="grid gap-5 lg:grid-cols-12">
          <SectionCard className="self-start lg:col-span-7 xl:col-span-8" title={t.cash.mathTitle} description={data ? data.branch.name : undefined} icon={<Vault />}>
            {!data || loading && !data ? <Skeleton className="h-40" /> : (
              <dl className="text-sm">
                <MathRow label={t.cash.opening} sub={data.lastClose ? f(t.cash.openingSub, { n: num(data.lastClose.number) }) : t.cash.openingNone} value={money(data.opening)} />
                <MathRow label={t.cash.cashIn} sub={f(t.cash.cashInSub, { count: num(data.receipts.filter((r) => r.method === 'CASH' && !r.voided).length) })} sign="+" value={money(data.cashIn)} />
                <MathRow label={t.cash.cashOut} sub={f(t.cash.cashOutSub, { count: num(data.expenses.filter((e) => !e.voided).length) })} sign="−" value={money(data.cashOut)} />
                {(data.reversals !== 0 || data.reversalItems.length > 0) && (
                  <MathRow label={t.cash.reversals} sub={t.cash.reversalsSub} sign={data.reversals < 0 ? '−' : '+'} value={money(Math.abs(data.reversals))} />
                )}
                <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2 border-t-2 border-line2 pt-4">
                  <dt className="font-semibold text-ink">{t.cash.expected}</dt>
                  <dd className="display tabular text-2xl font-semibold text-ink">{money(data.expected)}</dd>
                </div>
                {data.digitalIn > 0 && <p className="mt-3 text-xs text-ink2">{f(t.cash.digitalNote, { amount: money(data.digitalIn) })}</p>}
              </dl>
            )}
          </SectionCard>
          <aside className="min-w-0 lg:col-span-5 lg:row-span-2 xl:col-span-4">
            <div className="lg:sticky lg:top-24">
              {data ? <CloseCard key={`${data.branch.id}-${data.lastClose?.id ?? 'none'}`} drawer={data} actions={actions} onStale={() => void reload()}
                onClosed={(c) => { setClosed(c); void reload(); }} /> : <Skeleton className="h-96 rounded-2xl" />}
            </div>
          </aside>
          <section aria-label={t.cash.movements} className="min-w-0 self-start lg:col-span-7 xl:col-span-8">
            <div className="mb-3">
              <Tabs label={t.cash.movements} value={tab} onChange={setTab} items={[
                { id: 'receipts', label: t.cash.tabReceipts, count: data?.receipts.length ?? 0 },
                { id: 'expenses', label: t.cash.tabExpenses, count: data?.expenses.length ?? 0 },
                ...(data?.reversalItems.length ? [{ id: 'reversals', label: t.cash.tabReversals, count: data.reversalItems.length }] : []),
              ]} />
            </div>
            {empty ? (
              <Card padded={false}><EmptyState kind="money" title={t.cash.emptyTitle} body={t.cash.emptyBody} /></Card>
            ) : tab === 'expenses' ? (
              <Table caption={t.cash.tabExpenses} columns={expenseCols} rows={data?.expenses ?? []} rowKey={(e) => e.id} loading={loading && !data}
                onRowClick={(e) => setOpenExpense(e)} empty={<EmptyState kind="money" title={t.cash.noDrawerExpenses} body={t.cash.noDrawerExpensesBody} />} />
            ) : tab === 'reversals' ? (
              <Table caption={t.cash.tabReversals} columns={reversalCols} rows={data?.reversalItems ?? []} rowKey={(r) => r.id} />
            ) : (
              <Table caption={t.cash.tabReceipts} columns={receiptCols} rows={data?.receipts ?? []} rowKey={(r) => r.id} loading={loading && !data}
                empty={<EmptyState kind="money" title={t.cash.noReceipts} body={t.cash.noReceiptsBody} />} />
            )}
          </section>
        </div>
      )}

      <ExpenseForm open={adding} onClose={() => setAdding(false)} viewer={viewer} branches={branches} today={today} drawerBranch={branchId}
        save={actions.addExpense} onSaved={() => { setTab('expenses'); void reload(); }} />
      <ExpenseModal expense={openExpense} open={!!openExpense} onClose={() => setOpenExpense(null)} viewer={viewer} today={today} timezone={timezone}
        voidExpense={actions.voidExpense} onChange={() => void reload()} />
    </>
  );
}

function MathRow({ label, sub, value, sign }: { label: string; sub: string; value: string; sign?: '+' | '−' }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line py-3 last:border-0">
      <dt className="min-w-0"><span className="block font-medium text-ink">{label}</span><span className="block text-xs text-ink2">{sub}</span></dt>
      <dd className="tabular whitespace-nowrap font-semibold text-ink">{sign && <span aria-hidden className="me-1 text-ink2">{sign}</span>}{value}</dd>
    </div>
  );
}

/** The close form: count → difference (reason if any) → hand over → the rest carries over → confirm. */
function CloseCard({ drawer, actions, onStale, onClosed }: {
  drawer: OpenDrawer; actions: DrawerActions; onStale: () => void; onClosed: (c: DrawerCloseDetail) => void;
}) {
  const { t, f, money, locale } = usePrefs();
  const [counted, setCounted] = useState('');
  const [handed, setHanded] = useState('');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [banner, setBanner] = useState<string>();

  const c = counted.trim() ? parseMoney(counted) : null;
  const h = handed.trim() ? parseMoney(handed) : 0;
  const diff = c === null ? null : c - drawer.expected;
  const carried = c !== null && h !== null ? c - h : null;

  function check(): boolean {
    const e: Record<string, string> = {};
    if (!counted.trim()) e.counted = t.cash.countedRequired;
    else if (c === null) e.counted = t.cash.amountInvalid;
    if (diff !== null && diff !== 0 && reason.trim().length < 3) e.reason = t.cash.reasonRequired;
    if (h === null) e.handed = t.cash.amountInvalid;
    else if (c !== null && h > c) e.handed = t.cash.handedTooMuch;
    setErrors(e);
    return !Object.keys(e).length;
  }

  async function confirm() {
    setBusy(true);
    const r = await actions.close({ branchId: drawer.branch.id, lastCloseId: drawer.lastClose?.id ?? null, expected: drawer.expected, counted: c!, handedOver: h!,
      differenceReason: diff ? reason.trim() : undefined, note: note.trim() || undefined });
    setBusy(false);
    setConfirming(false);
    if (!r.ok) {
      if (r.code === 'DRAWER_CHANGED') setStale(true);
      else if (r.code === 'VALIDATION_FAILED' && r.fields) setErrors({ ...(r.fields.differenceReason ? { reason: t.cash.reasonRequired } : {}), ...(r.fields.handedOver ? { handed: t.cash.handedTooMuch } : {}) });
      else setBanner(translateError(r.code, locale));
      return;
    }
    onClosed(r.data);
  }

  const summary: [string, ReactNode][] = c === null || h === null ? [] : [
    [t.cash.expected, money(drawer.expected)],
    [t.cash.counted, money(c)],
    [t.cash.difference, <DifferencePill key="d" difference={diff!} />],
    [t.cash.handedOver, money(h)],
    [t.cash.carried, money(carried!)],
  ];

  return (
    <SectionCard title={t.cash.closeTitle} description={t.cash.closeBody} icon={<Lock />}>
      <div className="flex flex-col gap-4">
        {stale && (
          <AttentionBar tone="warning" icon={<RefreshCw />} title={t.cash.staleTitle} text={t.cash.staleBody}>
            <Button size="sm" onClick={() => { setStale(false); setCounted(''); setHanded(''); setReason(''); onStale(); }}>{t.cash.refresh}</Button>
          </AttentionBar>
        )}
        {banner && <AttentionBar tone="danger" icon={<CircleAlert />} title={banner} />}
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-xl bg-card2 px-4 py-3">
          <span className="text-sm text-ink2">{t.cash.expected}</span>
          <span className="display tabular whitespace-nowrap text-xl font-semibold text-ink">{money(drawer.expected)}</span>
        </div>
        <MoneyInput label={t.cash.counted} required value={counted} error={errors.counted} hint={t.cash.countedHint}
          onChange={(v) => { setCounted(v); setErrors((e) => ({ ...e, counted: '', reason: '' })); setStale(false); }} />
        {diff !== null && (
          <div role="status" className="flex flex-wrap items-center gap-2 text-sm">
            <DifferencePill difference={diff} />
            <span className="text-ink2">{diff === 0 ? t.cash.balancedLine : t.cash.differenceLine}</span>
          </div>
        )}
        {diff !== null && diff !== 0 && (
          <Input label={t.cash.differenceReason} required maxLength={300} value={reason} error={errors.reason} placeholder={t.cash.differencePlaceholder}
            onChange={(e) => { setReason(e.target.value); setErrors((x) => ({ ...x, reason: '' })); }} />
        )}
        <MoneyInput label={t.cash.handedOver} value={handed} error={errors.handed}
          hint={carried !== null && carried >= 0 ? f(t.cash.carriedHint, { amount: money(carried) }) : t.cash.handedHint}
          end={c !== null && c > 0 ? <button type="button" className="me-2 rounded-lg px-2 py-1 text-xs font-semibold text-brand hover:bg-card2 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-focus/30"
            onClick={() => { setHanded(poundsText(c)); setErrors((e) => ({ ...e, handed: '' })); }}>{t.cash.handAll}</button> : undefined}
          onChange={(v) => { setHanded(v); setErrors((e) => ({ ...e, handed: '' })); }} />
        <Input label={t.cash.note} optionalLabel={t.common.optional} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
        <Button variant="primary" size="lg" iconStart={<Lock className="size-4" />} disabled={stale} onClick={() => { if (check()) setConfirming(true); }}>{t.cash.closeCta}</Button>
        <p className="flex items-start gap-2 text-xs text-ink2"><Undo2 aria-hidden className="mt-0.5 size-3.5 shrink-0" />{t.cash.finalNote}</p>
      </div>

      <Modal open={confirming} onClose={() => setConfirming(false)} title={f(t.cash.confirmTitle, { branch: iso(drawer.branch.name) })} description={t.cash.confirmBody}
        footer={<>
          <Button onClick={() => setConfirming(false)}>{t.common.back}</Button>
          <Button variant="primary" loading={busy} iconStart={<Lock className="size-4" />} onClick={() => void confirm()}>{t.cash.confirmCta}</Button>
        </>}>
        <dl className="divide-y divide-line text-sm">
          {summary.map(([k, v]) => <div key={k} className="flex items-center justify-between gap-4 py-2.5"><dt className="text-ink2">{k}</dt><dd className="tabular font-semibold text-ink">{v}</dd></div>)}
        </dl>
        {diff ? <p className="mt-3 text-sm text-ink2"><span className="font-medium text-ink">{t.cash.differenceReason}: </span>{reason}</p> : null}
        <p className="mt-4 flex items-start gap-2 text-sm text-warning"><ReceiptText aria-hidden className="mt-0.5 size-4 shrink-0" />{t.cash.finalWarning}</p>
      </Modal>
    </SectionCard>
  );
}
