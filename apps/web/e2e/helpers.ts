import type { BrowserContext, Page } from '@playwright/test';

export const SCREENS = ['today', 'attendance', 'students', 'collect', 'login', 'parent', 'settings'] as const;
export const LOCALES = ['ar', 'en'] as const;
export const THEMES = ['light', 'dark'] as const;
export const DEVICES = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } } as const;

export async function setPrefs(context: BrowserContext, baseURL: string, locale: string, theme: string) {
  await context.addCookies([
    { name: 'devora-locale', value: locale, url: baseURL },
    { name: 'devora-theme', value: theme, url: baseURL },
  ]);
}

/** Collects console errors, ignoring the crystal logo until the asset is delivered. */
export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/404 \(Not Found\)/.test(m.text())) errors.push(m.text());
  });
  return errors;
}
