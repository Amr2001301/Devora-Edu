'use client';

import { useRef, useState } from 'react';
import { CircleAlert, Eye, EyeOff, KeyRound, Languages, LockKeyhole, Moon, ShieldCheck, Sun, UsersRound } from 'lucide-react';
import { usePrefs } from '@/components/providers';
import { MockBanner } from '@/components/dev/mock-banner';
import { Logo, LogoMark } from '@/components/brand/logo';
import { Button, IconButton, Input } from '@/components/ui';
import { translateError } from '@devora/shared';

/** W16 — sign in, then TOTP for owners. Errors come from API codes translated on the client. */
export function LoginScreen({ state }: { state?: string }) {
  const { t, locale, setLocale, theme, setTheme } = usePrefs();
  const [step, setStep] = useState<'password' | 'otp'>('password');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const error = state === 'error' ? translateError('INVALID_CREDENTIALS', locale) : null;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setTimeout(() => { setLoading(false); setStep('otp'); }, 600);
  }

  function setDigit(i: number, v: string) {
    const digits = v.replace(/\D/g, '');
    if (digits.length > 1) {
      // Paste of the whole code.
      const next = digits.slice(0, 6).split('');
      setOtp([...next, ...Array(6 - next.length).fill('')]);
      boxes.current[Math.min(5, next.length)]?.focus();
      return;
    }
    setOtp((o) => o.map((d, j) => (j === i ? digits : d)));
    if (digits && i < 5) boxes.current[i + 1]?.focus();
  }

  return (
    <div className="page-wash relative isolate flex min-h-dvh flex-col overflow-hidden">
      <MockBanner />
      <div aria-hidden className="texture-grid pointer-events-none absolute inset-0 -z-10" />

      <header className="flex items-center justify-between px-6 py-5 sm:px-10">
        <Logo />
        <div className="flex gap-1">
          <IconButton label={t.header.language} icon={<Languages className="size-5" />} onClick={() => setLocale(locale === 'ar' ? 'en' : 'ar')} />
          <IconButton label={t.header.theme} icon={theme === 'light' ? <Moon className="size-5" /> : <Sun className="size-5" />} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <div className="surface rounded-3xl p-8 sm:p-10">
            {step === 'password' ? (
              <form onSubmit={submit} noValidate className="flex flex-col gap-5">
                <div className="mb-2 flex flex-col items-center text-center">
                  <LogoMark size={48} className="mb-5" />
                  <h1 className="display text-2xl font-semibold">{t.auth.title}</h1>
                  <p className="mt-2 text-ink2">{t.auth.subtitle}</p>
                </div>
                {error && (
                  <div role="alert" className="flex items-start gap-2 rounded-md bg-danger-soft p-3 text-sm text-danger">
                    <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />{error}
                  </div>
                )}
                <Input label={t.auth.identifier} autoComplete="username" inputMode="email" ltr required defaultValue={state === 'error' ? 'heba@elnokhba.eg' : ''} />
                <Input
                  label={t.auth.password}
                  type={show ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  ltr
                  end={<IconButton size="sm" label={show ? t.auth.hidePassword : t.auth.showPassword} icon={show ? <EyeOff className="size-4" /> : <Eye className="size-4" />} onClick={() => setShow((s) => !s)} />}
                />
                <Button type="submit" variant="primary" size="lg" block loading={loading}>{t.auth.signIn}</Button>
                <a href="#" className="self-center rounded-xs text-sm text-brand hover:underline">{t.auth.forgot}</a>
              </form>
            ) : (
              <form onSubmit={(e) => e.preventDefault()} className="flex flex-col gap-5">
                <span className="mx-auto flex size-12 items-center justify-center rounded-lg bg-accent-soft text-accent-strong"><ShieldCheck aria-hidden className="size-6" /></span>
                <div className="text-center">
                  <h1 className="display text-2xl font-semibold">{t.auth.otpTitle}</h1>
                  <p className="mt-1 text-ink2">{t.auth.otpBody}</p>
                </div>
                <fieldset>
                  <legend className="sr-only">{t.auth.otpTitle}</legend>
                  <div className="flex justify-between gap-2" dir="ltr">
                    {otp.map((d, i) => (
                      <input
                        key={i}
                        ref={(el) => { boxes.current[i] = el; }}
                        value={d}
                        onChange={(e) => setDigit(i, e.target.value)}
                        onKeyDown={(e) => e.key === 'Backspace' && !d && i > 0 && boxes.current[i - 1]?.focus()}
                        inputMode="numeric"
                        autoComplete={i === 0 ? 'one-time-code' : 'off'}
                        aria-label={`${i + 1}`}
                        autoFocus={i === 0}
                        className="tabular h-14 w-12 rounded-md border border-line2 bg-card text-center text-xl font-semibold text-ink shadow-sm focus:border-focus focus:outline-none focus:ring-3 focus:ring-focus/20"
                      />
                    ))}
                  </div>
                </fieldset>
                <Button type="submit" variant="primary" size="lg" block disabled={otp.some((x) => !x)}>{t.auth.verify}</Button>
                <Button variant="ghost" onClick={() => setStep('password')}>{t.common.back}</Button>
              </form>
            )}
          </div>
          <ul className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-ink2">
            <li className="flex items-center gap-1.5"><LockKeyhole aria-hidden className="size-3.5 text-accent" />{t.auth.trustEncrypted}</li>
            <li className="flex items-center gap-1.5"><KeyRound aria-hidden className="size-3.5 text-accent" />{t.auth.trust2fa}</li>
            <li className="flex items-center gap-1.5"><UsersRound aria-hidden className="size-3.5 text-accent" />{t.auth.trustRoles}</li>
          </ul>
        </div>
      </main>

      <footer className="px-6 py-6 text-center text-xs text-ink2"><span dir="ltr">© 2026 Devora Software Solutions</span></footer>
    </div>
  );
}
