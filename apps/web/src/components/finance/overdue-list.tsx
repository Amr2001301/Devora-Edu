'use client';

import { iso } from '@/lib/bidi';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BellRing, CalendarClock, CircleAlert, Phone, ReceiptText, Search, Send, Wallet } from 'lucide-react';
import { REMINDER_GAP_HOURS, addDays, dayIn, foldArabic, minuteIn, translateError } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { PageHeader } from '@/components/shell/app-shell';
import { Button, Card, EmptyState, Input, KpiCard, Pill, Select, Table, buttonClass, useToast, type Column } from '@/components/ui';
import { DueState, useDayShort } from './common';
import type { FinanceRoutes, OverdueActions, OverdueList, OverdueRow, Result } from './types';

/**
 * W8 — arrears (List template): every student with fees past due, biggest first. Per student: how much,
 * since when, which groups, the guardian's number (call), and a fee reminder (at most once per
 * REMINDER_GAP_HOURS; the API enforces it too) or straight to collecting. Pure view.
 */
export function OverdueView({ load, actions, routes, branches, groups, now, timezone }: {
  load: (q: { branchId?: string; groupId?: string }) => Promise<Result<OverdueList>>;
  actions: OverdueActions;
  routes: FinanceRoutes;
  branches: { id: string; name: string }[];
  /** Group filter options; left out, the groups that have arrears (from the unfiltered list). */
  groups?: { id: string; name: string }[];
  /** The current moment (ISO), so "reminded recently" matches the API's window. */
  now: string;
  timezone: string;
}) {
  const { t, f, num, money, time, locale } = usePrefs();
  const { show } = useToast();
  const day = useDayShort();
  const [filter, setFilter] = useState<{ branchId?: string; groupId?: string }>({});
  const [data, setData] = useState<OverdueList | null>(null);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [seenGroups, setSeenGroups] = useState<Map<string, string>>(new Map());
  const groupOptions = groups ?? [...seenGroups].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, locale));

  useEffect(() => {
    let live = true;
    void load(filter).then((r) => {
      if (!live) return;
      if (r.ok) {
        setData(r.data);
        setFailed(false);
        if (!filter.groupId) setSeenGroups(new Map(r.data.items.flatMap((i) => i.groups).map((g) => [g.id, g.name])));
      } else setFailed(true);
    });
    return () => { live = false; };
  }, [filter, load, reload]);

  const nowMs = Date.parse(now);
  const today = dayIn(new Date(nowMs), timezone);
  const recent = (row: OverdueRow) => !!row.lastReminder && nowMs - Date.parse(row.lastReminder.createdAt) < REMINDER_GAP_HOURS * 3_600_000;
  const whenLabel = (iso: string) => {
    const d = new Date(iso);
    const dd = dayIn(d, timezone);
    const at = time(minuteIn(d, timezone));
    if (dd === today) return f(t.finance.todayAt, { time: at });
    if (dd === addDays(today, -1)) return f(t.finance.yesterdayAt, { time: at });
    return day(dd);
  };

  const rows = useMemo(() => {
    const term = foldArabic(q.trim());
    const items = data?.items ?? [];
    return term ? items.filter((r) => foldArabic(r.student.name).includes(term) || String(r.student.code) === q.trim()) : items;
  }, [data, q]);
  const old = (data?.items ?? []).filter((r) => r.daysLate > 30).length;
  const reminded = (data?.items ?? []).filter((r) => r.lastReminder && nowMs - Date.parse(r.lastReminder.createdAt) < 24 * 3_600_000).length;

  async function remind(row: OverdueRow) {
    setBusy(row.student.id);
    const r = await actions.remind(row.student.id);
    setBusy(null);
    if (r.ok) {
      setData((d) => d && { ...d, items: d.items.map((x) => (x.student.id === row.student.id ? { ...x, lastReminder: r.data.reminder } : x)) });
      show({ tone: 'success', title: f(t.finance.remindSent, { name: iso(row.guardian?.name ?? '') }) });
    } else {
      show({ tone: 'error', title: r.code === 'REMINDER_TOO_SOON' ? t.finance.remindTooSoon : translateError(r.code, locale) });
    }
  }

  const columns: Column<OverdueRow>[] = [
    { key: 'student', header: t.finance.colStudent, cell: (r) => (
      <span className="min-w-0">
        <Link href={routes.student(r.student.id)} className="block truncate font-semibold text-ink hover:text-brand focus-visible:text-brand">{r.student.name}</Link>
        <span className="block text-xs text-ink2"><bdi dir="ltr" className="tabular">{r.student.code}</bdi>{branches.length > 1 ? ` · ${r.student.branchName}` : ''}</span>
      </span>
    ) },
    { key: 'groups', header: t.finance.colGroups, hideBelow: 'lg', className: 'min-w-56', cell: (r) => (
      <ul className="flex flex-col gap-0.5 text-xs text-ink2">{r.groups.map((g) => <li key={g.id} className="truncate" title={g.name}>{g.name}</li>)}</ul>
    ) },
    { key: 'oldest', header: t.finance.colOldest, cell: (r) => (
      <span className="flex flex-col items-start gap-1"><DueState dueDate={r.oldestDue} today={today} /><span className="text-xs text-ink2">{day(r.oldestDue, true)}</span></span>
    ) },
    { key: 'guardian', header: t.finance.colGuardian, hideBelow: 'md', cell: (r) => r.guardian ? (
      <span className="min-w-0">
        <span className="block truncate text-ink">{r.guardian.name}</span>
        <a href={`tel:${r.guardian.phone}`} className="inline-flex items-center gap-1 text-xs text-brand hover:underline"><Phone aria-hidden className="size-3" /><bdi dir="ltr" className="tabular">{r.guardian.phone}</bdi></a>
      </span>
    ) : <span className="text-ink3">{t.finance.noGuardian}</span> },
    { key: 'reminder', header: t.finance.colReminder, hideBelow: 'lg', cell: (r) => r.lastReminder
      ? <Pill tone={r.lastReminder.status === 'SENT' ? 'success' : 'info'} dot={false} icon={<BellRing aria-hidden className="size-3.5" />}>{f(t.finance.remindedAgo, { when: whenLabel(r.lastReminder.createdAt) })}</Pill>
      : <span className="text-ink3">—</span> },
    { key: 'amount', header: t.finance.colAmount, numeric: true, cell: (r) => <span className="whitespace-nowrap font-semibold text-danger">{money(r.amount)}</span> },
    { key: 'actions', header: t.finance.colActions, cell: (r) => (
      <span className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
        <Button size="sm" variant="secondary" iconStart={<Send className="size-3.5" />} loading={busy === r.student.id}
          disabled={recent(r) || !r.guardian} title={recent(r) ? t.finance.remindTooSoon : !r.guardian ? t.finance.noGuardian : undefined}
          aria-label={`${recent(r) ? t.finance.reminded : t.finance.remind} — ${r.student.name}`} onClick={() => void remind(r)}>
          {recent(r) ? t.finance.reminded : t.finance.remind}
        </Button>
        <Link href={routes.collect(r.student.id)} aria-label={`${t.finance.collectShort} — ${r.student.name}`} className={buttonClass('primary', 'sm')}>
          <Wallet aria-hidden className="size-3.5" />{t.finance.collectShort}
        </Link>
      </span>
    ) },
  ];

  return (
    <>
      <PageHeader title={t.finance.overdueTitle} description={t.finance.overdueBody}
        actions={<Link href={routes.receipts()} className={buttonClass('secondary')}><ReceiptText aria-hidden className="size-4" />{t.nav.receipts}</Link>} />

      <dl aria-label={t.finance.overdueTitle} className="mb-6 grid grid-cols-2 gap-3.5 lg:grid-cols-3">
        <KpiCard className="col-span-2 lg:col-span-1" loading={!data && !failed} icon={<CircleAlert />} label={t.finance.kpiOverdue} value={money(data?.totals.amount ?? 0)}
          warn={!!data?.totals.amount} line={f(t.finance.kpiOverdueLine, { count: num(data?.totals.students ?? 0) })} />
        <KpiCard loading={!data && !failed} icon={<CalendarClock />} label={t.finance.kpiOld} value={num(old)} warn={old > 0} line={t.finance.kpiOldLine} />
        <KpiCard loading={!data && !failed} icon={<BellRing />} label={t.finance.kpiReminded} value={num(reminded)} line={t.finance.kpiRemindedLine} />
      </dl>

      {failed ? (
        <Card padded={false}>
          <EmptyState kind="error" title={t.states.errorTitle} body={t.states.errorBody} action={<Button onClick={() => setReload((n) => n + 1)}>{t.common.retry}</Button>} />
        </Card>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <Input label={t.finance.searchOverdue} hideLabel type="search" placeholder={t.finance.searchOverdue} iconStart={<Search />}
              className="w-full sm:min-w-60 sm:max-w-sm sm:flex-1" value={q} onChange={(e) => setQ(e.target.value)} />
            <Select label={t.finance.colGroups} className="min-w-0 flex-1 sm:w-56 sm:flex-none [&>label]:sr-only" value={filter.groupId ?? ''} placeholder={t.finance.groupAll}
              options={groupOptions.map((g) => ({ value: g.id, label: g.name }))} onChange={(e) => setFilter((x) => ({ ...x, groupId: e.target.value || undefined }))} />
            {branches.length > 1 && (
              <Select label={t.student.branch} className="min-w-0 flex-1 sm:w-48 sm:flex-none [&>label]:sr-only" value={filter.branchId ?? ''} placeholder={t.student.all}
                options={branches.map((b) => ({ value: b.id, label: b.name }))} onChange={(e) => setFilter((x) => ({ ...x, branchId: e.target.value || undefined }))} />
            )}
          </div>
          <Table caption={t.finance.overdueTitle} columns={columns} rows={rows} rowKey={(r) => r.student.id} loading={!data}
            empty={q.trim() || filter.groupId || filter.branchId
              ? <EmptyState kind="search" title={t.students.noMatchTitle} body={t.students.noMatchBody} />
              : <EmptyState kind="money" title={t.finance.emptyOverdue} body={t.finance.emptyOverdueBody} />} />
        </>
      )}
    </>
  );
}
