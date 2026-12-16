'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, CirclePause, Plus, Search, UserPlus, Users } from 'lucide-react';
import { translateError, type Grade } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { PageHeader } from '@/components/shell/app-shell';
import { Avatar, Button, Card, EmptyState, IconButton, Input, KpiCard, Select, Table, Tabs, buttonClass, type Column, type SortState } from '@/components/ui';
import { ContactButtons, StudentStatus, useGradeLabel, useGradeOptions } from './common';
import type { Result, StudentBranch, StudentListItem, StudentPage, StudentQuery, StudentRoutes, StudentStatus as Status } from './types';

const PAGE_SIZE = 25;

/**
 * W3 — students (List template): one main action, search (name / code / guardian mobile, Arabic
 * spelling-tolerant on the server), status tabs, grade and branch filters, sortable server-side table
 * with pagination. Balance and today's attendance columns join with their slices. Pure view.
 */
export function StudentsList({ branches, fetchPage, routes, initialPage }: {
  branches: StudentBranch[];
  fetchPage: (q: StudentQuery) => Promise<Result<StudentPage>>;
  routes: StudentRoutes;
  /** For the wireframe review states (loading / error) without a real request. */
  initialPage?: StudentPage | 'loading' | 'error';
}) {
  const { t, f, num, locale } = usePrefs();
  const router = useRouter();
  const gradeLabel = useGradeLabel();
  const gradeOptions = useGradeOptions();
  const multiBranch = branches.length > 1;

  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState<Status>('all');
  const [grade, setGrade] = useState<Grade | ''>('');
  const [branchId, setBranchId] = useState('');
  const [sort, setSort] = useState<SortState>({ key: 'name', dir: 'asc' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState<StudentPage | null>(typeof initialPage === 'object' ? initialPage : null);
  const [error, setError] = useState<string | null>(initialPage === 'error' ? translateError('INTERNAL_ERROR', locale) : null);
  const [loading, setLoading] = useState(initialPage === undefined || initialPage === 'loading');
  const [reload, setReload] = useState(0);
  const seq = useRef(0);
  const frozen = initialPage === 'loading' || initialPage === 'error';

  useEffect(() => {
    const id = setTimeout(() => { setDebounced(q.trim()); setPage(1); }, 250);
    return () => clearTimeout(id);
  }, [q]);

  useEffect(() => {
    if (frozen) return;
    const n = ++seq.current;
    setLoading(true);
    void fetchPage({
      q: debounced, grade, branchId, status,
      sort: (sort?.key as StudentQuery['sort']) ?? 'name', dir: sort?.dir ?? 'asc', page, pageSize: PAGE_SIZE,
    }).then((r) => {
      if (n !== seq.current) return;
      setLoading(false);
      if (r.ok) { setData(r.data); setError(null); } else setError(translateError(r.code, locale));
    });
  }, [debounced, grade, branchId, status, sort, page, fetchPage, frozen, locale, reload]);

  const counts = data?.counts;
  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = !!(debounced || grade || branchId || status !== 'all');

  const columns: Column<StudentListItem>[] = [
    { key: 'name', header: t.students.name, sortable: true, cell: (s) => (
      <span className="flex items-center gap-3">
        <Avatar name={s.name} size="sm" />
        <span className="min-w-0">
          <Link href={routes.profile(s.id)} onClick={(e) => e.stopPropagation()} className="block max-w-72 truncate font-medium text-ink hover:text-brand hover:underline" title={s.name}>{s.name}</Link>
          <span className="block text-xs text-ink2 lg:hidden"><bdi dir="ltr" className="tabular">#{s.code}</bdi> · {gradeLabel(s.grade)}</span>
        </span>
      </span>
    ) },
    { key: 'code', header: t.students.code, sortable: true, hideBelow: 'lg', cell: (s) => <bdi dir="ltr" className="tabular text-ink2">#{s.code}</bdi> },
    { key: 'grade', header: t.students.grade, hideBelow: 'lg', cell: (s) => gradeLabel(s.grade) },
    { key: 'parent', header: t.students.parent, hideBelow: 'md', cell: (s) => s.primaryGuardian ? (
      <span className="flex items-center justify-between gap-3">
        <span className="block min-w-0 leading-tight">
          <span className="block truncate">{s.primaryGuardian.name}</span>
          <bdi dir="ltr" className="tabular text-xs text-ink2">{s.primaryGuardian.phone}</bdi>
        </span>
        <span onClick={(e) => e.stopPropagation()} className="max-lg:hidden"><ContactButtons name={s.primaryGuardian.name} phone={s.primaryGuardian.phone} /></span>
      </span>
    ) : <span className="text-ink2">—</span> },
    ...(multiBranch ? [{ key: 'branch', header: t.student.branch, hideBelow: 'lg' as const, cell: (s: StudentListItem) => s.branchName }] : []),
    { key: 'status', header: t.students.status, cell: (s) => <StudentStatus active={s.active} className="whitespace-nowrap" /> },
  ];

  const empty = counts && counts.all === 0 && !debounced && !grade && !branchId ? (
    <EmptyState kind="students" title={t.students.emptyTitle} body={t.students.emptyBody}
      action={<Link href={routes.create} className={buttonClass('primary')}><Plus aria-hidden className="size-4" />{t.students.new}</Link>} />
  ) : (
    <EmptyState kind="search" title={t.students.noMatchTitle} body={t.students.noMatchBody}
      action={filtered ? <Button onClick={() => { setQ(''); setGrade(''); setBranchId(''); setStatus('all'); setPage(1); }}>{t.common.all}</Button> : undefined} />
  );

  return (
    <>
      <PageHeader
        eyebrow={`${t.nav.groupDaily} · ${t.nav.students}`}
        title={t.students.title}
        description={counts ? f(t.students.count, { count: num(counts.active) }) : t.common.loading}
        actions={<Link href={routes.create} className={buttonClass('primary')}><Plus aria-hidden className="size-4" />{t.students.new}</Link>}
      />

      <dl aria-label={t.student.listSummary} className="mb-6 grid grid-cols-2 gap-3.5 lg:grid-cols-3">
        <KpiCard className="col-span-2 lg:col-span-1" loading={!counts} icon={<Users />} label={t.student.kpiActive} value={num(counts?.active ?? 0)}
          bar={counts && counts.all ? counts.active / counts.all : undefined} line={counts ? f(t.student.kpiOfAll, { count: num(counts.all) }) : undefined} />
        <KpiCard loading={!counts} icon={<UserPlus />} label={t.student.kpiNew} value={num(counts?.newThisMonth ?? 0)} line={t.student.kpiNewLine} />
        <KpiCard loading={!counts} icon={<CirclePause />} label={t.student.kpiInactive} value={num(counts?.inactive ?? 0)} line={t.student.kpiInactiveLine} />
      </dl>

      {error ? (
        <Card padded={false}>
          <EmptyState kind="error" title={t.states.errorTitle} body={t.states.errorBody} action={<Button onClick={() => setReload((n) => n + 1)}>{t.common.retry}</Button>} />
        </Card>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <Tabs
              label={t.student.statusLabel}
              value={status}
              onChange={(v) => { setStatus(v as Status); setPage(1); }}
              items={[
                { id: 'all', label: t.common.all, count: counts?.all },
                { id: 'active', label: t.student.tabActive, count: counts?.active },
                { id: 'inactive', label: t.student.tabInactive, count: counts?.inactive },
              ]}
            />
            <Input
              label={t.students.searchPlaceholder} hideLabel type="search" placeholder={t.students.searchPlaceholder} iconStart={<Search />}
              className="min-w-60 flex-1 sm:max-w-sm" value={q} onChange={(e) => setQ(e.target.value)}
            />
            <Select label={t.students.grade} className="w-48 [&>label]:sr-only" value={grade} placeholder={t.student.grades} options={gradeOptions}
              onChange={(e) => { setGrade(e.target.value as Grade | ''); setPage(1); }} />
            {multiBranch && (
              <Select label={t.student.branch} className="w-48 [&>label]:sr-only" value={branchId} placeholder={t.student.all}
                options={branches.map((b) => ({ value: b.id, label: b.name }))} onChange={(e) => { setBranchId(e.target.value); setPage(1); }} />
            )}
          </div>

          <Table
            caption={t.students.title} columns={columns} rows={data?.items ?? []} rowKey={(r) => r.id} loading={loading && !data}
            sort={sort} onSort={(s) => { setSort(s); setPage(1); }} empty={empty} onRowClick={(r) => router.push(routes.profile(r.id))}
          />

          {total > PAGE_SIZE && (
            <nav aria-label={t.common.page} className="mt-4 flex items-center justify-between text-sm text-ink2">
              <p className="tabular">{num((page - 1) * PAGE_SIZE + 1)}–{num(Math.min(total, page * PAGE_SIZE))} {t.common.of} {num(total)}</p>
              <div className="flex gap-1">
                <IconButton label={t.common.back} variant="secondary" size="sm" disabled={page === 1} onClick={() => setPage((p) => p - 1)} icon={<ChevronLeft className="flip-rtl size-4" />} />
                <IconButton label={t.common.next} variant="secondary" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} icon={<ChevronRight className="flip-rtl size-4" />} />
              </div>
            </nav>
          )}
        </>
      )}
    </>
  );
}
