'use client';

import { useEffect, useMemo, useState } from 'react';
import { Ban, Info, Plus, Search, TrendingDown, Vault, Wallet } from 'lucide-react';
import { EXPENSE_CATEGORIES, addDays, foldArabic, translateError, type ExpenseCategory } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { PageHeader } from '@/components/shell/app-shell';
import { AttentionBar, Button, Card, EmptyState, Input, KpiCard, Pill, Select, Table, Tabs, type Column } from '@/components/ui';
import { MethodPill, useDayShort } from '@/components/finance/common';
import { cn } from '@/lib/cn';
import { CategoryPill, ExpenseForm, ExpenseModal, useCategoryLabel } from './common';
import type { CashViewer, Expense, ExpenseActions, ExpensesList, ExpensesQuery, Result } from './types';

type Range = 'today' | 'week' | 'month' | 'custom';

/**
 * Expenses (List template): a period (this month by default), the total by category, and every expense
 * including void ones (marked, not counted). New expense in a modal; an expense opens to its void. Pure view.
 */
export function ExpensesView({ today, timezone, viewer, load, actions, branches }: {
  today: string; timezone: string; viewer: CashViewer; load: (q: ExpensesQuery) => Promise<Result<ExpensesList>>; actions: ExpenseActions; branches: { id: string; name: string }[];
}) {
  const { t, f, num, money, locale } = usePrefs();
  const day = useDayShort();
  const catLabel = useCategoryLabel();
  const [query, setQuery] = useState<ExpensesQuery>({ from: `${today.slice(0, 7)}-01`, to: today, status: 'all' });
  const [data, setData] = useState<ExpensesList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<Expense | null>(null);

  useEffect(() => {
    let live = true;
    setLoading(true);
    void load(query).then((r) => {
      if (!live) return;
      setLoading(false);
      if (r.ok) { setData(r.data); setError(null); } else setError(r.fields?.to?.[0] === 'tooLong' ? t.finance.rangeTooLong : translateError(r.code, locale));
    });
    return () => { live = false; };
  }, [query, load, reload, t, locale]);

  const range: Range = query.to !== today ? 'custom' : query.from === today ? 'today' : query.from === addDays(today, -6) ? 'week' : query.from === `${today.slice(0, 7)}-01` ? 'month' : 'custom';
  const setRange = (r: string) => setQuery((x) => ({ ...x, to: today, from: r === 'today' ? today : r === 'week' ? addDays(today, -6) : `${today.slice(0, 7)}-01` }));

  const rows = useMemo(() => {
    const term = foldArabic(q.trim());
    return (data?.items ?? []).filter((e) => !term || foldArabic(e.description).includes(term) || (e.reference ?? '').toLowerCase().includes(q.trim().toLowerCase()));
  }, [data, q]);
  const totals = data?.totals;
  const top = totals ? (Object.entries(totals.byCategory) as [ExpenseCategory, number][]).sort((a, b) => b[1] - a[1])[0] : undefined;

  const columns: Column<Expense>[] = [
    { key: 'day', header: t.cash.spentOn, cell: (e) => <span className="tabular whitespace-nowrap text-ink2">{day(e.spentOn)}</span> },
    { key: 'desc', header: t.cash.description, cell: (e) => (
      <span className="min-w-0"><span className="block max-w-64 truncate font-medium text-ink">{e.description}</span>
        <span className="block text-xs text-ink2 md:hidden">{catLabel(e.category)}</span></span>
    ) },
    { key: 'cat', header: t.cash.category, hideBelow: 'md', cell: (e) => <CategoryPill category={e.category} /> },
    ...(branches.length > 1 ? [{ key: 'branch', header: t.student.branch, hideBelow: 'lg' as const, cell: (e: Expense) => <span className="whitespace-nowrap text-ink2">{e.branchName}</span> }] : []),
    { key: 'method', header: t.finance.colMethod, hideBelow: 'lg', cell: (e) => e.fromDrawer ? <Pill tone="accent" dot={false} icon={<Vault aria-hidden className="size-3.5" />}>{t.cash.fromDrawerShort}</Pill> : <MethodPill method={e.method} /> },
    { key: 'by', header: t.finance.colBy, hideBelow: 'lg', cell: (e) => <span className="text-ink2">{e.createdBy ?? '—'}</span> },
    { key: 'status', header: t.finance.colStatus, cell: (e) => e.voided
      ? <Pill tone="danger" dot={false} icon={<Ban aria-hidden className="size-3.5" />}>{t.finance.statusVoid}</Pill>
      : <Pill tone="success">{t.finance.statusValid}</Pill> },
    { key: 'amount', header: t.finance.colAmount, numeric: true, cell: (e) => <span className={cn('whitespace-nowrap font-semibold', e.voided ? 'text-ink2 line-through' : 'text-ink')}>{money(e.amount)}</span> },
  ];

  return (
    <>
      <PageHeader title={t.cash.expensesTitle} description={t.cash.expensesBody}
        actions={<Button variant="primary" iconStart={<Plus className="size-4" />} onClick={() => setAdding(true)}>{viewer.privileged ? t.cash.newExpense : t.cash.newDrawerExpense}</Button>} />

      {!viewer.privileged && <div className="mb-5"><AttentionBar tone="info" icon={<Info />} title={t.cash.deskNoteTitle} text={t.cash.deskNote} /></div>}

      <div className="mb-5 flex flex-wrap items-end gap-3">
        <Tabs label={t.finance.rangeLabel} value={range} onChange={setRange}
          items={[{ id: 'today', label: t.finance.rangeToday }, { id: 'week', label: t.finance.rangeWeek }, { id: 'month', label: t.finance.rangeMonth }]} />
        <div className="flex items-end gap-2">
          <Input label={t.finance.from} type="date" ltr className="w-40" value={query.from} max={today}
            onChange={(e) => e.target.value && setQuery((x) => ({ ...x, from: e.target.value, to: x.to && x.to < e.target.value ? e.target.value : x.to }))} />
          <Input label={t.finance.to} type="date" ltr className="w-40" value={query.to} min={query.from} max={today}
            onChange={(e) => e.target.value && setQuery((x) => ({ ...x, to: e.target.value }))} />
        </div>
      </div>

      <dl aria-label={t.cash.expensesTitle} className="mb-6 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <KpiCard loading={loading && !data} icon={<TrendingDown />} label={t.cash.kpiSpent} value={money(totals?.amount ?? 0)} line={f(t.cash.kpiSpentLine, { count: num(totals?.count ?? 0) })} />
        <KpiCard loading={loading && !data} icon={<Vault />} label={t.cash.kpiFromDrawer} value={money(totals?.fromDrawer ?? 0)} line={t.cash.kpiFromDrawerLine} />
        <KpiCard loading={loading && !data} icon={<Wallet />} label={t.cash.kpiTop} value={top ? money(top[1]) : '—'} line={top ? catLabel(top[0]) : t.cash.kpiTopNone} />
        <KpiCard loading={loading && !data} icon={<Ban />} label={t.finance.kpiVoided} value={num(totals?.voided ?? 0)} warn={!!totals?.voided} line={t.finance.kpiVoidedLine} />
      </dl>

      {error ? (
        <Card padded={false}><EmptyState kind="error" title={error} body={t.states.errorBody} action={<Button onClick={() => (range === 'custom' ? setRange('month') : setReload((n) => n + 1))}>{range === 'custom' ? t.finance.rangeMonth : t.common.retry}</Button>} /></Card>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <Input label={t.cash.searchExpenses} hideLabel type="search" placeholder={t.cash.searchExpenses} iconStart={<Search />}
              className="w-full sm:min-w-60 sm:max-w-sm sm:flex-1" value={q} onChange={(e) => setQ(e.target.value)} />
            <Select label={t.cash.category} className="min-w-36 flex-1 sm:w-44 sm:flex-none [&>label]:sr-only" value={query.category ?? ''} placeholder={t.cash.categoryAll}
              options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: catLabel(c) }))}
              onChange={(e) => setQuery((x) => ({ ...x, category: (e.target.value || undefined) as ExpenseCategory | undefined }))} />
            <Select label={t.finance.colStatus} className="min-w-36 flex-1 sm:w-40 sm:flex-none [&>label]:sr-only" value={query.status ?? 'all'}
              options={[{ value: 'all', label: t.finance.statusAll }, { value: 'valid', label: t.finance.statusValid }, { value: 'void', label: t.finance.statusVoid }]}
              onChange={(e) => setQuery((x) => ({ ...x, status: e.target.value as ExpensesQuery['status'] }))} />
            {branches.length > 1 && (
              <Select label={t.student.branch} className="min-w-36 flex-1 sm:w-48 sm:flex-none [&>label]:sr-only" value={query.branchId ?? ''} placeholder={t.student.all}
                options={branches.map((b) => ({ value: b.id, label: b.name }))} onChange={(e) => setQuery((x) => ({ ...x, branchId: e.target.value || undefined }))} />
            )}
          </div>
          <Table caption={t.cash.expensesTitle} columns={columns} rows={rows} rowKey={(e) => e.id} loading={loading && !data} onRowClick={(e) => setOpen(e)}
            empty={q.trim()
              ? <EmptyState kind="search" title={t.cash.noExpenseMatch} body={t.cash.emptyExpensesBody} />
              : <EmptyState kind="money" title={t.cash.emptyExpenses} body={t.cash.emptyExpensesBody}
                  action={<Button variant="primary" iconStart={<Plus className="size-4" />} onClick={() => setAdding(true)}>{viewer.privileged ? t.cash.newExpense : t.cash.newDrawerExpense}</Button>} />} />
        </>
      )}

      <ExpenseForm open={adding} onClose={() => setAdding(false)} viewer={viewer} branches={branches} today={today} save={actions.add} onSaved={() => setReload((n) => n + 1)} />
      <ExpenseModal expense={open} open={!!open} onClose={() => setOpen(null)} viewer={viewer} today={today} timezone={timezone} voidExpense={actions.void}
        onChange={() => setReload((n) => n + 1)} />
    </>
  );
}
