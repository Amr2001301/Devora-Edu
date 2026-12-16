'use client';

import type { ReactNode } from 'react';
import { usePrefs } from '@/components/providers';
import type { StudentBranch } from '@/components/students/types';
import { EmptyState } from '@/components/ui';
import { useSession } from '../app-session';

/** Students are the front desk's and the owner's for now (the API answers 403 to other roles). */
export function StudentsGate({ children }: { children: ReactNode }) {
  const { t } = usePrefs();
  const { center } = useSession();
  if (center.roles.includes('OWNER') || center.roles.includes('STAFF')) return <>{children}</>;
  return (
    <div className="surface rounded-2xl p-6">
      <EmptyState kind="error" title={t.states.forbiddenTitle} body={t.states.forbiddenBody} />
    </div>
  );
}

/** Branches the member may use: the API already returns only active ones in their scope. */
export function useStudentBranches(): StudentBranch[] {
  return useSession().center.branches.map((b) => ({ id: b.id, name: b.name, active: true }));
}
