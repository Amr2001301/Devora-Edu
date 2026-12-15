import type { ErrorCode } from '../errors';
import { errorsAr } from './errors.ar';
import { errorsEn } from './errors.en';

export const SUPPORTED_LOCALES = ['ar', 'en'] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'ar';

export const errorMessages: Record<Locale, Record<ErrorCode, string>> = { ar: errorsAr, en: errorsEn };

export function translateError(code: ErrorCode, locale: Locale = DEFAULT_LOCALE): string {
  return errorMessages[locale][code] ?? errorMessages.en[code] ?? code;
}

export { errorsAr, errorsEn };
