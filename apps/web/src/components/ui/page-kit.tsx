'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { Check, ChevronRight, Info } from 'lucide-react';
import { usePrefs } from '@/components/providers';
import { cn } from '@/lib/cn';

/**
 * Page building blocks shared by detail and form pages (same family as Devora Real Estate's premium kit):
 * breadcrumbs instead of a back arrow, numbered form sections with a sticky steps card, section cards with a
 * ringed icon, label–value rows, and status pills (dot + text, never colour alone).
 */

export interface Crumb { label: string; href?: string }

export function Breadcrumbs({ items, className }: { items: Crumb[]; className?: string }) {
  const { t } = usePrefs();
  return (
    <nav aria-label={t.common.breadcrumb} className={className}>
      <ol className="flex flex-wrap items-center gap-1.5 text-sm text-ink2">
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${c.label}-${i}`} className="flex min-w-0 items-center gap-1.5">
              {!last && c.href ? (
                <Link href={c.href} className="rounded-xs hover:text-brand focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-focus/30">{c.label}</Link>
              ) : (
                <span aria-current={last ? 'page' : undefined} className={cn('truncate', last && 'max-w-64 font-semibold text-accent-strong')}>{c.label}</span>
              )}
              {!last && <ChevronRight aria-hidden className="flip-rtl size-3.5 shrink-0 text-ink3" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export type PillTone = 'success' | 'warning' | 'danger' | 'info' | 'accent' | 'neutral';
const PILL: Record<PillTone, { box: string; dot: string }> = {
  success: { box: 'bg-success-soft text-success', dot: 'bg-success' },
  warning: { box: 'bg-warning-soft text-warning', dot: 'bg-warning' },
  danger: { box: 'bg-danger-soft text-danger', dot: 'bg-danger' },
  info: { box: 'bg-info-soft text-info', dot: 'bg-info' },
  accent: { box: 'bg-accent-soft text-accent-strong', dot: 'bg-accent-strong' },
  neutral: { box: 'bg-card2 text-ink2 border border-line', dot: 'bg-ink3' },
};

export function Pill({ tone = 'neutral', dot = true, icon, children, className }: { tone?: PillTone; dot?: boolean; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold', PILL[tone].box, className)}>
      {icon ?? (dot && <span aria-hidden className={cn('size-1.5 shrink-0 rounded-full', PILL[tone].dot)} />)}
      {children}
    </span>
  );
}

/** Card with a ringed icon and a display title; `trailing` holds an action. */
export function SectionCard({ title, description, icon, trailing, padded = true, children, className, id }: {
  title: string; description?: string; icon?: ReactNode; trailing?: ReactNode; padded?: boolean; children: ReactNode; className?: string; id?: string;
}) {
  return (
    <section id={id} aria-label={title} className={cn('surface min-w-0 overflow-hidden rounded-2xl', className)}>
      <header className={cn('flex flex-wrap items-start justify-between gap-3 px-5 pt-5 sm:px-6', padded ? 'pb-1' : 'border-b border-line pb-4')}>
        <div className="flex min-w-0 flex-1 basis-56 items-center gap-3">
          {icon && (
            <span aria-hidden className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-accent/40 text-accent-strong [&>svg]:size-4">
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <h2 className="display text-lg font-semibold leading-snug text-ink">{title}</h2>
            {description && <p className="mt-0.5 text-sm text-ink2">{description}</p>}
          </div>
        </div>
        {trailing && <div className="shrink-0">{trailing}</div>}
      </header>
      <div className={padded ? 'px-5 pb-5 pt-4 sm:px-6 sm:pb-6' : undefined}>{children}</div>
    </section>
  );
}

export interface FieldRow { label: string; value: ReactNode; ltr?: boolean }

/** Label–value rows in two columns with hairlines; an empty value shows a muted "not set". */
export function FieldRows({ fields, empty }: { fields: FieldRow[]; empty: string }) {
  return (
    <dl className="grid sm:grid-cols-2">
      {fields.map((f, i) => (
        <div key={f.label} className={cn('flex min-w-0 items-start justify-between gap-4 border-b border-line px-5 py-3.5 sm:px-6', i % 2 === 0 && 'sm:border-e')}>
          <dt className="shrink-0 pt-0.5 text-sm text-ink2">{f.label}</dt>
          <dd className="min-w-0 text-end text-md font-semibold text-ink [overflow-wrap:anywhere]">
            {f.value === null || f.value === undefined || f.value === '' ? (
              <span className="font-regular text-ink2">{empty}</span>
            ) : f.ltr ? <bdi dir="ltr" className="tabular">{f.value}</bdi> : f.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** A full-width bar for what this record needs now (e.g. a dropped-out student → reactivate). */
export function AttentionBar({ tone = 'warning', icon, title, text, children }: { tone?: 'warning' | 'danger' | 'info'; icon: ReactNode; title: string; text?: string; children?: ReactNode }) {
  const box = { warning: 'border-warning/30 bg-warning-soft', danger: 'border-danger/30 bg-danger-soft', info: 'border-info/30 bg-info-soft' }[tone];
  const ic = { warning: 'text-warning', danger: 'text-danger', info: 'text-info' }[tone];
  return (
    <div role="status" className={cn('flex flex-wrap items-center justify-between gap-4 rounded-2xl border px-5 py-3.5', box)}>
      <div className="flex min-w-0 items-center gap-3">
        <span aria-hidden className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl bg-card/70 [&>svg]:size-5', ic)}>{icon}</span>
        <div className="min-w-0">
          <p className="font-semibold text-ink">{title}</p>
          {text && <p className="mt-0.5 text-sm text-ink2">{text}</p>}
        </div>
      </div>
      {children && <div className="flex shrink-0 flex-wrap gap-2">{children}</div>}
    </div>
  );
}

// ─── Forms: numbered sections + sticky steps card ─────────────────────

export interface FormStep { id: string; num: string; label: string; sub: string; done?: boolean }

/**
 * Create/record pages: a sticky card beside the form lists the numbered steps (01, 02, …) with their
 * progress; phones get scrollable step chips above the form. Children are FormSection panels.
 */
export function FormLayout({ steps, title, badge, info, children }: { steps: FormStep[]; title: string; badge?: string; info?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <nav aria-label={title} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 lg:hidden">
        {steps.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="flex shrink-0 items-center gap-2 rounded-xl border border-line bg-card px-3 py-2 text-xs font-semibold text-ink shadow-xs">
            <StepNum num={s.num} done={s.done} small />
            {s.label}
          </a>
        ))}
      </nav>
      <div className="flex flex-col items-start gap-6 lg:flex-row">
        <aside className="sticky top-24 hidden w-72 shrink-0 self-start lg:block">
          <div className="surface overflow-hidden rounded-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <p className="font-semibold text-ink">{title}</p>
              {badge && <Pill tone="accent">{badge}</Pill>}
            </div>
            <nav aria-label={title} className="flex flex-col gap-0.5 p-3">
              {steps.map((s) => (
                <a key={s.id} href={`#${s.id}`} className="group flex items-start gap-3 rounded-xl px-3 py-2.5 transition-base hover:bg-accent-soft/60 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-focus/30">
                  <StepNum num={s.num} done={s.done} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold leading-snug text-ink group-hover:text-accent-strong">{s.label}</span>
                    <span className="mt-0.5 block truncate text-xs leading-snug text-ink2">{s.sub}</span>
                  </span>
                </a>
              ))}
            </nav>
            {info && (
              <div className="px-4 pb-4">
                <div className="flex gap-2.5 rounded-xl border border-info/20 bg-info-soft px-4 py-3.5 text-xs leading-relaxed text-ink">
                  <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-info" />
                  <div>{info}</div>
                </div>
              </div>
            )}
          </div>
        </aside>
        <div className="flex w-full min-w-0 flex-1 flex-col gap-5">{children}</div>
      </div>
    </div>
  );
}

