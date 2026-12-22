'use client';

import { useMemo } from 'react';
import { usePrefs } from '@/components/providers';
import { ScreenFrame } from '@/components/dev/screen-frame';
import { CollectView } from '@/components/finance/collect-view';
import type { FinanceActions } from '@/components/finance/types';
import { financeStore, roleOfFinance } from '@/mock/finance';
import { studentStore } from '@/mock/students';
import { devFinanceRoutes } from './routes';

/** W6 — the collect wireframe on the finance mock. ?student= opens a student; ?state=empty opens one who owes nothing. */
export function CollectScreen({ student, as, state }: { student?: string; as?: string; state?: string }) {
  const { t } = usePrefs();
  const role = roleOfFinance(as);
  const store = useMemo(() => financeStore(role), [role]);
  const actions = useMemo<FinanceActions>(() => ({
    search: (q) => store.search(q), dues: (id) => store.dues(id), collect: (d) => store.collect(d), discount: (id, d, r) => store.discount(id, d, r),
  }), [store]);
  const id = state === 'empty'
    ? studentStore().all().find((s) => s.active && store.peekDues(s.id)?.charges.length === 0)?.id
    : student;
  return (
    <ScreenFrame mobileTitle={t.finance.collectTitle}>
      <CollectView initial={id ? store.peekDues(id) : null} actions={actions} routes={devFinanceRoutes(role)} viewer={store.viewer} />
    </ScreenFrame>
  );
}
