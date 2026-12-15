import { formatMoney, toNumerals, type NumeralSystem } from '@devora/shared';
import type { Locale } from '@/i18n';

/** Western digits by default in Arabic UI (decision #12); per-center setting can switch. */
export function intlLocale(locale: Locale, numerals: NumeralSystem = 'LATIN'): string {
  if (locale === 'en') return 'en-GB';
  return numerals === 'LATIN' ? 'ar-EG-u-nu-latn' : 'ar-EG-u-nu-arab';
}

export const money = (piasters: number, locale: Locale, numerals: NumeralSystem = 'LATIN') =>
  formatMoney(piasters, { locale, numerals });

export const num = (n: number, locale: Locale, numerals: NumeralSystem = 'LATIN') =>
  toNumerals(new Intl.NumberFormat('en-US').format(n), locale === 'ar' ? numerals : 'LATIN');

export function time(minutesFromMidnight: number, locale: Locale, numerals: NumeralSystem = 'LATIN'): string {
  const d = new Date(Date.UTC(2000, 0, 1, Math.floor(minutesFromMidnight / 60), minutesFromMidnight % 60));
  return new Intl.DateTimeFormat(intlLocale(locale, numerals), { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(d);
}

export function date(d: Date, locale: Locale, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }, numerals: NumeralSystem = 'LATIN'): string {
  return new Intl.DateTimeFormat(intlLocale(locale, numerals), { timeZone: 'Africa/Cairo', ...opts }).format(d);
}
