'use client';

import type { ReactNode } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { usePrefs } from '@/components/providers';
import { cn } from '@/lib/cn';
import { Skeleton } from './skeleton';

/**
 * KPI figure card (Devora navy band, both themes; same family as Devora Real Estate). Render inside a
 * `<dl>`: label + icon, big figure with a small unit, then a bottom row with an optional rate bar or a
 * plain line, and — when a `series` is given — the change vs the previous period as a chip
 * (sign + arrow + color, never color alone; `good` decides which direction counts as better).
 * `warn` turns the bar and line amber (e.g. a plan limit reached) and is always paired with text.
 */
export function KpiCard({ icon, label, value, unit, line, bar, series, good = 'up', warn, loading, className }: {
  icon: ReactNode; label: string; value: string; unit?: string; line?: string; bar?: number;
  series?: number[]; good?: 'up' | 'down'; warn?: boolean; loading?: boolean; className?: string;
}) {
  const { num } = usePrefs();
  let chip: ReactNode = null;
  if (series && series.length >= 2) {
    const now = series[series.length - 1]!;
    const prev = series[series.length - 2]!;
    const pct = prev ? Math.round(((now - prev) / prev) * 1000) / 10 : 0;
    const up = pct >= 0;
    const improved = good === 'up' ? up : !up;
    const Arrow = up ? TrendingUp : TrendingDown;
    chip = (
      <span className={cn('ms-auto inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold', improved ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger')}>
        <Arrow aria-hidden className="flip-rtl size-3.5" />
        <bdi dir="ltr" className="tabular">{up ? '+' : '−'}{num(Math.abs(pct))}%</bdi>
      </span>
    );
  }
  return (
    <div data-theme="dark" className={cn(className, 'surface-navy relative isolate min-w-0 overflow-hidden rounded-2xl px-4 py-4 transition-base hover:-translate-y-0.5 sm:px-5 sm:py-4.5')}>
      <span aria-hidden className="pointer-events-none absolute -end-10 -top-10 -z-10 size-32 rounded-full bg-[radial-gradient(circle,var(--glow-accent),transparent_70%)]" />
      <dt className="flex items-center justify-between gap-3 text-sm font-medium text-ink2">
        <span className="truncate">{label}</span>
        <span aria-hidden className="flex shrink-0 text-accent [&>svg]:size-5">{icon}</span>
      </dt>
      <dd className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 whitespace-nowrap">
        {loading ? <Skeleton className="h-8 w-24" /> : (
          <>
            <bdi dir="ltr" className={cn('display tabular font-semibold leading-none text-ink sm:text-3xl', value.length > 8 ? 'text-xl' : 'text-2xl')}>{value}</bdi>
            {unit && <span className="text-sm font-medium text-ink2">{unit}</span>}
          </>
        )}
      </dd>
      <dd className="mt-3.5 flex min-h-6 items-center gap-3">
        {bar !== undefined && (
          <span aria-hidden className="h-1.5 min-w-10 flex-1 overflow-hidden rounded-full bg-line2">
            <span className={cn('block h-full rounded-full', warn ? 'bg-warning' : 'bg-accent')} style={{ width: `${Math.round(Math.max(0, Math.min(1, bar)) * 100)}%` }} />
          </span>
        )}
        {line && <span className={cn('min-w-0 flex-1 truncate text-xs', warn ? 'font-medium text-warning' : 'text-ink2', chip && 'max-sm:hidden')}>{line}</span>}
        {chip}
      </dd>
    </div>
  );
}
