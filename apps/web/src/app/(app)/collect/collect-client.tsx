'use client';

import { useEffect, useState } from 'react';
import { UUID_RE } from '@/server/bff-rules';
import { CollectView } from '@/components/finance/collect-view';
import type { StudentDues } from '@/components/finance/types';
import { FinanceGate, useFinanceViewer } from '../finance/finance-access';
import { FINANCE_ROUTES, fetchDues, financeActions } from '../finance/finance-api';
import { PageSkeleton } from '../groups/groups-access';

/** W6 bound to the API. ?student=<id> opens a student straight away (from the profile or arrears). */
export function CollectClient({ student }: { student?: string }) {
  return <FinanceGate><Collect student={student && UUID_RE.test(student) ? student : undefined} /></FinanceGate>;
}

function Collect({ student }: { student?: string }) {
  const viewer = useFinanceViewer();
  const [initial, setInitial] = useState<StudentDues | null | 'loading'>(student ? 'loading' : null);
  useEffect(() => {
    if (!student) return;
    void fetchDues(student).then((r) => setInitial(r.ok ? r.data : null));
  }, [student]);
  if (initial === 'loading') return <PageSkeleton />;
  return <CollectView initial={initial} actions={financeActions} routes={FINANCE_ROUTES} viewer={viewer} />;
}
