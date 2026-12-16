'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Building2, ChevronsUpDown } from 'lucide-react';
import type { CenterRole } from '@devora/shared';
import { cn } from '@/lib/cn';
import { Logo } from '../brand/logo';
import { usePrefs } from '../providers';
import { Avatar } from '../ui';
import { NAV_GROUPS } from './nav';
import { useShell } from './shell-context';

export function SidebarNav({ role, compact, onNavigate }: { role: CenterRole; compact?: boolean; onNavigate?: () => void }) {
  const { t } = usePrefs();
  const path = usePathname();
  const { mode } = useShell();
  return (
    <nav aria-label={t.nav.menu} className="flex flex-col gap-6">
      {NAV_GROUPS.map((group) => {
        const items = group.items
          .filter((i) => (mode === 'prototype' ? i.roles.includes(role) : !!i.appHref && (i.appRoles ?? i.roles).includes(role)))
          .map((i) => (mode === 'app' ? { ...i, href: i.appHref! } : i));
        if (!items.length) return null;
        return (
          <div key={group.id}>
            <p className={cn('eyebrow mb-2 px-3', compact && 'sr-only')}>{t.nav[group.id]}</p>
            <ul className="flex flex-col gap-0.5">
              {items.map(({ id, href, icon: Icon }) => {
                const active = path === href;
                return (
                  <li key={id}>
                    <Link
                      href={href}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      title={compact ? t.nav[id] : undefined}
                      className={cn(
                        'relative flex h-10 items-center gap-3 rounded-sm px-3 text-sm font-medium transition-base',
                        compact && 'justify-center px-0',
                        active
                          ? 'bg-line text-ink before:absolute before:inset-y-2 before:start-0 before:w-0.75 before:rounded-full before:bg-accent'
                          : 'text-ink2 hover:bg-line hover:text-ink',
                      )}
                    >
                      <Icon aria-hidden className={cn('size-4.5 shrink-0', active && 'text-accent')} strokeWidth={1.75} />
                      <span className={cn(compact && 'sr-only')}>{t.nav[id]}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

/**
 * Navy sidebar in both themes (Devora: brand surfaces stay navy). Full on ≥1024,
 * icon rail on tablet (768–1023), drawer on mobile.
 */
export function Sidebar({ role, centerName, branchName, user }: { role: CenterRole; centerName: string; branchName: string; user: { name: string; roleLabel: string } }) {
  const { t } = usePrefs();
  return (
    <div data-theme="dark" className="hidden shrink-0 border-e border-line bg-bg2 md:block md:w-19 lg:w-68">
    <aside className="sticky top-0 flex h-dvh flex-col">
      <div className="flex h-18 items-center px-5 max-lg:justify-center max-lg:px-0">
        <Logo className="max-lg:hidden" />
        <Logo compact className="lg:hidden" />
      </div>

      {/* Center / branch switcher (decision #9: the branch line only matters with 2+ branches). */}
      <div className="px-3 max-lg:hidden">
        <button type="button" title={t.nav.switchBranch} className="flex w-full items-center gap-3 rounded-md border border-line bg-card px-3 py-2.5 text-start transition-base hover:border-line2">
          <span aria-hidden className="inline-flex size-8 shrink-0 items-center justify-center rounded-xs bg-accent-soft text-accent"><Building2 className="size-4" /></span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-sm font-medium text-ink">{centerName}</span>
            <span className="block truncate text-xs text-ink2">{branchName}<span className="sr-only"> — {t.nav.switchBranch}</span></span>
          </span>
          <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-ink3" />
        </button>
      </div>

      <div className="mt-6 flex-1 overflow-y-auto px-3 pb-4">
        <div className="hidden lg:block"><SidebarNav role={role} /></div>
        <div className="lg:hidden"><SidebarNav role={role} compact /></div>
      </div>

      <div className="border-t border-line p-3">
        <div className="flex items-center gap-3 rounded-md px-2 py-2 max-lg:justify-center max-lg:px-0">
          <Avatar name={user.name} size="sm" />
          <div className="min-w-0 flex-1 leading-tight max-lg:hidden">
            <p className="truncate text-sm font-medium text-ink">{user.name}</p>
            <p className="truncate text-xs text-ink2">{user.roleLabel}</p>
          </div>
        </div>
      </div>
    </aside>
    </div>
  );
}
