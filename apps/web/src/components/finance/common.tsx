'use client';

import type { ReactNode } from 'react';
import { ArrowLeftRight, Banknote, CalendarClock, CircleAlert, Clock3, Smartphone } from 'lucide-react';
import { FEE_TYPES, MAX_INSTALLMENTS, daysLate, parseMoney, splitInstallments, type FeeType, type PaymentMethod } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { Input, Pill, Select } from '@/components/ui';
import { cn } from '@/lib/cn';
import type { DueCharge, GroupFee, ReceiptLineView } from './types';

/** "December 2026" for a 'YYYY-MM'. */
export function useMonthLabel() {
  const { date } = usePrefs();
  return (month: string) => date(new Date(`${month}-15T12:00:00.000Z`), { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** A calendar day ('YYYY-MM-DD') shown short: "14 ديسمبر". */
export function useDayShort() {
  const { date } = usePrefs();
  return (day: string, withYear = false) =>
    date(new Date(`${day}T12:00:00.000Z`), { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' });
}

/** What an item is: "شهر ديسمبر 2026" / "حصة 14 ديس" / "قسط 2 من 3". */
export function useChargeLabel() {
  const { t, f, num } = usePrefs();
  const month = useMonthLabel();
  const day = useDayShort();
  return (c: Pick<DueCharge | ReceiptLineView, 'kind' | 'period' | 'sessionDate' | 'installmentNo' | 'installmentOf' | 'dueDate'>) => {
    if (c.kind === 'MONTHLY') return f(t.finance.kindMONTHLY, { month: month(c.period ?? c.dueDate.slice(0, 7)) });
    if (c.kind === 'SESSION') return f(t.finance.kindSESSION, { date: day(c.sessionDate ?? c.dueDate) });
    return f(t.finance.kindINSTALLMENT, { n: num(c.installmentNo ?? 1), of: num(c.installmentOf ?? 1) });
  };
}

const METHOD_ICON: Record<PaymentMethod, ReactNode> = {
  CASH: <Banknote aria-hidden className="size-3.5" />,
  WALLET: <Smartphone aria-hidden className="size-3.5" />,
  INSTAPAY: <ArrowLeftRight aria-hidden className="size-3.5" />,
};
export const methodIcon = (m: PaymentMethod) => METHOD_ICON[m];

export function useMethodLabel() {
  const { t } = usePrefs();
  return (m: PaymentMethod) => t.finance[`method${m}`];
}

/** Payment method: icon + text (never color alone). */
export function MethodPill({ method }: { method: PaymentMethod }) {
  const label = useMethodLabel();
  return <Pill tone={method === 'CASH' ? 'neutral' : 'info'} dot={false} icon={methodIcon(method)}>{label(method)}</Pill>;
}

/** Where an item stands against today: late N days / due today / not due yet. */
export function DueState({ dueDate, today, remaining = 1 }: { dueDate: string; today: string; remaining?: number }) {
  const { t, f, num } = usePrefs();
  const day = useDayShort();
  if (remaining <= 0) return null;
  if (dueDate < today) {
    return <Pill tone="danger" dot={false} icon={<CircleAlert aria-hidden className="size-3.5" />}>{f(t.finance.lateDays, { days: num(daysLate(dueDate, today)) })}</Pill>;
  }
  if (dueDate === today) return <Pill tone="warning" dot={false} icon={<Clock3 aria-hidden className="size-3.5" />}>{t.finance.dueToday}</Pill>;
  return <Pill tone="neutral" dot={false} icon={<CalendarClock aria-hidden className="size-3.5" />}>{f(t.finance.dueOn, { date: day(dueDate) })}</Pill>;
}

/** "350 ج.م / شهر" for a group's price, or "من غير سعر". */
export function useFeeLine() {
  const { t, f, num, money } = usePrefs();
  return (g: GroupFee) => {
    if (!g.feeType) return t.finance.free;
    const unit = g.feeType === 'COURSE' ? f(t.finance.unitCOURSE, { n: num(g.installments) }) : t.finance[`unit${g.feeType}`];
    return f(t.finance.feeLine, { amount: money(g.feeAmount), unit });
  };
}

/** Pounds as typed in an amount field (no currency): 1250.5 → "1250.50". */
export const poundsText = (piasters: number) => (piasters % 100 ? (piasters / 100).toFixed(2) : String(piasters / 100));

export interface FeeDraft { feeType: FeeType | ''; amount: string; installments: string }

export const feeDraftOf = (g?: GroupFee): FeeDraft => ({
  feeType: g?.feeType ?? '',
  amount: g?.feeType ? poundsText(g.feeAmount) : '',
  installments: String(g?.installments ?? 3),
});

/** Draft → API shape, or the error key of the amount field. */
export function feeOf(d: FeeDraft): { ok: true; fee: GroupFee } | { ok: false; error: 'feeRequired' | 'amountInvalid' } {
  if (!d.feeType) return { ok: true, fee: { feeType: null, feeAmount: 0, installments: 1 } };
  if (!d.amount.trim()) return { ok: false, error: 'feeRequired' };
  const amount = parseMoney(d.amount);
  if (amount === null || amount <= 0 || amount > 100_000_000) return { ok: false, error: 'amountInvalid' };
  return { ok: true, fee: { feeType: d.feeType, feeAmount: amount, installments: d.feeType === 'COURSE' ? Number(d.installments) : 1 } };
}

/**
 * The price fields of the group form (W12 step 04): a choice of how students pay, then the amount
 * (and the installments of a course, with the split shown exactly as it will be charged).
 */
export function FeeFields({ value, onChange, error, changed }: { value: FeeDraft; onChange: (d: FeeDraft) => void; error?: string; changed?: boolean }) {
  const { t, f, num, money, locale } = usePrefs();
  const options: { id: FeeType | ''; label: string; sub: string }[] = [
    ...FEE_TYPES.map((k) => ({ id: k, label: t.finance[`fee${k}`], sub: t.finance[`fee${k}Sub`] })),
    { id: '', label: t.finance.feeNone, sub: t.finance.feeNoneSub },
  ];
  const parsed = value.feeType === 'COURSE' ? parseMoney(value.amount) : null;
  const split = parsed && parsed > 0 ? splitInstallments(parsed, Number(value.installments)) : null;
  return (
    <div className="flex flex-col gap-5">
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink">{t.finance.feeTitle}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {options.map((o) => {
            const checked = value.feeType === o.id;
            return (
              <label key={o.id || 'none'}
                className={cn('flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-base focus-within:ring-3 focus-within:ring-focus/30',
                  checked ? 'border-accent bg-accent-soft/40' : 'border-line hover:border-line2')}>
                <input type="radio" name="feeType" value={o.id} checked={checked} className="mt-1 size-4 accent-[var(--accent)]"
                  onChange={() => onChange({ ...value, feeType: o.id })} />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink">{o.label}</span>
                  <span className="mt-0.5 block text-xs text-ink2">{o.sub}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      {value.feeType && (
        <div className="grid gap-5 sm:grid-cols-2">
          <Input label={t.finance[`feeAmount${value.feeType}`]} required inputMode="decimal" ltr value={value.amount} error={error}
            end={<span className="me-3 text-sm text-ink2">{locale === 'ar' ? 'ج.م' : 'EGP'}</span>}
            onChange={(e) => onChange({ ...value, amount: e.target.value })} />
          {value.feeType === 'COURSE' && (
            <Select label={t.finance.installments} value={value.installments}
              options={Array.from({ length: MAX_INSTALLMENTS }, (_, i) => ({ value: String(i + 1), label: num(i + 1) }))}
              onChange={(e) => onChange({ ...value, installments: e.target.value })} />
          )}
        </div>
      )}
      {split && split.length > 1 && (
        <p className="text-sm text-ink2">{f(t.finance.installmentsSplit, { list: split.map((p) => money(p)).join(' + ') })}</p>
      )}
      {changed && <p role="status" className="flex items-start gap-2 text-sm text-warning"><CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />{t.finance.feeChangeNote}</p>}
    </div>
  );
}
