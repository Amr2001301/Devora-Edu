'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import QRCode from 'qrcode';
import {
  CircleAlert, Copy, Info, Eye, EyeOff, KeyRound, Languages, LockKeyhole, Moon, ShieldCheck, Sun, UsersRound,
} from 'lucide-react';
import { usePrefs } from '@/components/providers';
import { Logo, LogoMark } from '@/components/brand/logo';
import { Button, IconButton, Input } from '@/components/ui';

/** W16 frame: brand header, centered card, trust row. Shared by the wireframe and the real /login. */
export function AuthLayout({ children, banner }: { children: ReactNode; banner?: ReactNode }) {
  const { t, locale, setLocale, theme, setTheme } = usePrefs();
  return (
    <div className="page-wash relative isolate flex min-h-dvh flex-col overflow-hidden">
      {banner}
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
          <div className="surface rounded-3xl p-8 sm:p-10">{children}</div>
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

function ErrorAlert({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="flex items-start gap-2 rounded-md bg-danger-soft p-3 text-sm text-danger">
      <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />{message}
    </div>
  );
}

/** Neutral notice (not an error), e.g. why the user was signed out. */
function Notice({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <div role="status" className="flex items-start gap-2 rounded-md bg-info-soft p-3 text-sm text-info">
      <Info aria-hidden className="mt-0.5 size-4 shrink-0" />{message}
    </div>
  );
}

function StepHeader({ icon, title, body, step }: { icon?: ReactNode; title: string; body?: string; step?: string }) {
  return (
    <div className="mb-1 flex flex-col items-center text-center">
      {icon ?? <LogoMark size={48} className="mb-5" />}
      {step && <p className="eyebrow mb-2">{step}</p>}
      <h1 className="display text-2xl font-semibold">{title}</h1>
      {body && <p className="mt-2 text-sm leading-relaxed text-ink2">{body}</p>}
    </div>
  );
}

const shieldIcon = <span className="mb-5 flex size-12 items-center justify-center rounded-lg bg-accent-soft text-accent-strong"><ShieldCheck aria-hidden className="size-6" /></span>;

function PasswordInput(props: { name: string; label: string; autoComplete: string; hint?: string; error?: string; autoFocus?: boolean }) {
  const { t } = usePrefs();
  const [show, setShow] = useState(false);
  return (
    <Input
      {...props}
      type={show ? 'text' : 'password'}
      required
      ltr
      end={<IconButton size="sm" label={show ? t.auth.hidePassword : t.auth.showPassword} icon={show ? <EyeOff className="size-4" /> : <Eye className="size-4" />} onClick={() => setShow((s) => !s)} />}
    />
  );
}

export function PasswordStep({ onSubmit, error, notice, loading, defaultIdentifier }: {
  onSubmit: (identifier: string, password: string) => void; error?: string | null; notice?: string | null; loading?: boolean; defaultIdentifier?: string;
}) {
  const { t } = usePrefs();
  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        onSubmit(String(fd.get('identifier') ?? '').trim(), String(fd.get('password') ?? ''));
      }}
    >
      <StepHeader title={t.auth.title} body={t.auth.subtitle} />
      {!error && <Notice message={notice} />}
      <ErrorAlert message={error} />
      <Input name="identifier" label={t.auth.identifier} autoComplete="username" inputMode="email" ltr required defaultValue={defaultIdentifier} autoFocus />
      <PasswordInput name="password" label={t.auth.password} autoComplete="current-password" />
      <Button type="submit" variant="primary" size="lg" block loading={loading}>{t.auth.signIn}</Button>
    </form>
  );
}

