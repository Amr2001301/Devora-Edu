import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { colors } from '@devora/ui-tokens';
import { AppProviders } from '@/components/providers';
import { DEFAULT_LOCALE, dirOf, type Locale } from '@/i18n';
import { LOCALE_COOKIE, THEME_COOKIE, type ThemeName } from '@/lib/preferences';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Devora Edu', template: '%s · Devora Edu' },
  description: 'إدارة السناتر التعليمية والمدرسين — Devora Edu',
  icons: { icon: '/brand/icon-64.png', apple: '/brand/apple-icon.png' },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: colors.light.bg },
    { media: '(prefers-color-scheme: dark)', color: colors.dark.bg },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  const locale: Locale = jar.get(LOCALE_COOKIE)?.value === 'en' ? 'en' : DEFAULT_LOCALE;
  // Light is the default (decision #3); dark only by explicit choice.
  const theme: ThemeName = jar.get(THEME_COOKIE)?.value === 'dark' ? 'dark' : 'light';
  return (
    <html lang={locale} dir={dirOf(locale)} data-theme={theme} suppressHydrationWarning>
      <body>
        <AppProviders locale={locale} theme={theme}>
          {children}
        </AppProviders>
      </body>
    </html>
  );
}
