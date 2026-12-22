'use client';

import { useCallback, useMemo } from 'react';
import { usePrefs } from '@/components/providers';
import { ScreenFrame } from '@/components/dev/screen-frame';
import { OverdueView } from '@/components/finance/overdue-list';
import type { OverdueList, Result } from '@/components/finance/types';
import { financeStore, roleOfFinance } from '@/mock/finance';
import { MOCK_TIMEZONE } from '@/mock/attendance';
import { groupStore } from '@/mock/groups';
import { devFinanceBranches, devFinanceRoutes } from '../collect/routes';

/** W8 — arrears on the finance mock. ?state=loading|error|empty. */
export function OverdueScreen({ as, state }: { as?: string; state?: string }) {
  const { t } = usePrefs();
  const role = roleOfFinance(as);
  const store = useMemo(() => financeStore(role), [role]);
  const branches = devFinanceBranches(role);
  const groups = groupStore().items().filter((g) => g.feeType && branches.some((b) => b.id === g.branchId)).map((g) => ({ id: g.id, name: g.name }));
  const load = useCallback((q: { branchId?: string; groupId?: string }): Promise<Result<OverdueList>> => {
    if (state === 'loading') return new Promise(() => {});
    if (state === 'error') return Promise.resolve({ ok: false, code: 'INTERNAL_ERROR' });
    if (state === 'empty') return Promise.resolve({ ok: true, data: { today: store.today, items: [], totals: { students: 0, amount: 0 } } });
    return store.overdue(q);
  }, [store, state]);
  return (
    <ScreenFrame mobileTitle={t.nav.overdue}>
      <OverdueView load={load} actions={{ remind: (id) => store.remind(id) }} routes={devFinanceRoutes(role)} branches={branches} groups={groups}
        now="2026-12-21T15:40:00.000Z" timezone={MOCK_TIMEZONE} />
    </ScreenFrame>
  );
}
