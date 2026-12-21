'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import type { CenterRole } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { AppShell } from '@/components/shell/app-shell';
import { ShellContext } from '@/components/shell/shell-context';
import { EmptyState, Spinner, Button } from '@/components/ui';
import { api, isSessionError, signOut } from '@/lib/api-client';

interface Me {
  id: string; name: string; mustChangePassword: boolean; twoFactorRequired: boolean; twoFactorEnabled: boolean;
  centers: { id: string; name: string; roles: CenterRole[] }[];
}
export interface CurrentCenter {
  id: string; name: string; timezone: string; defaultLocale: 'ar' | 'en'; numeralSystem: 'LATIN' | 'ARABIC_INDIC'; plan: string; absenceNoticeDelayMin: number;
  roles: CenterRole[]; branches: { id: string; name: string }[]; multiBranch: boolean;
}
interface Session { me: Me; center: CurrentCenter; reload: () => Promise<void> }

const SessionContext = createContext<Session | null>(null);
export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error('useSession must be used inside <AppSession>');
  return s;
}

const ROLE_ORDER: CenterRole[] = ['OWNER', 'ACCOUNTANT', 'STAFF', 'TEACHER', 'STUDENT', 'PARENT'];

/** Loads the signed-in user and current center, enforces the first-login steps, and renders the real shell. */
export function AppSession({ children }: { children: ReactNode }) {
  const { t } = usePrefs();
  const path = usePathname();
  const [state, setState] = useState<{ kind: 'loading' } | { kind: 'error' } | { kind: 'noCenter' } | { kind: 'ready'; me: Me; center: CurrentCenter }>({ kind: 'loading' });

  const load = useCallback(async () => {
    const me = await api<Me>('auth/me');
    if (isSessionError(me)) return signOut(path, me);
    if (!me.ok) return setState({ kind: 'error' });
    if (me.data.mustChangePassword || (me.data.twoFactorRequired && !me.data.twoFactorEnabled)) {
      return window.location.assign(`/login?next=${encodeURIComponent(path)}`);
    }
    const center = await api<CurrentCenter>('center');
    if (isSessionError(center)) return signOut(path, center);
    if (!center.ok) return setState(center.code === 'CENTER_REQUIRED' || center.code === 'CENTER_ACCESS_DENIED' ? { kind: 'noCenter' } : { kind: 'error' });
    setState({ kind: 'ready', me: me.data, center: center.data });
  }, [path]);

  useEffect(() => { void load(); }, [load]);

  const shell = { mode: 'app' as const, onSignOut: () => void signOut() };
  if (state.kind === 'loading') {
    return <div className="flex min-h-dvh items-center justify-center" role="status" aria-label={t.common.loading}><Spinner /></div>;
  }
  if (state.kind !== 'ready') {
    return (
      <div className="page-wash flex min-h-dvh items-center justify-center p-6">
        <div className="surface w-full max-w-md rounded-3xl p-8">
          <EmptyState
            kind="error"
            title={state.kind === 'noCenter' ? t.states.forbiddenTitle : t.states.errorTitle}
            body={state.kind === 'noCenter' ? t.states.forbiddenBody : t.states.errorBody}
            action={<div className="flex gap-2"><Button onClick={() => void load()}>{t.common.retry}</Button><Button variant="ghost" onClick={shell.onSignOut}>{t.auth.signOut}</Button></div>}
          />
        </div>
      </div>
    );
  }
  const { me, center } = state;
  const role = ROLE_ORDER.find((r) => center.roles.includes(r)) ?? 'STAFF';
  return (
    <SessionContext.Provider value={{ me, center, reload: load }}>
      <ShellContext.Provider value={shell}>
        <AppShell role={role} user={{ name: me.name, roleLabel: t.roles[role] }} centerName={center.name} branches={center.branches}>
          {children}
        </AppShell>
      </ShellContext.Provider>
    </SessionContext.Provider>
  );
}
