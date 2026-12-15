import { ERROR_CODES } from '../errors';
import { errorMessages, SUPPORTED_LOCALES } from '.';

describe('error translations', () => {
  it.each(SUPPORTED_LOCALES)('every error code has a non-empty %s translation', (locale) => {
    const missing = ERROR_CODES.filter((code) => !errorMessages[locale][code]?.trim());
    expect(missing).toEqual([]);
  });

  it.each(SUPPORTED_LOCALES)('%s has no translations for unknown codes', (locale) => {
    const extra = Object.keys(errorMessages[locale]).filter((k) => !(ERROR_CODES as readonly string[]).includes(k));
    expect(extra).toEqual([]);
  });

  it('error codes are unique and CONSTANT_CASE', () => {
    expect(new Set(ERROR_CODES).size).toBe(ERROR_CODES.length);
    for (const code of ERROR_CODES) expect(code).toMatch(/^[A-Z][A-Z0-9_]*$/);
  });
});
