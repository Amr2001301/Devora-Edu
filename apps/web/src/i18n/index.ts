import { ar, type Messages } from './ar';
import { en } from './en';

export type Locale = 'ar' | 'en';
export const LOCALES: Locale[] = ['ar', 'en'];
export const DEFAULT_LOCALE: Locale = 'ar';
export const dictionaries: Record<Locale, Messages> = { ar, en };
export const dirOf = (locale: Locale) => (locale === 'ar' ? 'rtl' : 'ltr');
export type { Messages };

/** `format('{count} طالب', { count: 3 })` */
export function format(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}
