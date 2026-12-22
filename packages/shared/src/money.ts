/**
 * Money is always stored and computed as integer piasters (1 EGP = 100 piasters).
 * Formatting is presentation-only.
 */
export type Piasters = number;

export function assertPiasters(value: number): asserts value is Piasters {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`Money must be an integer number of piasters, got ${value}`);
  }
}

export type NumeralSystem = 'LATIN' | 'ARABIC_INDIC';

const ARABIC_INDIC = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function toNumerals(text: string, system: NumeralSystem): string {
  return system === 'ARABIC_INDIC' ? text.replace(/[0-9]/g, (d) => ARABIC_INDIC[Number(d)]!) : text;
}

/** Formats piasters as e.g. `1,250 ج.م` / `1,250.50 EGP`. Western digits by default (decision #12). */
export function formatMoney(
  amount: Piasters,
  opts: { locale?: 'ar' | 'en'; numerals?: NumeralSystem } = {},
): string {
  assertPiasters(amount);
  const { locale = 'ar', numerals = 'LATIN' } = opts;
  const negative = amount < 0;
  const abs = Math.abs(amount);
  const pounds = Math.floor(abs / 100);
  const piasters = abs % 100;
  const whole = pounds.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const num = piasters ? `${whole}.${piasters.toString().padStart(2, '0')}` : whole;
  const body = locale === 'ar' ? `${num} ج.م` : `${num} EGP`;
  return toNumerals(negative ? `-${body}` : body, numerals);
}

/**
 * Reads what a person typed as pounds ("1,250", "1250.5", "١٢٥٠") into piasters.
 * null for anything that is not a non-negative amount with at most two decimals.
 */
export function parseMoney(text: string): Piasters | null {
  const s = text.trim().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[٫]/g, '.').replace(/[,،\s]/g, '');
  const m = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
}