function StepNum({ num, done, small }: { num: string; done?: boolean; small?: boolean }) {
  const { t } = usePrefs();
  return (
    <span className={cn(
      'inline-flex shrink-0 items-center justify-center rounded-lg border font-bold leading-none tabular',
      small ? 'size-5 rounded-md text-[0.625rem]' : 'mt-px size-7 text-xs',
      done ? 'border-transparent bg-accent-strong text-accent-ink' : 'border-accent/30 bg-accent-soft text-accent-strong',
    )}>
      {done ? <><Check aria-hidden className={small ? 'size-3' : 'size-3.5'} /><span className="sr-only">{t.common.done}</span></> : num}
    </span>
  );
}

/** One numbered panel of a create form. */
export function FormSection({ id, num, title, description, children, invalid }: { id: string; num: string; title: string; description?: string; children: ReactNode; invalid?: boolean }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn('surface min-w-0 scroll-mt-28 overflow-hidden rounded-2xl', invalid && 'ring-2 ring-danger/40')}>
      <div className="flex items-start gap-4 border-b border-line bg-card2/40 px-5 py-5 sm:px-7">
        <span aria-hidden className="mt-0.5 inline-flex size-11 shrink-0 items-center justify-center rounded-2xl border border-accent/30 bg-gradient-to-br from-accent-soft to-card text-md font-bold text-accent-strong shadow-xs tabular">
          {num}
        </span>
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="display text-md font-semibold leading-snug text-ink">{title}</h2>
          <div aria-hidden className="mt-1.5 h-px w-20 bg-gradient-to-l from-transparent to-accent ltr:bg-gradient-to-r ltr:from-accent ltr:to-transparent" />
          {description && <p className="mt-2 text-sm leading-relaxed text-ink2">{description}</p>}
        </div>
      </div>
      <div className="px-5 py-6 sm:px-7">{children}</div>
    </section>
  );
}
