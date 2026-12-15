export type ThemeName = 'light' | 'dark';
export const THEME_COOKIE = 'devora-theme';
export const LOCALE_COOKIE = 'devora-locale';
export const ONE_YEAR = 60 * 60 * 24 * 365;

export function setCookie(name: string, value: string): void {
  document.cookie = `${name}=${value}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
}
