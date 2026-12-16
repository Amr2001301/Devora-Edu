'use client';

import { useEffect, useRef, useState } from 'react';
import { CircleCheck, CirclePause, MessageCircle, Phone } from 'lucide-react';
import { GRADES, GRADE_LABELS, GUARDIAN_RELATIONS, normalizeEgMobile, type Grade, type GuardianRelation } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { buttonClass } from '@/components/ui';
import { telHref, whatsappHref } from '@/lib/contact';
import { cn } from '@/lib/cn';
import type { GuardianMatch, Result } from './types';

export function useGradeLabel() {
  const { locale } = usePrefs();
  return (g: Grade) => GRADE_LABELS[g]?.[locale] ?? g;
}

export function useGradeOptions() {
  const label = useGradeLabel();
  return GRADES.map((g) => ({ value: g, label: label(g) }));
}

export function useRelationLabel() {
  const { t } = usePrefs();
  return (r: GuardianRelation) => t.student[`rel${r}`];
}

export const RELATIONS = GUARDIAN_RELATIONS;

/** Active / dropped out: icon + text + color, never color alone. */
export function StudentStatus({ active, className }: { active: boolean; className?: string }) {
  const { t } = usePrefs();
  return active ? (
    <span className={cn('inline-flex items-center gap-1.5 text-sm text-success', className)}><CircleCheck aria-hidden className="size-4" />{t.students.active}</span>
  ) : (
    <span className={cn('inline-flex items-center gap-1.5 text-sm text-warning', className)}><CirclePause aria-hidden className="size-4" />{t.students.inactive}</span>
  );
}

/** The student code as people say it ("1042"), in its own LTR run. */
export function StudentCode({ code, className }: { code: number; className?: string }) {
  const { t, f } = usePrefs();
  return (
    <span className={cn('inline-flex items-center rounded-full border border-line2 bg-card2 px-2.5 py-0.5 text-xs font-semibold text-ink2', className)} title={f(t.student.codeLabel, { code: String(code) })}>
      <span className="sr-only">{t.students.code} </span>
      <bdi dir="ltr" className="tabular">#{code}</bdi>
    </span>
  );
}

/** Call + WhatsApp buttons for a guardian (deep links only: no API, no keys). */
export function ContactButtons({ name, phone, size = 'sm' }: { name: string; phone: string; size?: 'sm' | 'md' }) {
  const { t, f } = usePrefs();
  const tel = telHref(phone);
  const wa = whatsappHref(phone);
  if (!tel || !wa) return null;
  const cls = cn(buttonClass('secondary', size), 'px-0', size === 'sm' ? 'size-9' : 'size-11');
  return (
    <span className="inline-flex gap-1.5">
      <a href={tel} className={cls} aria-label={f(t.student.call, { name })} title={f(t.student.call, { name })}><Phone aria-hidden className="size-4" /></a>
      <a href={wa} target="_blank" rel="noopener noreferrer" className={cls} aria-label={f(t.student.whatsapp, { name })} title={f(t.student.whatsapp, { name })}>
        <MessageCircle aria-hidden className="size-4" />
      </a>
    </span>
  );
}

/**
 * Looks a guardian up by mobile once the number is valid (debounced). `null` match = new guardian.
 * Returns `undefined` while the number is incomplete or the lookup is running.
 */
export function useGuardianLookup(phone: string, lookup: (phone: string) => Promise<Result<GuardianMatch | null>>) {
  const normalized = normalizeEgMobile(phone);
  const [state, setState] = useState<{ phone: string; match: GuardianMatch | null } | null>(null);
  const seq = useRef(0);
  useEffect(() => {
    if (!normalized) return;
    const n = ++seq.current;
    const timer = setTimeout(async () => {
      const r = await lookup(normalized);
      if (n === seq.current) setState({ phone: normalized, match: r.ok ? r.data : null });
    }, 250);
    return () => clearTimeout(timer);
  }, [normalized, lookup]);
  if (!normalized) return { normalized, loading: false, match: undefined };
  const fresh = state?.phone === normalized;
  return { normalized, loading: !fresh, match: fresh ? state.match : undefined };
}

/** Radio chips (one row) — used for the guardian relation. */
export function ChipRadios<T extends string>({ name, label, value, options, onChange }: {
  name: string; label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-ink">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              'inline-flex h-10 cursor-pointer items-center rounded-full border px-4 text-sm transition-base has-focus-visible:ring-3 has-focus-visible:ring-focus/30',
              value === o.value ? 'border-accent-strong bg-accent-soft font-semibold text-accent-strong' : 'border-line2 bg-card text-ink hover:border-ink3',
            )}
          >
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="sr-only" />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
