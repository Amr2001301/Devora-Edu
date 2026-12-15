'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import type { NumeralSystem } from '@devora/shared';
import { dictionaries, dirOf, format, type Locale, type Messages } from '@/i18n';
import { LOCALE_COOKIE, THEME_COOKIE, setCookie, type ThemeName } from '@/lib/preferences';
import * as fmt from '@/lib/format';
import { ToastProvider } from './ui/toast';

interface Prefs {
  locale: Locale;
  dir: 'rtl' | 'ltr';
  t: Messages;
  f: typeof format;
  theme: ThemeName;
  numerals: NumeralSystem;
  setTheme: (t: ThemeName) => void;
  setLocale: (l: Locale) => void;
  money: (piasters: number) => string;
  num: (n: number) => string;
  time: (minutes: number) => string;
  date: (d: Date, opts?: Intl.DateTimeFormatOptions) => string;
}

const PrefsContext = createContext<Prefs | null>(null);

export function AppProviders({ locale, theme: initialTheme, children }: { locale: Locale; theme: ThemeName; children: ReactNode }) {
  const router = useRouter();
  const [theme, setThemeState] = useState<ThemeName>(initialTheme);
  const numerals: NumeralSystem = 'LATIN'; // decision #12; becomes a center setting later

  const setTheme = useCallback((next: ThemeName) => {
    setThemeState(next);
    document.documentElement.dataset.theme = next;
    setCookie(THEME_COOKIE, next);
  }, []);

  const setLocale = useCallback(
    (next: Locale) => {
      setCookie(LOCALE_COOKIE, next);
      document.documentElement.lang = next;
      document.documentElement.dir = dirOf(next);
      router.refresh();
    },
    [router],
  );

  const value = useMemo<Prefs>(
    () => ({
      locale,
      dir: dirOf(locale),
      t: dictionaries[locale],
      f: format,
      theme,
      numerals,
      setTheme,
      setLocale,
      money: (p) => fmt.money(p, locale, numerals),
      num: (n) => fmt.num(n, locale, numerals),
      time: (m) => fmt.time(m, locale, numerals),
      date: (d, o) => fmt.date(d, locale, o, numerals),
    }),
    [locale, theme, setTheme, setLocale],
  );

  return (
    <PrefsContext.Provider value={value}>
      <ToastProvider>{children}</ToastProvider>
    </PrefsContext.Provider>
  );
}

export function usePrefs(): Prefs {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error('usePrefs must be used inside <AppProviders>');
  return ctx;
}
