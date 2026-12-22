'use client';

import { useState } from 'react';
import { OverdueView } from '@/components/finance/overdue-list';
import { useSession } from '../app-session';
import { FinanceGate } from '../finance/finance-access';
import { FINANCE_ROUTES, fetchOverdue, overdueActions } from '../finance/finance-api';

/** W8 bound to the API. The group filter lists the groups that have arrears. */
export function OverdueClient() {
  return <FinanceGate><Overdue /></FinanceGate>;
}

function Overdue() {
  const { center } = useSession();
  const [now] = useState(() => new Date().toISOString());
  return <OverdueView load={fetchOverdue} actions={overdueActions} routes={FINANCE_ROUTES} branches={center.branches} now={now} timezone={center.timezone} />;
}
