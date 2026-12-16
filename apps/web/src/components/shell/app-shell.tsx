'use client';

import type { ReactNode } from 'react';
import type { CenterRole } from '@devora/shared';
import { Sidebar } from './sidebar';
import { Header, type Branch } from './header';
import { Breadcrumbs, type Crumb } from '../ui/page-kit';

/** Admin layout: fixed sidebar + glass header + content (max 1440, 12-col friendly). */
export function AppShell({
  children, role = 'STAFF', user, centerName, branches, mobileTitle,
}: { children: ReactNode; role?: CenterRole; user: { name: string; roleLabel: string }; centerName: string; branches: Branch[]; mobileTitle?: string }) {
  return (
    <div className="flex min-h-dvh bg-bg">
      <Sidebar role={role} centerName={centerName} branchName={branches[0]?.name ?? ''} user={user} />
      <div className="page-wash flex min-w-0 flex-1 flex-col">
        <Header user={user} role={role} branches={branches} title={mobileTitle} />
        <main id="main" className="mx-auto w-full max-w-content flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">{children}</main>
      </div>
    </div>
  );
}

/** Page header for the List/Detail/Form templates: one title, one main action. */
export function PageHeader({ title, eyebrow, crumbs, description, actions }: {
  title: string; eyebrow?: ReactNode; description?: ReactNode; actions?: ReactNode;
  /** Where this page sits (replaces back arrows): e.g. Students › New student. */
  crumbs?: Crumb[];
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {crumbs ? <Breadcrumbs items={crumbs} className="mb-3" /> : eyebrow && <p className="eyebrow mb-2 max-md:hidden">{eyebrow}</p>}
        <h1 className="display text-2xl font-semibold text-ink max-md:hidden lg:text-3xl">{title}</h1>
        {description && <p className="mt-2 text-sm text-ink2 md:text-md">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
