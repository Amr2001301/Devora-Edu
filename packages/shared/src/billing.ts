import { addDays } from './attendance';

/**
 * Billing rules shared by the API and the screens (slice 7). All amounts are integer piasters.
 *
 * - MONTHLY: one charge per calendar month (center time) while enrolled; joining mid-month owes the
 *   full month (a discount is a separate, audited step).
 * - PER_SESSION: one charge per held session for every student on its roster (absent included),
 *   except EXCUSED; a guest who attends is charged too.
 * - COURSE: the total split into 1–12 monthly installments from the day of joining.
 */
export const FEE_TYPES = ['MONTHLY', 'PER_SESSION', 'COURSE'] as const;
export type FeeType = (typeof FEE_TYPES)[number];

export const CHARGE_KINDS = ['MONTHLY', 'SESSION', 'INSTALLMENT'] as const;
export type ChargeKind = (typeof CHARGE_KINDS)[number];

/** Recorded by hand in phase 1 (no gateway). Only CASH goes into the cash drawer. */
export const PAYMENT_METHODS = ['CASH', 'WALLET', 'INSTAPAY'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** 1,000,000 EGP: the most a single fee, charge or receipt can be. */
export const MAX_AMOUNT = 100_000_000;
export const MAX_INSTALLMENTS = 12;
/** A guardian gets at most one fee reminder per student in this window. */
export const REMINDER_GAP_HOURS = 20;

/** Splits a course total into installments; the remainder (piasters) goes on the first one. */
export function splitInstallments(total: number, count: number): number[] {
  if (!Number.isSafeInteger(total) || total <= 0) throw new RangeError('total must be a positive integer');
  if (!Number.isInteger(count) || count < 1 || count > MAX_INSTALLMENTS) throw new RangeError('bad installment count');
  const base = Math.floor(total / count);
  return Array.from({ length: count }, (_, i) => (i === 0 ? total - base * (count - 1) : base));
}

/** 'YYYY-MM' of a day. */
export const monthOf = (day: string) => day.slice(0, 7);

/** First day of a month ('YYYY-MM' → 'YYYY-MM-01'). */
export const monthStart = (month: string) => `${month}-01`;

/** The same day n months later, clamped to the month's last day (31 Jan + 1 → 28/29 Feb). */
export function addMonths(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const out = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(d, last)));
  return out.toISOString().slice(0, 10);
}

/** What is still owed on a charge. */
export const remainingOf = (c: { amount: number; discount: number; paid: number }) => c.amount - c.discount - c.paid;

/**
 * Spreads a payment over open charges, oldest due first (the default the collect screen proposes).
 * Charges must come sorted by due date. Never allocates more than a charge's remaining amount.
 */
export function allocateOldestFirst<T extends { id: string; remaining: number }>(charges: T[], amount: number): { chargeId: string; amount: number }[] {
  const lines: { chargeId: string; amount: number }[] = [];
  let left = amount;
  for (const c of charges) {
    if (left <= 0) break;
    if (c.remaining <= 0) continue;
    const take = Math.min(c.remaining, left);
    lines.push({ chargeId: c.id, amount: take });
    left -= take;
  }
  return lines;
}

/** Whole days a due date is late on `today` (0 when not late yet). */
export function daysLate(dueDate: string, today: string): number {
  let n = 0;
  for (let d = dueDate; d < today && n < 3660; d = addDays(d, 1)) n++;
  return n;
}

/** What a center spends money on (slice 7b). Teacher payouts come in slice 8. */
export const EXPENSE_CATEGORIES = ['RENT', 'SALARIES', 'UTILITIES', 'SUPPLIES', 'MAINTENANCE', 'MARKETING', 'OTHER'] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

/** How far back the owner or the accountant may date an expense. */
export const EXPENSE_BACKDATE_DAYS = 92;
