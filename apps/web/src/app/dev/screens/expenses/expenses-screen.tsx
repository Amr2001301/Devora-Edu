'use client';

import { useCallback, useMemo } from 'react';
import { usePrefs } from '@/components/providers';
import { ScreenFrame } from '@/components/dev/screen-frame';
import { ExpensesView } from '@/components/cash/expenses-list';
import type { ExpenseActions, ExpensesList, ExpensesQuery, Result } from '@/components/cash/types';
import { cashStore } from '@/mock/cash';
import { roleOfFinance } from '@/mock/finance';
import { MOCK_TIMEZONE } from '@/mock/attendance';

/** Expenses on the cash mock. */
export function ExpensesScreen({ as, state }: { as?: string; state?: string }) {
  const { t } = usePrefs();
  const role = roleOfFinance(as);
  const store = useMemo(() => cashStore(role), [role]);
  const load = useCallback((q: ExpensesQuery): Promise<Result<ExpensesList>> => {
    if (state === 'loading') return new Promise(() => {});
    if (state === 'error') return Promise.resolve({ ok: false, code: 'INTERNAL_ERROR' });
    if (state === 'empty') return store.expenses({ ...q, from: '2026-11-01', to: '2026-11-30' }).then((r) => (r.ok ? { ok: true, data: { ...r.data, from: q.from!, to: q.to! } } : r));
    return store.expenses(q);
  }, [store, state]);
  const actions = useMemo<ExpenseActions>(() => ({ add: (d) => store.addExpense(d), void: (id, reason) => store.voidExpense(id, reason) }), [store]);
  return (
    <ScreenFrame mobileTitle={t.cash.expensesTitle}>
      <ExpensesView today={store.today} timezone={MOCK_TIMEZONE} viewer={store.viewer} load={load} actions={actions} branches={store.branches} />
    </ScreenFrame>
  );
}