/** Six boxes for a TOTP code: paste-friendly, LTR, auto-advance. */
function OtpBoxes({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const { t, f } = usePrefs();
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  function setDigit(i: number, v: string) {
    const digits = v.replace(/\D/g, '');
    if (digits.length > 1) {
      const next = digits.slice(0, 6).split('');
      onChange([...next, ...Array(6 - next.length).fill('')]);
      boxes.current[Math.min(5, next.length)]?.focus();
      return;
    }
    onChange(value.map((d, j) => (j === i ? digits : d)));
    if (digits && i < 5) boxes.current[i + 1]?.focus();
  }
  return (
    <fieldset>
      <legend className="sr-only">{t.auth.otpTitle}</legend>
      <div className="flex justify-between gap-2" dir="ltr">
        {value.map((d, i) => (
          <input
            key={i}
            ref={(el) => { boxes.current[i] = el; }}
            value={d}
            onChange={(e) => setDigit(i, e.target.value)}
            onKeyDown={(e) => e.key === 'Backspace' && !d && i > 0 && boxes.current[i - 1]?.focus()}
            inputMode="numeric"
            autoComplete={i === 0 ? 'one-time-code' : 'off'}
            aria-label={f(t.auth.otpDigit, { n: i + 1 })}
            autoFocus={i === 0}
            className="tabular h-14 w-12 rounded-md border border-line2 bg-card text-center text-xl font-semibold text-ink shadow-sm focus:border-focus focus:outline-none focus:ring-3 focus:ring-focus/20"
          />
        ))}
      </div>
    </fieldset>
  );
}

export function OtpStep({ onSubmit, onBack, error, loading }: { onSubmit: (code: string) => void; onBack: () => void; error?: string | null; loading?: boolean }) {
  const { t } = usePrefs();
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  return (
    <form className="flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); onSubmit(otp.join('')); }}>
      <StepHeader icon={shieldIcon} title={t.auth.otpTitle} body={t.auth.otpBody} />
      <ErrorAlert message={error} />
      <OtpBoxes value={otp} onChange={setOtp} />
      <Button type="submit" variant="primary" size="lg" block loading={loading} disabled={otp.some((x) => !x)}>{t.auth.verify}</Button>
      <Button variant="ghost" onClick={onBack}>{t.common.back}</Button>
    </form>
  );
}

export function ChangePasswordStep({ onSubmit, onSignOut, error, loading, step }: {
  onSubmit: (current: string, next: string) => void; onSignOut: () => void; error?: string | null; loading?: boolean; step?: string;
}) {
  const { t } = usePrefs();
  const [mismatch, setMismatch] = useState(false);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const next = String(fd.get('new') ?? '');
    if (next !== String(fd.get('confirm') ?? '')) return setMismatch(true);
    setMismatch(false);
    onSubmit(String(fd.get('current') ?? ''), next);
  }
  return (
    <form noValidate className="flex flex-col gap-5" onSubmit={submit}>
      <StepHeader icon={<span className="mb-5 flex size-12 items-center justify-center rounded-lg bg-info-soft text-info"><KeyRound aria-hidden className="size-6" /></span>} step={step} title={t.auth.changeTitle} body={t.auth.changeBody} />
      <ErrorAlert message={error} />
      <PasswordInput name="current" label={t.auth.currentPassword} autoComplete="current-password" autoFocus />
      <PasswordInput name="new" label={t.auth.newPassword} autoComplete="new-password" hint={t.auth.newPasswordHint} />
      <PasswordInput name="confirm" label={t.auth.confirmPassword} autoComplete="new-password" error={mismatch ? t.auth.mismatch : undefined} />
      <Button type="submit" variant="primary" size="lg" block loading={loading}>{t.auth.changeSubmit}</Button>
      <Button variant="ghost" onClick={onSignOut}>{t.auth.signOut}</Button>
    </form>
  );
}

/** QR drawn from the module matrix with token colors, inside a light tile so scanners always see dark-on-light. */
function QrCode({ value, label }: { value: string; label: string }) {
  const [cells, setCells] = useState<{ size: number; data: boolean[] } | null>(null);
  useEffect(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
    setCells({ size: qr.modules.size, data: Array.from(qr.modules.data, Boolean) });
  }, [value]);
  if (!cells) return <div className="size-44 rounded-xl bg-card2" />;
  const q = 2;
  return (
    <div data-theme="light" className="rounded-xl border border-line bg-card p-3">
      <svg role="img" aria-label={label} viewBox={`0 0 ${cells.size + q * 2} ${cells.size + q * 2}`} className="size-40 fill-ink" shapeRendering="crispEdges">
        {cells.data.map((on, i) => on && <rect key={i} x={(i % cells.size) + q} y={Math.floor(i / cells.size) + q} width={1} height={1} />)}
      </svg>
    </div>
  );
}

export function TwoFactorSetupStep({ secret, otpauthUrl, onSubmit, onSignOut, error, loading, step }: {
  secret: string; otpauthUrl: string; onSubmit: (code: string) => void; onSignOut: () => void; error?: string | null; loading?: boolean; step?: string;
}) {
  const { t } = usePrefs();
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [copied, setCopied] = useState(false);
  return (
    <form className="flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); onSubmit(otp.join('')); }}>
      <StepHeader icon={shieldIcon} step={step} title={t.auth.setupTitle} body={t.auth.setupBody} />
      <ErrorAlert message={error} />
      <div className="flex flex-col items-center gap-3">
        <QrCode value={otpauthUrl} label={t.auth.qrLabel} />
        <p className="text-center text-xs text-ink2">{t.auth.setupManual}</p>
        <div className="flex w-full items-center gap-2 rounded-md border border-line bg-card2 py-1.5 pe-1.5 ps-3">
          <code dir="ltr" className="tabular min-w-0 flex-1 break-all text-sm font-medium tracking-wider">{secret.replace(/(.{4})/g, '$1 ').trim()}</code>
          <IconButton
            size="sm"
            label={copied ? t.auth.copied : t.auth.copy}
            icon={<Copy className="size-4" />}
            onClick={async () => { await navigator.clipboard?.writeText(secret).catch(() => undefined); setCopied(true); }}
          />
        </div>
        <p aria-live="polite" className="sr-only">{copied ? t.auth.copied : ''}</p>
      </div>
      <OtpBoxes value={otp} onChange={setOtp} />
      <Button type="submit" variant="primary" size="lg" block loading={loading} disabled={otp.some((x) => !x)}>{t.auth.enable}</Button>
      <Button variant="ghost" onClick={onSignOut}>{t.auth.signOut}</Button>
    </form>
  );
}
