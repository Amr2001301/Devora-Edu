'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { usePrefs } from '@/components/providers';
import { ScreenFrame } from '@/components/dev/screen-frame';
import { CloseReportView } from '@/components/cash/close-report';
import { Card, EmptyState, buttonClass } from '@/components/ui';
import { cashStore } from '@/mock/cash';
import { roleOfFinance } from '@/mock/finance';
import { MOCK_TIMEZONE } from '@/mock/attendance';
import { CENTER } from '@/mock/data';
import { devCashRoutes } from '../../../collect/cash-routes';

/** W9 report — one drawer close on the cash mock. */
export function CloseScreen({ id, as }: { id: string; as?: string }) {
  const { t } = usePrefs();
  const role = roleOfFinance(as);
  const store = useMemo(() => cashStore(role), [role]);
  const routes = devCashRoutes(role);
  const close = store.peekClose(id);
  return (
    <ScreenFrame mobileTitle={t.cash.history}>
      {close ? <CloseReportView close={close} centerName={CENTER.name} routes={routes} timezone={MOCK_TIMEZONE} /> : (
        <Card padded={false}>
          <EmptyState kind="search" title={t.cash.closeNotFound} body={t.cash.closeNotFoundBody}
            action={<Link href={routes.closes} className={buttonClass('secondary')}>{t.cash.history}</Link>} />
        </Card>
      )}
    </ScreenFrame>
  );
}
