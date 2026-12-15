'use client';

import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Skeleton } from './skeleton';

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Numbers/money align to the end of the line and use tabular digits. */
  numeric?: boolean;
  sortable?: boolean;
  className?: string;
  /** Hide on narrow screens (tablet/mobile). */
  hideBelow?: 'md' | 'lg';
}

export type SortState = { key: string; dir: 'asc' | 'desc' } | null;

export interface TableProps<T> {
  caption: string;
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  empty?: ReactNode;
  density?: 'comfortable' | 'compact';
  sort?: SortState;
  onSort?: (s: SortState) => void;
  onRowClick?: (row: T) => void;
  selectedKey?: string;
}

/** Data table: reads start→end (RTL aware), sortable headers with aria-sort, skeleton and empty states. */
export function Table<T>({ caption, columns, rows, rowKey, loading, empty, density = 'comfortable', sort, onSort, onRowClick, selectedKey }: TableProps<T>) {
  const rowH = density === 'compact' ? 'h-10' : 'h-13';
  const hide = (c: Column<T>) => (c.hideBelow === 'lg' ? 'hidden lg:table-cell' : c.hideBelow === 'md' ? 'hidden md:table-cell' : '');

  function toggle(key: string) {
    if (!onSort) return;
    if (sort?.key !== key) onSort({ key, dir: 'asc' });
    else onSort(sort.dir === 'asc' ? { key, dir: 'desc' } : null);
  }

  return (
    <div className="surface min-w-0 overflow-x-auto rounded-2xl" aria-busy={loading || undefined}>
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="text-ink2">
          <tr>
            {columns.map((c) => {
              const active = sort?.key === c.key;
              const ariaSort = active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : c.sortable ? 'none' : undefined;
              const SortIcon = !active ? ArrowUpDown : sort!.dir === 'asc' ? ArrowUp : ArrowDown;
              return (
                <th key={c.key} scope="col" aria-sort={ariaSort} className={cn('eyebrow h-11 whitespace-nowrap border-b border-line px-5 text-start', c.numeric && 'text-end', hide(c), c.className)}>
                  {c.sortable && onSort ? (
                    <button type="button" onClick={() => toggle(c.key)} className={cn('inline-flex items-center gap-1 rounded-xs hover:text-ink', active && 'text-ink')}>
                      {c.header}
                      <SortIcon aria-hidden className={cn('size-3.5', !active && 'opacity-50')} />
                    </button>
                  ) : c.header}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {loading
            ? Array.from({ length: 6 }, (_, i) => (
                <tr key={i} className={cn('border-t border-line', rowH)}>
                  {columns.map((c) => (
                    <td key={c.key} className={cn('px-5', hide(c))}><Skeleton className={cn('h-3.5', c.numeric ? 'ms-auto w-16' : 'w-3/4')} /></td>
                  ))}
                </tr>
              ))
            : rows.map((row) => {
                const key = rowKey(row);
                return (
                  <tr
                    key={key}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    aria-selected={selectedKey === key || undefined}
                    className={cn('border-t border-line transition-base first:border-t-0 hover:bg-card2/60', rowH, onRowClick && 'cursor-pointer', selectedKey === key && 'bg-accent-soft')}
                  >
                    {columns.map((c) => (
                      <td key={c.key} className={cn('px-5 text-ink', c.numeric && 'tabular text-end', hide(c), c.className)}>{c.cell(row)}</td>
                    ))}
                  </tr>
                );
              })}
        </tbody>
      </table>
      {!loading && rows.length === 0 && empty}
    </div>
  );
}
