'use client';

import type { ReactNode } from 'react';
import { AppShell } from '../shell/app-shell';
import { usePrefs } from '../providers';
import { CENTER, CURRENT_USER } from '@/mock/data';
import { MockBanner } from './mock-banner';

/** Admin wireframe frame: real shell + mock user/center. */
export function ScreenFrame({ children, mobileTitle }: { children: ReactNode; mobileTitle?: string }) {
  const { locale } = usePrefs();
  return (
    <>
      <MockBanner />
      <AppShell user={{ name: CURRENT_USER.name, roleLabel: CURRENT_USER.role[locale] }} centerName={CENTER.name} branches={CENTER.branches} role="OWNER" mobileTitle={mobileTitle}>
        {children}
      </AppShell>
    </>
  );
}

/** Wireframe state switcher via ?state= (normal | loading | empty | error) for review screenshots. */
export type ViewState = 'normal' | 'loading' | 'empty' | 'error';
export function parseState(v: string | string[] | undefined): ViewState {
  return v === 'loading' || v === 'empty' || v === 'error' ? v : 'normal';
}
