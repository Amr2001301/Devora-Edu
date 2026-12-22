'use client';

import { useCallback, useMemo } from 'react';
import { usePrefs } from '@/components/providers';
import { ScreenFrame } from '@/components/dev/screen-frame';
import { ReceiptsView } from '@/components/finance/receipts-list';
import type { ReceiptList, ReceiptQuery, Result } from '@/components/finance/types';
import { financeStore, roleOfFinance } from '@/mock/finance';
import { MOCK_TIMEZONE } from '@/mock/attendance';
import { devFinanceBranches, devFinanceRoutes } from '../collect/routes';

/** W7 — receipts on the finance mock. ?state=loading|error|empty, ?from=&to=. */
export function ReceiptsScreen({ as, state, from, to }: { as?: string; state?: string; from?: string; to?: string }) {
  const { t } = usePrefs();
  const role = roleOfFinance(as);
  const store = useMemo(() => financeStore(role), [role]);
  const load = useCallback((q: ReceiptQuery): Promise<Result<ReceiptList>> => {
    if (state === 'loading') return new Promise(() => {});
    if (state === 'error') return Promise.resolve({ ok: false, code: 'INTERNAL_ERROR' });
    if (state === 'empty') return store.receipts({ ...q, from: '2026-12-25', to: '2026-12-25' }).then((r) => (r.ok ? { ok: true, data: { ...r.data, from: q.from!, to: q.to! } } : r));
    return store.receipts(q);
  }, [store, state]);
  return (
    <ScreenFrame mobileTitle={t.nav.receipts}>
      <ReceiptsView today={store.today} timezone={MOCK_TIMEZONE} initialQuery={from ? { from, to: to ?? from } : undefined} load={load} exportList={load}
        routes={devFinanceRoutes(role)} branches={devFinanceBranches(role)} />
    </ScreenFrame>
  );
}
