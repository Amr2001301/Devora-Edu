'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Ban, Building2, CheckCircle2, CircleEllipsis, Megaphone, MinusCircle, Package, PlusCircle, Users, Wrench, Zap } from 'lucide-react';
import { EXPENSE_CATEGORIES, PAYMENT_METHODS, parseMoney, translateError, type ExpenseCategory, type PaymentMethod } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { AttentionBar, Button, Checkbox, Input, Modal, Pill, Select, useToast } from '@/components/ui';
import { MethodPill, useDayShort, useMethodLabel } from '@/components/finance/common';
import { iso } from '@/lib/bidi';
import type { CashViewer, Expense, ExpenseInput, Result } from './types';

const CATEGORY_ICON: Record<ExpenseCategory, ReactNode> = {
  RENT: <Building2 aria-hidden className="size-3.5" />,
  SALARIES: <Users aria-hidden className="size-3.5" />,
  UTILITIES: <Zap aria-hidden className="size-3.5" />,
  SUPPLIES: <Package aria-hidden className="size-3.5" />,
  MAINTENANCE: <Wrench aria-hidden className="size-3.5" />,
  MARKETING: <Megaphone aria-hidden className="size-3.5" />,
  OTHER: <CircleEllipsis aria-hidden className="size-3.5" />,
};

export function useCategoryLabel() {
  const { t } = usePrefs();
  return (c: ExpenseCategory) => t.cash[`cat${c}`];
}

/** Expense category: icon + text. */
export function CategoryPill({ category }: { category: ExpenseCategory }) {
  const label = useCategoryLabel();
  return <Pill tone="neutral" dot={false} icon={CATEGORY_ICON[category]}>{label(category)}</Pill>;
}

/** Counted against expected: balanced / shortage / excess (icon + text + color). */
export function DifferencePill({ difference }: { difference: number }) {
  const { t, f, money } = usePrefs();
  if (difference === 0) return <Pill tone="success" dot={false} icon={<CheckCircle2 aria-hidden className="size-3.5" />}>{t.cash.balanced}</Pill>;
  if (difference < 0) return <Pill tone="danger" dot={false} icon={<MinusCircle aria-hidden className="size-3.5" />}>{f(t.cash.shortage, { amount: money(-difference) })}</Pill>;
  return <Pill tone="warning" dot={false} icon={<PlusCircle aria-hidden className="size-3.5" />}>{f(t.cash.excess, { amount: money(difference) })}</Pill>;
}

/** An amount field in pounds (Arabic digits and commas accepted). */
export function MoneyInput({ label, value, onChange, error, hint, required, autoFocus, end }: {
  label: string; value: string; onChange: (v: string) => void; error?: string; hint?: string; required?: boolean; autoFocus?: boolean; end?: ReactNode;
}) {
  const { locale } = usePrefs();
  return (
    <Input label={label} required={required} autoFocus={autoFocus} inputMode="decimal" ltr value={value} error={error} hint={hint}
      end={end ?? <span className="me-3 text-sm text-ink2">{locale === 'ar' ? 'ج.م' : 'EGP'}</span>} onChange={(e) => onChange(e.target.value)} />
  );
}

/**
 * New expense (Form in a modal). The desk: cash out of today's drawer of its branch, nothing else to
 * choose. The owner and the accountant: any method, any branch, back-dated; from the drawer only today.
 * `drawerBranch` (from the drawer screen) fixes the branch and the drawer.
 */
