'use client';

import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface TabItem {
  id: string;
  label: string;
  count?: number;
  disabled?: boolean;
}

/**
 * Pill tabs (WAI-ARIA tabs pattern). Arrow keys follow reading direction:
 * in RTL, ArrowLeft moves to the next tab.
 */
export function Tabs({ items, value, onChange, label, panel, variant = 'pill' }: {
  items: TabItem[]; value: string; onChange: (id: string) => void; label: string; panel?: ReactNode;
  /** pill: segmented control; underline: page-level section navigation. */
  variant?: 'pill' | 'underline';
}) {
  const base = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const enabled = items.filter((i) => !i.disabled);

  function onKey(e: KeyboardEvent) {
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
    const backward = rtl ? 'ArrowRight' : 'ArrowLeft';
    const idx = enabled.findIndex((i) => i.id === value);
    let next = -1;
    if (e.key === forward) next = (idx + 1) % enabled.length;
    else if (e.key === backward) next = (idx - 1 + enabled.length) % enabled.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = enabled.length - 1;
    if (next < 0) return;
    e.preventDefault();
    const target = enabled[next]!;
    onChange(target.id);
    refs.current[items.indexOf(target)]?.focus();
  }

  return (
    <div className="min-w-0 max-w-full">
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={onKey}
        className={variant === 'pill'
          ? 'inline-flex max-w-full gap-1 overflow-x-auto rounded-full border border-line bg-card2 p-1'
          : 'flex max-w-full gap-6 overflow-x-auto border-b border-line'}
      >
        {items.map((item, i) => {
          const selected = item.id === value;
          return (
            <button
              key={item.id}
              ref={(el) => { refs.current[i] = el; }}
              role="tab"
              type="button"
              id={`${base}-tab-${item.id}`}
              aria-selected={selected}
              aria-controls={panel ? `${base}-panel` : undefined}
              tabIndex={selected ? 0 : -1}
              disabled={item.disabled}
              onClick={() => onChange(item.id)}
              className={cn(
                'inline-flex items-center gap-2 whitespace-nowrap text-sm font-medium transition-base disabled:opacity-40',
                variant === 'pill'
                  ? cn('h-9 rounded-full px-4', selected ? 'bg-card text-ink shadow-sm' : 'text-ink2 hover:text-ink')
                  : cn(
                      'relative -mb-px h-12 border-b-2 px-0.5',
                      selected ? 'border-accent text-ink' : 'border-transparent text-ink2 hover:border-line2 hover:text-ink',
                    ),
              )}
            >
              {item.label}
              {item.count !== undefined && (
                <span className={cn('tabular rounded-full px-1.5 text-xs', selected ? 'bg-accent-soft text-accent-strong' : 'bg-line text-ink2')}>{item.count}</span>
              )}
            </button>
          );
        })}
      </div>
      {panel && (
        <div role="tabpanel" id={`${base}-panel`} aria-labelledby={`${base}-tab-${value}`} className={variant === 'pill' ? 'mt-6' : 'mt-8'} tabIndex={0}>
          {panel}
        </div>
      )}
    </div>
  );
}
