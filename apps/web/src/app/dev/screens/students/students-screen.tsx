'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Download, Plus, Search } from 'lucide-react';
import { usePrefs } from '@/components/providers';
import { ScreenFrame, parseState } from '@/components/dev/screen-frame';
import { PageHeader } from '@/components/shell/app-shell';
import { AttendanceStatus, Avatar, Badge, Button, Card, EmptyState, IconButton, Select, Table, Tabs, type Column, type SortState } from '@/components/ui';
import { GRADES, STUDENTS, type MockStudent } from '@/mock/data';

const PAGE = 12;

/** W3 — students (List template): title + one main action, search + filters, sortable table, pagination. */
export function StudentsScreen({ state }: { state?: string }) {
  const { t, f, locale, money, num } = usePrefs();
  const view = parseState(state);
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [grade, setGrade] = useState('');
  const [sort, setSort] = useState<SortState>({ key: 'name', dir: 'asc' });
  const [page, setPage] = useState(0);
  const all = view === 'empty' ? [] : STUDENTS;

  const filtered = useMemo(() => {
    let rows = all.filter((s) => (tab === 'overdue' ? s.balance > 0 : tab === 'inactive' ? !s.active : true));
    if (grade) rows = rows.filter((s) => s.grade.en === grade);
    if (q.trim()) {
      const term = q.trim().toLowerCase();
      rows = rows.filter((s) => s.name.includes(q.trim()) || s.code.toLowerCase().includes(term) || s.parentPhone.includes(term));
    }
    if (sort) {
      rows = [...rows].sort((a, b) => {
        const v = sort.key === 'balance' ? a.balance - b.balance : sort.key === 'code' ? a.code.localeCompare(b.code) : a.name.localeCompare(b.name, 'ar');
        return sort.dir === 'asc' ? v : -v;
      });
    }
    return rows;
  }, [all, tab, grade, q, sort]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const rows = filtered.slice(page * PAGE, page * PAGE + PAGE);

  const columns: Column<MockStudent>[] = [
    { key: 'name', header: t.students.name, sortable: true, cell: (s) => (
      <span className="flex items-center gap-3">
        <Avatar name={s.name} size="sm" />
        <span className="min-w-0">
          <span className="block max-w-72 truncate font-medium" title={s.name}>{s.name}</span>
          <span className="block text-xs text-ink2 lg:hidden" dir="ltr">{s.code}</span>
        </span>
      </span>
    ) },
    { key: 'code', header: t.students.code, sortable: true, hideBelow: 'lg', cell: (s) => <span className="tabular text-ink2" dir="ltr">{s.code}</span> },
    { key: 'grade', header: t.students.grade, hideBelow: 'md', cell: (s) => s.grade[locale] },
    { key: 'parent', header: t.students.parent, hideBelow: 'lg', cell: (s) => (
      <span className="block leading-tight"><span className="block">{s.parentName}</span><span className="tabular text-xs text-ink2" dir="ltr">{s.parentPhone}</span></span>
    ) },
    { key: 'today', header: t.common.today, hideBelow: 'md', cell: (s) => <AttendanceStatus state={s.attendance} size="sm" /> },
    { key: 'status', header: t.students.status, hideBelow: 'lg', cell: (s) => (s.active ? <Badge size="sm" tone="neutral">{t.students.active}</Badge> : <Badge size="sm" tone="warning">{t.students.inactive}</Badge>) },
    { key: 'balance', header: t.students.balance, numeric: true, sortable: true, cell: (s) => (s.balance ? <span className="font-medium text-danger">{money(s.balance)}</span> : <span className="text-ink2">—</span>) },
  ];

  const empty =
    all.length === 0 ? (
      <EmptyState kind="students" title={t.students.emptyTitle} body={t.students.emptyBody} action={<Button variant="primary" iconStart={<Plus className="size-4" />}>{t.students.new}</Button>} />
    ) : (
      <EmptyState kind="search" title={t.students.noMatchTitle} body={t.students.noMatchBody} action={<Button onClick={() => { setQ(''); setGrade(''); setTab('all'); }}>{t.common.all}</Button>} />
    );

  return (
    <ScreenFrame mobileTitle={t.students.title}>
      <PageHeader
        eyebrow={`${t.nav.groupDaily} · ${t.nav.students}`}
        title={t.students.title}
        description={view === 'loading' ? t.common.loading : f(t.students.count, { count: num(all.length) })}
        actions={<>
          <Button iconStart={<Download className="size-4" />}>{t.common.export}</Button>
          <Button variant="primary" iconStart={<Plus className="size-4" />}>{t.students.new}</Button>
        </>}
      />

      {view === 'error' ? (
        <Card padded={false}><EmptyState kind="error" title={t.states.errorTitle} body={t.states.errorBody} action={<Button>{t.common.retry}</Button>} /></Card>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <Tabs
              label={t.students.title}
              value={tab}
              onChange={(v) => { setTab(v); setPage(0); }}
              items={[
                { id: 'all', label: t.common.all, count: all.length },
                { id: 'overdue', label: t.money.overdue, count: all.filter((s) => s.balance > 0).length },
                { id: 'inactive', label: t.students.inactive, count: all.filter((s) => !s.active).length },
              ]}
            />
            <div className="relative min-w-60 flex-1 sm:max-w-sm">
              <Search aria-hidden className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-ink2" />
              <input
                value={q}
                onChange={(e) => { setQ(e.target.value); setPage(0); }}
                aria-label={t.students.searchPlaceholder}
                placeholder={t.students.searchPlaceholder}
                className="h-11 w-full rounded-sm border border-line2 bg-card pe-3 ps-9 text-sm text-ink placeholder:text-ink2 focus:border-focus focus:outline-none focus:ring-3 focus:ring-focus/20"
              />
            </div>
            <div className="w-48">
              <Select label={t.students.grade} className="[&>label]:sr-only" value={grade} onChange={(e) => setGrade(e.target.value)} placeholder={`${t.students.grade}: ${t.common.all}`} options={GRADES.map((g) => ({ value: g.en, label: g[locale] }))} />
            </div>
          </div>

          <Table caption={t.students.title} columns={columns} rows={rows} rowKey={(r) => r.id} loading={view === 'loading'} sort={sort} onSort={setSort} empty={empty} onRowClick={() => {}} />

          {view === 'normal' && filtered.length > PAGE && (
            <nav aria-label={t.common.page} className="mt-4 flex items-center justify-between text-sm text-ink2">
              <p className="tabular">{num(page * PAGE + 1)}–{num(Math.min(filtered.length, (page + 1) * PAGE))} {t.common.of} {num(filtered.length)}</p>
              <div className="flex gap-1">
                <IconButton label={t.common.back} variant="secondary" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)} icon={<ChevronLeft className="flip-rtl size-4" />} />
                <IconButton label={t.common.next} variant="secondary" size="sm" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)} icon={<ChevronRight className="flip-rtl size-4" />} />
              </div>
            </nav>
          )}
          <p className="sr-only"><Link href="/dev/screens">{t.dev.screens}</Link></p>
        </>
      )}
    </ScreenFrame>
  );
}
