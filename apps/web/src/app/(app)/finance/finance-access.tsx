'use client';

import type { ReactNode } from 'react';
import { usePrefs } from '@/components/providers';
import type { FinanceViewer } from '@/components/finance/types';
import { EmptyState } from '@/components/ui';
import { useSession } from '../app-session';

/** Money screens: the owner, the front desk and the accountant (the API scopes them to their branches). */
export function useCanCollect(): boolean {
  const { roles } = useSession().center;
  return roles.includes('OWNER') || roles.includes('STAFF') || roles.includes('ACCOUNTANT');
}

/** Discounts and voiding any receipt: the owner and the accountant; the desk voids its own, same day (the API decides). */
export function useFinanceViewer(): FinanceViewer {
  const { me, center } = useSession();
  const privileged = center.roles.includes('OWNER') || center.roles.includes('ACCOUNTANT');
  return { userId: me.id, canDiscount: privileged, canVoidAny: privileged };
}

export function FinanceGate({ children }: { children: ReactNode }) {
  const { t } = usePrefs();
  if (useCanCollect()) return <>{children}</>;
  return (
    <div className="surface rounded-2xl p-6">
      <EmptyState kind="error" title={t.states.forbiddenTitle} body={t.states.forbiddenBody} />
    </div>
  );
}
