'use client';

import { useEffect, useRef, useState } from 'react';
import { Bell, Languages, LogOut, Menu, Moon, Search, Sun, X } from 'lucide-react';
import type { CenterRole } from '@devora/shared';
import { usePrefs } from '../providers';
import { Avatar, Button, IconButton, Kbd } from '../ui';
import { Logo } from '../brand/logo';
import { CommandPalette } from './command-palette';
import { SidebarNav } from './sidebar';
import { useShell } from './shell-context';

export interface Branch { id: string; name: string }

export function Header({ user, role, branches, title }: { user: { name: string; roleLabel: string }; role: CenterRole; branches: Branch[]; title?: string }) {
  const { t, theme, setTheme, locale, setLocale } = usePrefs();
  const { mode, onSignOut } = useShell();
  const proto = mode === 'prototype';
  const [palette, setPalette] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const drawerRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (proto && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette(true); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [proto]);

  useEffect(() => {
    const el = drawerRef.current;
    if (drawer && el && !el.open) el.showModal();
    if (!drawer && el?.open) el.close();
  }, [drawer]);

  return (
    <header className="glass sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line px-4 sm:px-6 lg:h-18 lg:px-10">
      <IconButton className="md:hidden" label={t.nav.expand} icon={<Menu className="size-5" />} onClick={() => setDrawer(true)} />
      {title && <h1 className="truncate text-lg font-semibold md:hidden">{title}</h1>}

      {/* Decision #9: branch picker only appears when the center has more than one branch. */}
      {proto && branches.length > 1 && (
        <label className="hidden items-center gap-2 text-sm text-ink2 lg:flex">
          <span className="sr-only">{t.header.branch}</span>
          <select className="h-10 rounded-sm border border-line2 bg-card px-3 text-sm text-ink shadow-sm" defaultValue={branches[0]!.id}>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            <option value="all">{t.header.allBranches}</option>
          </select>
        </label>
      )}

      {proto && <button
        type="button"
        onClick={() => setPalette(true)}
        className="ms-auto hidden h-10 w-full max-w-md items-center gap-2.5 rounded-full border border-line bg-card ps-4 pe-2 text-sm text-ink2 shadow-sm transition-base hover:border-line2 sm:flex md:ms-0"
      >
        <Search aria-hidden className="size-4" />
        <span className="flex-1 truncate text-start">{t.header.search}</span>
        <span className="flex items-center gap-1" dir="ltr"><Kbd>Ctrl</Kbd><Kbd>K</Kbd></span>
      </button>}

      <div className="ms-auto flex items-center gap-1">
        {proto && <IconButton className="sm:hidden" label={t.header.searchShort} icon={<Search className="size-5" />} onClick={() => setPalette(true)} />}
        {proto && <IconButton
          label={`${t.header.notifications} — ${t.nav.newNotifications}`}
          icon={<span className="relative"><Bell className="size-5" /><span aria-hidden className="absolute -end-0.5 -top-0.5 size-2 rounded-full bg-danger ring-2 ring-bg" /></span>}
        />}
        <IconButton
          className="max-sm:hidden"
          label={`${t.header.language}: ${locale === 'ar' ? 'English' : 'العربية'}`}
          icon={<Languages className="size-5" />}
          onClick={() => setLocale(locale === 'ar' ? 'en' : 'ar')}
        />
        <IconButton
          className="max-sm:hidden"
          label={`${t.header.theme}: ${theme === 'light' ? t.header.dark : t.header.light}`}
          icon={theme === 'light' ? <Moon className="size-5" /> : <Sun className="size-5" />}
          onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
        />
        {/* On desktop the user card lives in the sidebar. */}
        <span className="ms-1 md:hidden" title={`${user.name} · ${user.roleLabel}`}><Avatar name={user.name} size="sm" /></span>
        {onSignOut && <IconButton label={t.auth.signOut} icon={<LogOut className="flip-rtl size-5" />} onClick={onSignOut} />}
      </div>

      <CommandPalette open={palette} onClose={() => setPalette(false)} />

      <dialog
        ref={drawerRef}
        onClose={() => setDrawer(false)}
        onClick={(e) => e.target === drawerRef.current && setDrawer(false)}
        aria-label={t.nav.menu}
        data-theme="dark"
        className="me-auto ms-0 h-dvh max-h-none w-72 max-w-[85vw] border-e border-line bg-bg2 p-0 text-ink backdrop:bg-overlay open:animate-enter"
      >
        <div className="flex h-16 items-center justify-between px-4">
          <Logo />
          <IconButton label={t.common.close} icon={<X className="size-5" />} onClick={() => setDrawer(false)} />
        </div>
        <div className="px-3"><SidebarNav role={role} onNavigate={() => setDrawer(false)} /></div>
        {/* On phones the language/theme toggles live here to keep the header uncluttered. */}
        <div className="mt-4 flex gap-2 border-t border-line px-4 pt-4 sm:hidden">
          <Button size="sm" variant="secondary" iconStart={<Languages className="size-4" />} onClick={() => setLocale(locale === 'ar' ? 'en' : 'ar')}>
            {locale === 'ar' ? 'English' : 'العربية'}
          </Button>
          <Button size="sm" variant="secondary" iconStart={theme === 'light' ? <Moon className="size-4" /> : <Sun className="size-4" />} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
            {theme === 'light' ? t.header.dark : t.header.light}
          </Button>
        </div>
      </dialog>
    </header>
  );
}
