'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { CenterRole } from '@devora/shared';
import { cn } from '@/lib/cn';
import { Logo } from '../brand/logo';
import { usePrefs } from '../providers';
import { NAV } from './nav';

export function SidebarNav({ role, compact, onNavigate }: { role: CenterRole; compact?: boolean; onNavigate?: () => void }) {
  const { t } = usePrefs();
  const path = usePathname();
  return (
    <nav aria-label={t.nav.menu} className="flex flex-col gap-1">
      {NAV.filter((i) => i.roles.includes(role)).map(({ id, href, icon: Icon }) => {
        const active = path === href;
        return (
          <Link
            key={id}
            href={href}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            title={compact ? t.nav[id] : undefined}
            className={cn(
              'group flex h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition-base',
              compact && 'justify-center px-0',
              active ? 'bg-accent-soft text-accent-strong' : 'text-ink2 hover:bg-card2 hover:text-ink',
            )}
          >
            <Icon aria-hidden className="size-4.5 shrink-0" strokeWidth={1.75} />
            <span className={cn(compact && 'sr-only')}>{t.nav[id]}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** Fixed sidebar: full on ≥1024, icon rail on tablet (768–1023), hidden on mobile (drawer from the header). */
export function Sidebar({ role, centerName }: { role: CenterRole; centerName: string }) {
  return (
    <aside className="sticky top-0 hidden h-dvh shrink-0 flex-col border-e border-line bg-bg2 md:flex md:w-19 lg:w-64">
      <div className="flex h-16 items-center px-5 max-lg:justify-center max-lg:px-0">
        <Logo className="max-lg:hidden" />
        <Logo compact className="lg:hidden" />
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-3">
        <div className="hidden lg:block"><SidebarNav role={role} /></div>
        <div className="lg:hidden"><SidebarNav role={role} compact /></div>
      </div>
      <div className="border-t border-line p-4 text-xs text-ink2 max-lg:hidden">
        <p className="truncate font-medium text-ink">{centerName}</p>
        <p className="mt-0.5">Devora Edu · v0.1</p>
      </div>
    </aside>
  );
}
