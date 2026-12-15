'use client';

import Link from 'next/link';
import { Languages, Moon, Sun } from 'lucide-react';
import { usePrefs } from '../providers';
import { Logo } from '../brand/logo';
import { Button } from '../ui';

/** Top bar for /dev pages: switch language and theme to review all combinations. */
export function DevToolbar() {
  const { t, theme, setTheme, locale, setLocale } = usePrefs();
  return (
    <div className="glass sticky top-0 z-20 border-b border-line">
      <div className="mx-auto flex min-h-16 max-w-content flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 sm:px-6">
        <Logo />
        <nav className="flex gap-1 text-sm" aria-label="dev">
          <Link className="rounded-sm px-3 py-2 text-ink2 hover:bg-card2 hover:text-ink" href="/dev/styleguide">{t.dev.styleguide}</Link>
          <Link className="rounded-sm px-3 py-2 text-ink2 hover:bg-card2 hover:text-ink" href="/dev/screens">{t.dev.screens}</Link>
        </nav>
        <div className="ms-auto flex gap-2">
          <Button size="sm" variant="secondary" iconStart={<Languages className="size-4" />} onClick={() => setLocale(locale === 'ar' ? 'en' : 'ar')}>
            {locale === 'ar' ? 'English' : 'العربية'}
          </Button>
          <Button size="sm" variant="secondary" iconStart={theme === 'light' ? <Moon className="size-4" /> : <Sun className="size-4" />} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
            {theme === 'light' ? t.header.dark : t.header.light}
          </Button>
        </div>
      </div>
    </div>
  );
}
