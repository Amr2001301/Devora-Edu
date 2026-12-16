'use client';

import { useCallback, useEffect, useState } from 'react';
import { translateError } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { AuthLayout, ChangePasswordStep, OtpStep, PasswordStep, TwoFactorSetupStep } from '@/components/auth/auth-steps';
import { Spinner } from '@/components/ui';
import { api, bff, signOut, type ApiResult } from '@/lib/api-client';

export interface Me {
  id: string;
  name: string;
  mustChangePassword: boolean;
  twoFactorRequired: boolean;
  twoFactorEnabled: boolean;
  centers: { id: string; name: string; roles: string[] }[];
}

type Step =
  | { kind: 'checking' }
  | { kind: 'password' }
  | { kind: 'otp' }
  | { kind: 'change'; total: number }
  | { kind: 'setup'; secret: string; otpauthUrl: string; total: number };

/** W16 (real): sign in → 2FA code, or first-time: change password → turn on 2FA → app. */
export function LoginFlow({ next, replaced }: { next: string; replaced?: boolean }) {
  const { t, f, locale } = usePrefs();
  const [step, setStep] = useState<Step>({ kind: 'checking' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fail = (r: ApiResult<unknown>) => { if (!r.ok) setError(translateError(r.code, locale)); };

  /** Where a signed-in user must go next, based on what the API says is still missing. */
  const route = useCallback(async (me: Me | null) => {
    setError(null);
    if (!me) return setStep({ kind: 'password' });
    const needs2fa = me.twoFactorRequired && !me.twoFactorEnabled;
    const total = (me.mustChangePassword ? 1 : 0) + (needs2fa ? 1 : 0);
    if (me.mustChangePassword) return setStep({ kind: 'change', total });
    if (needs2fa) {
      const s = await api<{ secret: string; otpauthUrl: string }>('auth/2fa/setup', 'POST');
      if (!s.ok) { fail(s); return setStep({ kind: 'password' }); }
      return setStep({ kind: 'setup', ...s.data, total });
    }
    window.location.assign(next);
  }, [next]);

  const refreshMe = useCallback(async () => {
    const me = await api<Me>('auth/me');
    await route(me.ok ? me.data : null);
  }, [route]);

  useEffect(() => { void refreshMe(); }, [refreshMe]);

  async function run<T>(p: Promise<ApiResult<T>>, then: (data: T) => Promise<void> | void) {
    setBusy(true);
    setError(null);
    const r = await p;
    setBusy(false);
    if (r.ok) await then(r.data); else fail(r);
  }

  const stepLabel = (n: number, total: number) => (total > 1 ? f(t.auth.stepOf, { n, total }) : undefined);
  const leave = () => void signOut();

  return (
    <AuthLayout>
      {step.kind === 'checking' && <div className="flex justify-center py-16" role="status" aria-label={t.common.loading}><Spinner /></div>}
      {step.kind === 'password' && (
        <PasswordStep
          loading={busy}
          error={error}
          notice={replaced ? translateError('SESSION_REPLACED', locale) : null}
          onSubmit={(identifier, password) =>
            run(bff<{ status: string; me?: Me }>('auth/login', { identifier, password }), (d) =>
              d.status === 'TWO_FACTOR_REQUIRED' ? setStep({ kind: 'otp' }) : route(d.me ?? null))}
        />
      )}
      {step.kind === 'otp' && (
        <OtpStep
          loading={busy}
          error={error}
          onBack={() => { setError(null); setStep({ kind: 'password' }); }}
          onSubmit={(code) => run(bff<{ me?: Me }>('auth/2fa', { code }), (d) => route(d.me ?? null))}
        />
      )}
      {step.kind === 'change' && (
        <ChangePasswordStep
          loading={busy}
          error={error}
          step={stepLabel(1, step.total)}
          onSignOut={leave}
          onSubmit={(currentPassword, newPassword) => run(api('auth/change-password', 'POST', { currentPassword, newPassword }), refreshMe)}
        />
      )}
      {step.kind === 'setup' && (
        <TwoFactorSetupStep
          loading={busy}
          error={error}
          secret={step.secret}
          otpauthUrl={step.otpauthUrl}
          step={stepLabel(step.total, step.total)}
          onSignOut={leave}
          onSubmit={(code) => run(api('auth/2fa/enable', 'POST', { code }), refreshMe)}
        />
      )}
    </AuthLayout>
  );
}
