'use client';

import { useMemo } from 'react';
import { usePrefs } from '@/components/providers';
import { ScreenFrame } from '@/components/dev/screen-frame';
import { DrawerView } from '@/components/cash/drawer-view';
import type { DrawerActions, OpenDrawer } from '@/components/cash/types';
import { cashStore } from '@/mock/cash';
import { roleOfFinance } from '@/mock/finance';
import { MOCK_TIMEZONE } from '@/mock/attendance';
import { devCashRoutes } from '../collect/cash-routes';

/** W9 — the branch drawer on the cash mock. ?state=empty: nothing since the last close; ?state=stale: someone else closed first. */
export function DrawerScreen({ as, state, branch }: { as?: string; state?: string; branch?: string }) {
  const { t } = usePrefs();
  const role = roleOfFinance(as);
  const store = useMemo(() => cashStore(role), [role]);
  const branchId = store.branches.find((b) => b.id === branch)?.id ?? store.branches[0]!.id;
  const emptied = (d: OpenDrawer): OpenDrawer => ({ ...d, cashIn: 0, cashOut: 0, reversals: 0, digitalIn: 0, expected: d.opening, receipts: [], expenses: [], reversalItems: [] });
  const actions = useMemo<DrawerActions>(() => {
    let staleOnce = state === 'stale';
    return {
      load: (id) => (state === 'loading' ? new Promise(() => {}) : state === 'error' ? Promise.resolve({ ok: false, code: 'INTERNAL_ERROR' })
        : store.drawer(id).then((r) => (r.ok && state === 'empty' ? { ok: true, data: emptied(r.data) } : r))),
      close: (d) => {
        if (staleOnce) { staleOnce = false; return Promise.resolve({ ok: false, code: 'DRAWER_CHANGED', details: { expected: d.expected } }); }
        return store.close(d);
      },
      addExpense: (d) => store.addExpense(d),
      voidExpense: (id, reason) => store.voidExpense(id, reason),
    };
  }, [store, state]);
  const first = state === 'loading' || state === 'error' ? null : store.peekDrawer(branchId);
  return (
    <ScreenFrame mobileTitle={t.cash.drawerTitle}>
      <DrawerView initial={first && state === 'empty' ? emptied(first) : first} branchId={branchId} branches={store.branches} viewer={store.viewer}
        actions={actions} routes={devCashRoutes(role)} today={store.today} timezone={MOCK_TIMEZONE} />
    </ScreenFrame>
  );
}
