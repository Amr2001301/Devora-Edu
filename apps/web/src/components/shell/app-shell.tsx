'use client';

import type { ReactNode } from 'react';
import type { CenterRole } from '@devora/shared';
import { Sidebar } from './sidebar';
import { Header, type Branch } from './header';

/** Admin layout: fixed sidebar + glass header + content (max 1440, 12-col friendly). */
export function AppShell({
  children, role = 'STAFF', user, centerName, branches, mobileTitle,
}: { children: ReactNode; role?: CenterRole; user: { name: string; roleLabel: string }; centerName: string; branches: Branch[]; mobileTitle?: string }) {
  return (
    <div className="flex min-h-dvh bg-bg">
      <Sidebar role={role} centerName={centerName} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header user={user} role={role} branches={branches} title={mobileTitle} />
        <main id="main" className="mx-auto w-full max-w-content flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}

/** Page header for the List/Detail/Form templates: one title, one main action. */
export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold text-ink max-md:hidden">{title}</h1>
        {description && <p className="mt-1 text-sm text-ink2">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