export function ExpenseForm({ open, onClose, viewer, branches, today, drawerBranch, save, onSaved }: {
  open: boolean; onClose: () => void; viewer: CashViewer; branches: { id: string; name: string }[]; today: string;
  drawerBranch?: string; save: (d: ExpenseInput) => Promise<Result<Expense>>; onSaved: (e: Expense) => void;
}) {
  const { t, f, money, locale } = usePrefs();
  const { show } = useToast();
  const catLabel = useCategoryLabel();
  const methodLabel = useMethodLabel();
  const fixedDrawer = !!drawerBranch || !viewer.privileged;
  const blank = () => ({ branchId: drawerBranch ?? branches[0]?.id ?? '', category: 'SUPPLIES' as ExpenseCategory, amount: '', method: 'CASH' as PaymentMethod,
    reference: '', description: '', spentOn: today, fromDrawer: true });
  const [d, setD] = useState(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string>();
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setD(blank()); setErrors({}); setBanner(undefined); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (p: Partial<typeof d>) => { setD((x) => ({ ...x, ...p })); setErrors((e) => { const n = { ...e }; for (const k of Object.keys(p)) delete n[k]; return n; }); };
  const fromDrawer = fixedDrawer || d.fromDrawer;

  async function submit() {
    const e: Record<string, string> = {};
    const amount = parseMoney(d.amount);
    if (!d.amount.trim()) e.amount = t.cash.amountRequired;
    else if (amount === null || amount <= 0 || amount > 100_000_000) e.amount = t.cash.amountInvalid;
    if (d.description.trim().length < 2) e.description = t.cash.descriptionRequired;
    if (!fromDrawer && d.method !== 'CASH' && d.reference.trim().length < 3) e.reference = t.cash.referenceRequired;
    if (!fromDrawer && d.spentOn > today) e.spentOn = t.cash.spentOnFuture;
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    const r = await save({
      branchId: d.branchId, category: d.category, amount: amount!, method: fromDrawer ? 'CASH' : d.method, description: d.description.trim(), fromDrawer,
      spentOn: fromDrawer ? today : d.spentOn, reference: !fromDrawer && d.method !== 'CASH' ? d.reference.trim() : undefined,
    });
    setBusy(false);
    if (!r.ok) {
      if (r.code === 'DRAWER_INSUFFICIENT') setErrors({ amount: f(t.cash.insufficient, { amount: money(Number(r.details?.available ?? 0)) }) });
      else if (r.code === 'VALIDATION_FAILED' && r.fields) {
        const map: Record<string, string> = {};
        for (const k of Object.keys(r.fields)) map[k] = k === 'spentOn' ? t.cash.spentOnInvalid : k === 'reference' ? t.cash.referenceRequired : t.cash.amountInvalid;
        setErrors(map);
      } else setBanner(translateError(r.code, locale));
      return;
    }
    show({ tone: 'success', title: t.cash.expenseSaved, body: `${iso(r.data.description)} · ${money(r.data.amount)}` });
    onSaved(r.data);
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title={fixedDrawer ? t.cash.newDrawerExpense : t.cash.newExpense}
      description={fixedDrawer ? t.cash.drawerExpenseNote : t.cash.expenseNote}
      footer={<>
        <Button onClick={onClose}>{t.common.cancel}</Button>
        <Button variant="primary" loading={busy} onClick={() => void submit()}>{t.cash.saveExpense}</Button>
      </>}>
      <div className="flex flex-col gap-4">
        {banner && <AttentionBar tone="danger" icon={<Ban />} title={banner} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label={t.cash.category} value={d.category} options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: catLabel(c) }))}
            onChange={(e) => set({ category: e.target.value as ExpenseCategory })} />
          <MoneyInput label={t.cash.amount} required autoFocus value={d.amount} error={errors.amount} onChange={(v) => set({ amount: v })} />
        </div>
        <Input label={t.cash.description} required maxLength={200} value={d.description} error={errors.description} placeholder={t.cash.descriptionPlaceholder}
          onChange={(e) => set({ description: e.target.value })} />
        {!drawerBranch && branches.length > 1 && (
          <Select label={t.student.branch} value={d.branchId} options={branches.map((b) => ({ value: b.id, label: b.name }))} onChange={(e) => set({ branchId: e.target.value })} />
        )}
        {fixedDrawer ? (
          <p className="rounded-xl border border-line bg-card2 px-4 py-3 text-sm text-ink2">{t.cash.drawerExpenseFixed}</p>
        ) : (
          <>
            <Checkbox label={t.cash.fromDrawer} checked={d.fromDrawer} onChange={(e) => set({ fromDrawer: e.target.checked, ...(e.target.checked ? { method: 'CASH', spentOn: today } : {}) })} />
            {!d.fromDrawer && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Select label={t.finance.colMethod} value={d.method} options={PAYMENT_METHODS.map((m) => ({ value: m, label: methodLabel(m) }))}
                  onChange={(e) => set({ method: e.target.value as PaymentMethod })} />
                <Input label={t.cash.spentOn} type="date" ltr value={d.spentOn} max={today} error={errors.spentOn} onChange={(e) => set({ spentOn: e.target.value })} />
                {d.method !== 'CASH' && (
                  <Input label={t.finance.reference} required ltr maxLength={60} value={d.reference} error={errors.reference} className="sm:col-span-2"
                    onChange={(e) => set({ reference: e.target.value })} />
                )}
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

/** One expense with its void (owner/accountant any time; the desk its own, today, before the close). */
export function ExpenseModal({ expense: e, open, onClose, viewer, today, timezone, voidExpense, onChange }: {
  expense: Expense | null; open: boolean; onClose: () => void; viewer: CashViewer; today: string; timezone: string;
  voidExpense: (id: string, reason: string) => Promise<Result<Expense>>; onChange: (e: Expense) => void;
}) {
  const { t, f, money, date, locale } = usePrefs();
  const { show } = useToast();
  const day = useDayShort();
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  useEffect(() => { setVoiding(false); setReason(''); setError(undefined); }, [e?.id, open]);
  if (!e) return null;
  const canVoid = !e.voided && (viewer.privileged || (e.createdById === viewer.userId && e.fromDrawer && !e.closed && e.spentOn === today));

  async function confirm() {
    if (!e) return;
    if (reason.trim().length < 3) { setError(t.finance.voidReasonHint); return; }
    setBusy(true);
    const r = await voidExpense(e.id, reason.trim());
    setBusy(false);
    if (!r.ok) { setError(translateError(r.code, locale)); return; }
    onChange(r.data);
    show({ tone: 'success', title: t.cash.expenseVoided });
    onClose();
  }

  const rows: [string, ReactNode][] = [
    [t.cash.category, <CategoryPill key="c" category={e.category} />],
    [t.cash.spentOn, day(e.spentOn, true)],
    [t.student.branch, e.branchName],
    [t.finance.colMethod, <span key="m" className="inline-flex flex-wrap items-center justify-end gap-1.5"><MethodPill method={e.method} />{e.fromDrawer && <Pill tone="accent" dot={false}>{t.cash.fromDrawerShort}</Pill>}</span>],
    ...(e.reference ? [[t.finance.reference, <bdi key="r" dir="ltr" className="tabular">{e.reference}</bdi>] as [string, ReactNode]] : []),
    [t.cash.recordedBy, `${e.createdBy ?? '—'} · ${date(new Date(e.createdAt), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: timezone })}`],
  ];
  return (
    <Modal open={open} onClose={onClose} title={e.description} description={money(e.amount)}
      footer={voiding ? <>
        <Button onClick={() => setVoiding(false)}>{t.common.back}</Button>
        <Button variant="danger" loading={busy} iconStart={<Ban className="size-4" />} onClick={() => void confirm()}>{t.cash.voidExpense}</Button>
      </> : <>
        <Button onClick={onClose}>{t.common.close}</Button>
        {canVoid && <Button variant="danger" iconStart={<Ban className="size-4" />} onClick={() => setVoiding(true)}>{t.cash.voidExpense}</Button>}
      </>}>
      {e.voided && (
        <div className="mb-4"><AttentionBar tone="danger" icon={<Ban />} title={t.cash.expenseVoidedBanner}
          text={f(t.cash.voidedLine, { name: iso(e.voidedBy ?? '—'), reason: iso(e.voidReason ?? '') })} /></div>
      )}
      {voiding ? (
        <>
          <p className="mb-4 text-sm text-ink2">{e.fromDrawer && e.closed ? t.cash.voidAfterCloseBody : t.cash.voidExpenseBody}</p>
          <Input label={t.money.voidReason} required autoFocus maxLength={200} value={reason} hint={t.finance.voidReasonHint} error={error}
            onChange={(x) => { setReason(x.target.value); setError(undefined); }} />
        </>
      ) : (
        <dl className="divide-y divide-line text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-4 py-2.5"><dt className="text-ink2">{k}</dt><dd className="min-w-0 text-end font-medium text-ink">{v}</dd></div>
          ))}
        </dl>
      )}
      {!voiding && !canVoid && !e.voided && !viewer.privileged && <p className="mt-3 text-sm text-ink2">{t.cash.deskCantVoid}</p>}
    </Modal>
  );
}
