'use client';

import { isDay } from '@devora/shared';
import { ReceiptsView } from '@/components/finance/receipts-list';
import { useSession } from '../app-session';
import { useCenterClock } from '../attendance/use-center-clock';
import { FinanceGate } from '../finance/finance-access';
import { FINANCE_ROUTES, exportReceipts, fetchReceipts } from '../finance/finance-api';

/** W7 bound to the API. ?from=&to= (center days) open a period. */
export function ReceiptsClient({ from, to }: { from?: string; to?: string }) {
  return <FinanceGate><Receipts from={from && isDay(from) ? from : undefined} to={to && isDay(to) ? to : undefined} /></FinanceGate>;
}

function Receipts({ from, to }: { from?: string; to?: string }) {
  const { center } = useSession();
  const { today } = useCenterClock();
  return (
    <ReceiptsView today={today} timezone={center.timezone} initialQuery={from ? { from, to: to ?? from } : undefined}
      load={fetchReceipts} exportList={exportReceipts} routes={FINANCE_ROUTES} branches={center.branches} />
  );
}
