'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Ban, Banknote, Download, ReceiptText, Search, Smartphone, Wallet } from 'lucide-react';
import { PAYMENT_METHODS, addDays, dayIn, foldArabic, minuteIn, translateError, type PaymentMethod } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { PageHeader } from '@/components/shell/app-shell';
import { AttentionBar, Button, Card, EmptyState, Input, KpiCard, Pill, Select, Table, Tabs, buttonClass, useToast, type Column } from '@/components/ui';
import { cn } from '@/lib/cn';
import { MethodPill, useMethodLabel } from './common';
import type { FinanceRoutes, ReceiptList, ReceiptQuery, ReceiptSummary, Result } from './types';

type Range = 'today' | 'yesterday' | 'week' | 'month' | 'custom';

/**
 * W7 — receipts (List template): a period (today by default), what was collected by method, and every
 * receipt including void ones (marked, not counted). Search filters the loaded period. Pure view.
 */
export function ReceiptsView({ today, timezone, initialQuery, load, exportList, routes, branches }: {
  today: string;
  /** The center's time zone (receipt times are shown in center time). */
  timezone: string;
  initialQuery?: ReceiptQuery;
  load: (q: ReceiptQuery) => Promise<Result<ReceiptList>>;
  /** The same list for a file; the API records every export (who, period, filters, count). */
  exportList: (q: ReceiptQuery) => Promise<Result<ReceiptList>>;
  routes: FinanceRoutes;
  branches: { id: string; name: string }[];
}) {
  const { t, f, num, money, date, time, locale } = usePrefs();
  const router = useRouter();
  const { show } = useToast();
  const methodLabel = useMethodLabel();
  const [query, setQuery] = useState<ReceiptQuery>({ from: today, to: today, status: 'all', ...initialQuery });
  const [data, setData] = useState<ReceiptList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [q, setQ] = useState('');

  useEffect(() => {
    let live = true;
    setLoading(true);
    void load(query).then((r) => {
      if (!live) return;
      setLoading(false);
      if (r.ok) { setData(r.data); setError(null); }
      else setError(r.fields?.to?.[0] === 'tooLong' ? t.finance.rangeTooLong : translateError(r.code, locale));
    });
    return () => { live = false; };
  }, [query, load, reload, t, locale]);

  const range: Range = query.from === today && query.to === today ? 'today'
    : query.from === addDays(today, -1) && query.to === addDays(today, -1) ? 'yesterday'
    : query.from === addDays(today, -6) && query.to === today ? 'week'
    : query.from === `${today.slice(0, 7)}-01` && query.to === today ? 'month' : 'custom';
  const setRange = (r: string) => {
    const from = r === 'yesterday' ? addDays(today, -1) : r === 'week' ? addDays(today, -6) : r === 'month' ? `${today.slice(0, 7)}-01` : today;
    setQuery((x) => ({ ...x, from, to: r === 'yesterday' ? from : today }));
  };

  const rows = useMemo(() => matching(data?.items ?? [], q), [data, q]);
  const [exporting, setExporting] = useState(false);
  const totals = data?.totals;
  const digital = totals ? totals.byMethod.WALLET + totals.byMethod.INSTAPAY : 0;
  const multiDay = query.from !== query.to;

  const columns: Column<ReceiptSummary>[] = [
    { key: 'code', header: t.finance.colNumber, cell: (r) => (
      <Link href={routes.receipt(r.id)} onClick={(e) => e.stopPropagation()} className="tabular font-semibold text-ink hover:text-brand focus-visible:text-brand"><bdi dir="ltr">{r.code}</bdi></Link>
    ) },
    { key: 'time', header: t.finance.colTime, cell: (r) => {
      const d = new Date(r.createdAt);
      return <span className="tabular text-ink2">{multiDay ? `${date(d, { day: 'numeric', month: 'short', timeZone: timezone })} · ` : ''}{time(minuteIn(d, timezone))}</span>;
    } },
    { key: 'student', header: t.finance.colStudent, cell: (r) => (
      <span className="min-w-0"><span className="block truncate font-medium text-ink">{r.student.name}</span><span className="block text-xs text-ink2"><bdi dir="ltr" className="tabular">{r.student.code}</bdi></span></span>
    ) },
    { key: 'method', header: t.finance.colMethod, hideBelow: 'md', cell: (r) => <MethodPill method={r.method} /> },
    { key: 'by', header: t.finance.colBy, hideBelow: 'lg', cell: (r) => <span className="text-ink2">{r.createdBy ?? '—'}</span> },
    { key: 'status', header: t.finance.colStatus, cell: (r) => r.voided
      ? <Pill tone="danger" dot={false} icon={<Ban aria-hidden className="size-3.5" />}>{t.finance.statusVoid}</Pill>
      : <Pill tone="success">{t.finance.statusValid}</Pill> },
    { key: 'amount', header: t.finance.colAmount, numeric: true, cell: (r) => <span className={cn('whitespace-nowrap font-semibold', r.voided ? 'text-ink2 line-through' : 'text-ink')}>{money(r.amount)}</span> },
  ];

  async function exportCsv() {
    if (!data || exporting) return;
    setExporting(true);
    const r = await exportList(query);
    setExporting(false);
    if (!r.ok) { show({ tone: 'error', title: translateError(r.code, locale) }); return; }
    const out = matching(r.data.items, q);
    const stamp = (iso: string) => { const d = new Date(iso); const m = minuteIn(d, timezone); return `${dayIn(d, timezone)} ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
    const head = [t.finance.colNumber, t.finance.issuedAt, t.finance.colStudent, t.students.code, t.finance.colMethod, t.finance.reference, t.finance.colAmount, t.finance.colBy, t.finance.colStatus, t.money.voidReason];
    // Text that a spreadsheet would read as a formula is prefixed with ' (CSV injection).
    const esc = (raw: string) => { const v = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw; return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
    const body = out.map((r) => [r.code, stamp(r.createdAt), r.student.name, String(r.student.code), methodLabel(r.method), r.reference ?? '', (r.amount / 100).toFixed(2),
      r.createdBy ?? '', r.voided ? t.finance.statusVoid : t.finance.statusValid, r.voidReason ?? ''].map(esc).join(','));
    const blob = new Blob([`\uFEFF${[head.map(esc).join(','), ...body].join('\n')}`], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `receipts-${query.from}${multiDay ? `_${query.to}` : ''}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    show({ tone: 'success', title: t.finance.exported });
  }

  return (
    <>
      <PageHeader title={t.finance.receiptsTitle} description={t.finance.receiptsBody}
        actions={<>
          <Button variant="secondary" iconStart={<Download className="size-4" />} disabled={!rows.length} loading={exporting} onClick={() => void exportCsv()}>{t.common.export}</Button>
          <Link href={routes.collect()} className={buttonClass('primary')}><Wallet aria-hidden className="size-4" />{t.money.collectPayment}</Link>
        </>} />

      <div className="mb-5 flex flex-wrap items-end gap-3">
        <Tabs label={t.finance.rangeLabel} value={range} onChange={setRange}
          items={[{ id: 'today', label: t.finance.rangeToday }, { id: 'yesterday', label: t.finance.rangeYesterday }, { id: 'week', label: t.finance.rangeWeek }, { id: 'month', label: t.finance.rangeMonth }]} />
        <div className="flex items-end gap-2">
          <Input label={t.finance.from} type="date" ltr className="w-40" value={query.from} max={today}
            onChange={(e) => e.target.value && setQuery((x) => ({ ...x, from: e.target.value, to: x.to && x.to < e.target.value ? e.target.value : x.to }))} />
          <Input label={t.finance.to} type="date" ltr className="w-40" value={query.to} min={query.from} max={today}
            onChange={(e) => e.target.value && setQuery((x) => ({ ...x, to: e.target.value }))} />
        </div>
      </div>

      <dl aria-label={t.finance.receiptsTitle} className="mb-6 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <KpiCard loading={loading && !data} icon={<ReceiptText />} label={t.finance.kpiCollected} value={money(totals?.amount ?? 0)} line={f(t.finance.kpiCollectedLine, { count: num(totals?.count ?? 0) })} />
        <KpiCard loading={loading && !data} icon={<Banknote />} label={t.finance.kpiCash} value={money(totals?.byMethod.CASH ?? 0)} line={t.finance.kpiCashLine} />
        <KpiCard loading={loading && !data} icon={<Smartphone />} label={t.finance.kpiDigital} value={money(digital)} line={t.finance.kpiDigitalLine} />
        <KpiCard loading={loading && !data} icon={<Ban />} label={t.finance.kpiVoided} value={num(totals?.voided ?? 0)} warn={!!totals?.voided} line={t.finance.kpiVoidedLine} />
      </dl>

      {error ? (
        <Card padded={false}>
          <EmptyState kind="error" title={error} body={t.states.errorBody} action={<Button onClick={() => (range === 'custom' ? setRange('today') : setReload((n) => n + 1))}>{range === 'custom' ? t.finance.rangeToday : t.common.retry}</Button>} />
        </Card>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <Input label={t.finance.searchReceipts} hideLabel type="search" placeholder={t.finance.searchReceipts} iconStart={<Search />}
              className="w-full sm:min-w-60 sm:max-w-sm sm:flex-1" value={q} onChange={(e) => setQ(e.target.value)} />
            <Select label={t.finance.colMethod} className="min-w-36 flex-1 sm:w-44 sm:flex-none [&>label]:sr-only" value={query.method ?? ''} placeholder={t.finance.methodAll}
              options={PAYMENT_METHODS.map((m) => ({ value: m, label: methodLabel(m) }))}
              onChange={(e) => setQuery((x) => ({ ...x, method: (e.target.value || undefined) as PaymentMethod | undefined }))} />
            <Select label={t.finance.colStatus} className="min-w-36 flex-1 sm:w-40 sm:flex-none [&>label]:sr-only" value={query.status ?? 'all'}
              options={[{ value: 'all', label: t.finance.statusAll }, { value: 'valid', label: t.finance.statusValid }, { value: 'void', label: t.finance.statusVoid }]}
              onChange={(e) => setQuery((x) => ({ ...x, status: e.target.value as ReceiptQuery['status'] }))} />
            {branches.length > 1 && (
              <Select label={t.student.branch} className="min-w-36 flex-1 sm:w-48 sm:flex-none [&>label]:sr-only" value={query.branchId ?? ''} placeholder={t.student.all}
                options={branches.map((b) => ({ value: b.id, label: b.name }))} onChange={(e) => setQuery((x) => ({ ...x, branchId: e.target.value || undefined }))} />
            )}
          </div>
          {data?.truncated && <div className="mb-4"><AttentionBar tone="info" icon={<ReceiptText />} title={t.finance.truncated} /></div>}
          <Table caption={t.finance.receiptsTitle} columns={columns} rows={rows} rowKey={(r) => r.id} loading={loading && !data}
            onRowClick={(r) => router.push(routes.receipt(r.id))}
            empty={q.trim()
              ? <EmptyState kind="search" title={t.finance.noReceiptMatch} body={t.finance.emptyReceiptsBody} />
              : <EmptyState kind="money" title={t.finance.emptyReceipts} body={t.finance.emptyReceiptsBody}
                  action={<Link href={routes.collect()} className={buttonClass('primary')}><Wallet aria-hidden className="size-4" />{t.money.collectPayment}</Link>} />} />
        </>
      )}
    </>
  );
}

/** The search box filters the loaded period: receipt number, student code or name (Arabic-tolerant). */
function matching(items: ReceiptSummary[], raw: string): ReceiptSummary[] {
  const q = raw.trim();
  const term = foldArabic(q);
  if (!term) return items;
  return items.filter((r) => r.code.toLowerCase().includes(q.toLowerCase()) || String(r.student.code) === q || foldArabic(r.student.name).includes(term));
}
