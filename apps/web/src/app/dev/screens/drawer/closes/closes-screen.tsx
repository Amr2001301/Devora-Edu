'use client';

import { useCallback, useMemo } from 'react';
import { usePrefs } from '@/components/providers';
import { ScreenFrame } from '@/components/dev/screen-frame';
import { ClosesView } from '@/components/cash/closes-list';
import type { ClosesList, ClosesQuery, Result } from '@/components/cash/types';
import { cashStore } from '@/mock/cash';
import { roleOfFinance } from '@/mock/finance';
import { MOCK_TIMEZONE } from '@/mock/attendance';
import { devCashRoutes } from '../../collect/cash-routes';

/** W9 history — drawer closes on the cash mock. */
export function ClosesScreen({ as, state }: { as?: string; state?: string }) {
  const { t } = usePrefs();
  const role = roleOfFinance(as);
  const store = useMemo(() => cashStore(role), [role]);
  const load = useCallback((q: ClosesQuery): Promise<Result<ClosesList>> => {
    if (state === 'loading') return new Promise(() => {});
    if (state === 'error') return Promise.resolve({ ok: false, code: 'INTERNAL_ERROR' });
    if (state === 'empty') return store.closes({ ...q, from: '2026-11-01', to: '2026-11-30' }).then((r) => (r.ok ? { ok: true, data: { ...r.data, from: q.from!, to: q.to! } } : r));
    return store.closes(q);
  }, [store, state]);
  return (
    <ScreenFrame mobileTitle={t.cash.history}>
      <ClosesView today={store.today} timezone={MOCK_TIMEZONE} load={load} routes={devCashRoutes(role)} branches={store.branches} />
    </ScreenFrame>
  );
}
