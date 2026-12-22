'use client';

import { useMemo, useState } from 'react';
import { usePrefs } from '@/components/providers';
import { ScreenFrame } from '@/components/dev/screen-frame';
import { ReceiptView } from '@/components/finance/receipt-view';
import { Card, EmptyState, buttonClass } from '@/components/ui';
import { financeStore, roleOfFinance } from '@/mock/finance';
import { MOCK_TIMEZONE } from '@/mock/attendance';
import { devFinanceRoutes } from '../../collect/routes';
import Link from 'next/link';

/** W7 detail — one receipt on the finance mock. ?print=1 opens the print dialog. */
export function ReceiptScreen({ id, as, print }: { id: string; as?: string; print?: boolean }) {
  const { t } = usePrefs();
  const role = roleOfFinance(as);
  const store = useMemo(() => financeStore(role), [role]);
  const routes = devFinanceRoutes(role);
  const [receipt, setReceipt] = useState(() => store.peekReceipt(id));
  return (
    <ScreenFrame mobileTitle={t.nav.receipts}>
      {receipt ? (
        <ReceiptView receipt={receipt} viewer={store.viewer} actions={{ void: (rid, reason) => store.void(rid, reason) }} routes={routes}
          timezone={MOCK_TIMEZONE} today={store.today} autoPrint={print} onChange={setReceipt} />
      ) : (
        <Card padded={false}>
          <EmptyState kind="search" title={t.finance.receiptNotFound} body={t.finance.receiptNotFoundBody}
            action={<Link href={routes.receipts()} className={buttonClass('secondary')}>{t.nav.receipts}</Link>} />
        </Card>
      )}
    </ScreenFrame>
  );
}
