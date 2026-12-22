'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePrefs } from '@/components/providers';
import { ReceiptView } from '@/components/finance/receipt-view';
import type { ReceiptDetail } from '@/components/finance/types';
import { Card, EmptyState, buttonClass } from '@/components/ui';
import { UUID_RE } from '@/server/bff-rules';
import { useSession } from '../../app-session';
import { useCenterClock } from '../../attendance/use-center-clock';
import { FinanceGate, useFinanceViewer } from '../../finance/finance-access';
import { FINANCE_ROUTES, fetchReceipt, receiptActions } from '../../finance/finance-api';
import { LoadError, PageSkeleton } from '../../groups/groups-access';

/** W7 detail bound to the API: print (?print=1 opens the dialog) and void. */
export function ReceiptClient({ id, print }: { id: string; print: boolean }) {
  return <FinanceGate><Receipt id={id} print={print} /></FinanceGate>;
}

function Receipt({ id, print }: { id: string; print: boolean }) {
  const { t } = usePrefs();
  const { center } = useSession();
  const { today } = useCenterClock();
  const viewer = useFinanceViewer();
  const [state, setState] = useState<ReceiptDetail | 'loading' | 'error' | 'notfound'>('loading');
  const load = useCallback(async () => {
    if (!UUID_RE.test(id)) return setState('notfound');
    setState('loading');
    const r = await fetchReceipt(id);
    setState(r.ok ? r.data : r.code === 'NOT_FOUND' ? 'notfound' : 'error');
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  if (state === 'loading') return <PageSkeleton />;
  if (state === 'error') return <LoadError onRetry={() => void load()} />;
  if (state === 'notfound') {
    return (
      <Card padded={false}>
        <EmptyState kind="search" title={t.finance.receiptNotFound} body={t.finance.receiptNotFoundBody}
          action={<Link href={FINANCE_ROUTES.receipts()} className={buttonClass('secondary')}>{t.nav.receipts}</Link>} />
      </Card>
    );
  }
  return (
    <ReceiptView receipt={state} viewer={viewer} actions={receiptActions} routes={FINANCE_ROUTES} timezone={center.timezone} today={today}
      autoPrint={print} onChange={setState} />
  );
}
