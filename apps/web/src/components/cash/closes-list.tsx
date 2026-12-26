'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { HandCoins, Lock, MinusCircle, PlusCircle, Vault } from 'lucide-react';
import { addDays, minuteIn, translateError } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { PageHeader } from '@/components/shell/app-shell';
import { Button, Card, Checkbox, EmptyState, Input, KpiCard, Select, Table, Tabs, buttonClass, type Column } from '@/components/ui';
import { DifferencePill } from './common';
import type { CashRoutes, ClosesList, ClosesQuery, DrawerCloseSummary, Result } from './types';

type Range = 'week' | 'month' | 'last30' | 'custom';

/** Drawer closes of a period (List template): what was handed over, shortages and excesses with their reasons. Pure view. */
export function ClosesView({ today, timezone, load, routes, branches }: {
  today: string; timezone: string; load: (q: ClosesQuery) => Promise<Result<ClosesList>>; routes: CashRoutes; branches: { id: string; name: string }[];
}) {
  const { t, f, num, money, date, time, locale } = usePrefs();
  const router = useRouter();
  const [query, setQuery] = useState<ClosesQuery>({ from: addDays(today, -30), to: today });
  const [data, setData] = useState<ClosesList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [onlyDiff, setOnlyDiff] = useState(false);

  useEffect(() => {
    let live = true;
    setLoading(true);
    void load(query).then((r) => {
      if (!live) return;
      setLoading(false);
      if (r.ok) { setData(r.data); setError(null); } else setError(r.fields?.to?.[0] === 'tooLong' ? t.finance.rangeTooLong : translateError(r.code, locale));
    });
    return () => { live = false; };
  }, [query, load, t, locale]);

  const range: Range = query.to !== today ? 'custom' : query.from === addDays(today, -6) ? 'week' : query.from === `${today.slice(0, 7)}-01` ? 'month' : query.from === addDays(today, -30) ? 'last30' : 'custom';
  const setRange = (r: string) => setQuery((x) => ({ ...x, to: today, from: r === 'week' ? addDays(today, -6) : r === 'month' ? `${today.slice(0, 7)}-01` : addDays(today, -30) }));
  const rows = useMemo(() => (data?.items ?? []).filter((c) => !onlyDiff || c.difference !== 0), [data, onlyDiff]);
  const totals = data?.totals;

  const columns: Column<DrawerCloseSummary>[] = [
    { key: 'n', header: t.cash.colClose, cell: (c) => <Link href={routes.close(c.id)} onClick={(e) => e.stopPropagation()} className="tabular font-semibold text-ink hover:text-brand focus-visible:text-brand">{f(t.cash.closeNo, { n: num(c.number) })}</Link> },
    { key: 'when', header: t.cash.colClosedAt, cell: (c) => { const d = new Date(c.closedAt); return <span className="tabular whitespace-nowrap text-ink2">{date(d, { day: 'numeric', month: 'short', timeZone: timezone })} · {time(minuteIn(d, timezone))}</span>; } },
    ...(branches.length > 1 ? [{ key: 'branch', header: t.student.branch, hideBelow: 'md' as const, cell: (c: DrawerCloseSummary) => <span className="text-ink2">{c.branchName}</span> }] : []),
    { key: 'by', header: t.cash.colClosedBy, hideBelow: 'lg', cell: (c) => <span className="text-ink2">{c.closedBy ?? '—'}</span> },
    { key: 'expected', header: t.cash.colExpected, numeric: true, hideBelow: 'lg', cell: (c) => <span className="whitespace-nowrap text-ink2">{money(c.expected)}</span> },
    { key: 'diff', header: t.cash.difference, cell: (c) => <DifferencePill difference={c.difference} /> },
    { key: 'handed', header: t.cash.colHanded, numeric: true, cell: (c) => <span className="whitespace-nowrap font-semibold text-ink">{money(c.handedOver)}</span> },
  ];

  return (
    <>
      <PageHeader crumbs={[{ label: t.cash.drawerTitle, href: routes.drawer() }, { label: t.cash.history }]} title={t.cash.historyTitle} description={t.cash.historyBody}
        actions={<Link href={routes.drawer()} className={buttonClass('primary')}><Vault aria-hidden className="size-4" />{t.cash.openDrawer}</Link>} />

      <div className="mb-5 flex flex-wrap items-end gap-3">
        <Tabs label={t.finance.rangeLabel} value={range} onChange={setRange}
          items={[{ id: 'week', label: t.finance.rangeWeek }, { id: 'month', label: t.finance.rangeMonth }, { id: 'last30', label: t.cash.range30 }]} />
        <div className="flex items-end gap-2">
          <Input label={t.finance.from} type="date" ltr className="w-40" value={query.from} max={today}
            onChange={(e) => e.target.value && setQuery((x) => ({ ...x, from: e.target.value, to: x.to && x.to < e.target.value ? e.target.value : x.to }))} />
          <Input label={t.finance.to} type="date" ltr className="w-40" value={query.to} min={query.from} max={today}
            onChange={(e) => e.target.value && setQuery((x) => ({ ...x, to: e.target.value }))} />
        </div>
      </div>

      <dl aria-label={t.cash.historyTitle} className="mb-6 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <KpiCard loading={loading && !data} icon={<Lock />} label={t.cash.kpiCloses} value={num(totals?.count ?? 0)} line={t.cash.kpiClosesLine} />
        <KpiCard loading={loading && !data} icon={<HandCoins />} label={t.cash.kpiHanded} value={money(totals?.handedOver ?? 0)} line={t.cash.kpiHandedLine} />
        <KpiCard loading={loading && !data} icon={<MinusCircle />} label={t.cash.kpiShortage} value={money(-(totals?.shortage ?? 0))} warn={!!totals?.shortage} line={t.cash.kpiShortageLine} />
        <KpiCard loading={loading && !data} icon={<PlusCircle />} label={t.cash.kpiExcess} value={money(totals?.excess ?? 0)} line={t.cash.kpiExcessLine} />
      </dl>

      {error ? (
        <Card padded={false}><EmptyState kind="error" title={error} body={t.states.errorBody} action={<Button onClick={() => setRange('last30')}>{t.cash.range30}</Button>} /></Card>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-4">
            {branches.length > 1 && (
              <Select label={t.student.branch} className="min-w-36 flex-1 sm:w-48 sm:flex-none [&>label]:sr-only" value={query.branchId ?? ''} placeholder={t.student.all}
                options={branches.map((b) => ({ value: b.id, label: b.name }))} onChange={(e) => setQuery((x) => ({ ...x, branchId: e.target.value || undefined }))} />
            )}
            <Checkbox label={t.cash.onlyDiff} checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} />
          </div>
          <Table caption={t.cash.historyTitle} columns={columns} rows={rows} rowKey={(c) => c.id} loading={loading && !data} onRowClick={(c) => router.push(routes.close(c.id))}
            empty={onlyDiff && data?.items.length
              ? <EmptyState kind="search" title={t.cash.noDiffs} body={t.cash.noDiffsBody} />
              : <EmptyState kind="money" title={t.cash.noCloses} body={t.cash.noClosesBody} action={<Link href={routes.drawer()} className={buttonClass('primary')}><Vault aria-hidden className="size-4" />{t.cash.openDrawer}</Link>} />} />
        </>
      )}
    </>
  );
}
