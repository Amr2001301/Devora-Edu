'use client';

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { intlLocale } from '@/lib/format';
import { usePrefs } from '../providers';
import { Field, controlClass } from './field';
import type { ForcedState } from './button';

const pad = (n: number) => String(n).padStart(2, '0');
/** ISO date (YYYY-MM-DD) for a local calendar day — no time zones involved. */
export const toIso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const fromIso = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return { y: y!, m: m! - 1, d: d! };
};
/** Egypt's week starts on Saturday. */
const WEEK_START = 6;

export function monthGrid(year: number, month: number): (number | null)[] {
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const lead = (first - WEEK_START + 7) % 7;
  const cells: (number | null)[] = Array(lead).fill(null);
  for (let d = 1; d <= days; d++) cells.push(d);
  while (cells.length % 7) cells.push(null);
  return cells;
}

export interface DatePickerProps {
  label: string;
  value: string | null;
  onChange: (iso: string) => void;
  hint?: string;
  error?: string;
  disabled?: boolean;
  required?: boolean;
  forceState?: ForcedState;
  min?: string;
  max?: string;
}

/** Calendar popover with Arabic/English month names, Saturday-first weeks and arrow-key navigation (RTL aware). */
export function DatePicker({ label, value, onChange, hint, error, disabled, required, forceState, min, max }: DatePickerProps) {
  const { locale, t, date } = usePrefs();
  const [open, setOpen] = useState(false);
  const initial = value ? fromIso(value) : (() => { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth(), d: n.getDate() }; })();
  const [view, setView] = useState({ y: initial.y, m: initial.m });
  const [focusDay, setFocusDay] = useState(initial.d);
  const popId = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);

  const fmtLocale = intlLocale(locale);
  const monthLabel = new Intl.DateTimeFormat(fmtLocale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(view.y, view.m, 1)));
  const weekdays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(fmtLocale, { weekday: 'narrow', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 6 + i)))),
    [fmtLocale],
  ); // 2024-01-06 is a Saturday
  const cells = monthGrid(view.y, view.m);
  const daysInMonth = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();
  const isDisabled = (d: number) => {
    const iso = toIso(view.y, view.m, d);
    return (min && iso < min) || (max && iso > max);
  };

  useEffect(() => {
    if (!open) return;
    grid.current?.querySelector<HTMLButtonElement>(`[data-day="${focusDay}"]`)?.focus();
  }, [open, focusDay, view]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  function shiftMonth(delta: number) {
    const d = new Date(Date.UTC(view.y, view.m + delta, 1));
    setView({ y: d.getUTCFullYear(), m: d.getUTCMonth() });
    setFocusDay(1);
  }

  function onGridKey(e: KeyboardEvent) {
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
    const step: Record<string, number> = { ArrowUp: -7, ArrowDown: 7, ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1 };
    if (e.key === 'Escape') { setOpen(false); return; }
    if (e.key === 'PageUp' || e.key === 'PageDown') { e.preventDefault(); shiftMonth(e.key === 'PageUp' ? -1 : 1); return; }
    const s = step[e.key];
    if (!s) return;
    e.preventDefault();
    const next = focusDay + s;
    if (next < 1) shiftMonth(-1);
    else if (next > daysInMonth) shiftMonth(1);
    else setFocusDay(next);
  }

  const today = new Date();
  const todayIso = toIso(today.getFullYear(), today.getMonth(), today.getDate());

  return (
    <Field label={label} hint={hint} error={error} required={required}>
      {({ inputId, describedBy, invalid }) => (
        <div ref={wrap} className="relative">
          <button
            id={inputId}
            type="button"
            disabled={disabled}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-controls={popId}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            data-force={forceState}
            onClick={() => setOpen((o) => !o)}
            className={cn(controlClass, 'flex items-center justify-between gap-2 text-start')}
          >
            <span className={value ? 'text-ink' : 'text-ink2'}>
              {value ? date(new Date(`${value}T12:00:00Z`), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : locale === 'ar' ? 'اختار التاريخ' : 'Pick a date'}
            </span>
            <CalendarDays aria-hidden className="size-4 shrink-0 text-ink2" />
          </button>
          {open && (
            <div id={popId} role="dialog" aria-label={label} className="absolute start-0 top-full z-30 mt-2 w-72 animate-enter rounded-xl border border-line bg-card p-3 shadow-md">
              <div className="mb-2 flex items-center justify-between">
                <button type="button" onClick={() => shiftMonth(-1)} aria-label={locale === 'ar' ? 'الشهر اللي فات' : 'Previous month'} className="rounded-xs p-1.5 text-ink2 hover:bg-card2 hover:text-ink">
                  <ChevronLeft aria-hidden className="flip-rtl size-4" />
                </button>
                <p className="text-sm font-semibold" aria-live="polite">{monthLabel}</p>
                <button type="button" onClick={() => shiftMonth(1)} aria-label={locale === 'ar' ? 'الشهر الجاي' : 'Next month'} className="rounded-xs p-1.5 text-ink2 hover:bg-card2 hover:text-ink">
                  <ChevronRight aria-hidden className="flip-rtl size-4" />
                </button>
              </div>
              <div className="grid grid-cols-7 text-center text-xs text-ink2" aria-hidden>
                {weekdays.map((w, i) => <span key={i} className="py-1">{w}</span>)}
              </div>
              <div ref={grid} role="grid" onKeyDown={onGridKey} className="grid grid-cols-7 gap-0.5">
                {cells.map((d, i) => {
                  if (!d) return <span key={i} />;
                  const iso = toIso(view.y, view.m, d);
                  const selected = iso === value;
                  return (
                    <button
                      key={i}
                      type="button"
                      data-day={d}
                      role="gridcell"
                      aria-selected={selected}
                      aria-current={iso === todayIso ? 'date' : undefined}
                      disabled={!!isDisabled(d)}
                      tabIndex={d === focusDay ? 0 : -1}
                      onClick={() => { onChange(iso); setOpen(false); }}
                      className={cn(
                        'tabular h-9 rounded-sm text-sm transition-base disabled:opacity-30',
                        selected ? 'bg-accent-strong font-semibold text-accent-ink' : 'text-ink hover:bg-card2',
                        iso === todayIso && !selected && 'font-semibold text-accent-strong ring-1 ring-accent ring-inset',
                      )}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 flex justify-between border-t border-line pt-2">
                <button type="button" className="rounded-xs px-2 py-1 text-sm text-brand hover:underline" onClick={() => { onChange(todayIso); setOpen(false); }}>{t.common.today}</button>
                <button type="button" className="rounded-xs px-2 py-1 text-sm text-ink2 hover:text-ink" onClick={() => setOpen(false)}>{t.common.close}</button>
              </div>
            </div>
          )}
        </div>
      )}
    </Field>
  );
}
