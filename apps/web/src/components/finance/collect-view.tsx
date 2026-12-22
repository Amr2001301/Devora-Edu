'use client';

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { CircleCheck, CircleUserRound, MapPin, Percent, Printer, ReceiptText, Search, UserRoundPlus, Wallet } from 'lucide-react';
import { PAYMENT_METHODS, allocateOldestFirst, parseMoney, translateError, type PaymentMethod } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { PageHeader } from '@/components/shell/app-shell';
import { AttentionBar, Avatar, Button, Card, Checkbox, EmptyState, Input, Modal, Pill, SectionCard, Skeleton, buttonClass, useToast } from '@/components/ui';
import { useGradeLabel } from '@/components/students/common';
import { cn } from '@/lib/cn';
import { iso } from '@/lib/bidi';
import { DueState, MethodPill, methodIcon, poundsText, useChargeLabel, useDayShort, useMethodLabel } from './common';
import type { DueCharge, FinanceActions, FinanceRoutes, FinanceViewer, PayerPick, ReceiptDetail, StudentDues } from './types';

/**
 * W6 — collect a payment (Form template). Target ≤ 20 s / 4 clicks: code + Enter → what is due now is
 * selected → confirm → receipt. The amount follows the selection until the cashier types a smaller one;
 * it is spread over the selected items oldest first (the API refuses overpaying). Pure view.
 */
export function CollectView({ initial, actions, routes, viewer }: {
  initial: StudentDues | null; actions: FinanceActions; routes: FinanceRoutes; viewer: FinanceViewer;
}) {
  const { t, f, num, money, locale } = usePrefs();
  const { show } = useToast();
  const label = useChargeLabel();
  const methodLabel = useMethodLabel();
  const gradeLabel = useGradeLabel();
  const searchRef = useRef<HTMLInputElement>(null);
  const resultsId = useId();

  const [dues, setDues] = useState<StudentDues | null>(initial);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<PayerPick[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(() => defaultSelection(initial));
  const [amountText, setAmountText] = useState('');
  const [amountTouched, setAmountTouched] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [reference, setReference] = useState('');
  const [errors, setErrors] = useState<{ amount?: string; reference?: string }>({});
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<ReceiptDetail | null>(null);
  const [discountFor, setDiscountFor] = useState<DueCharge | null>(null);

  const charges = dues?.charges ?? [];
  const picked = charges.filter((c) => selected.has(c.id));
  const total = picked.reduce((a, c) => a + c.remaining, 0);
  const typed = amountTouched ? parseMoney(amountText) : total;
  const paying = typed ?? 0;
  const lines = useMemo(() => allocateOldestFirst(picked, paying), [picked, paying]);

  // The amount follows the selection until the cashier types their own.
  useEffect(() => { if (!amountTouched) setAmountText(total ? poundsText(total) : ''); }, [total, amountTouched]);

  // Search as you type (debounced); an exact code is picked on Enter.
  useEffect(() => {
    const term = q.trim();
    if (!term) { setResults(null); return; }
    const id = setTimeout(async () => {
      const r = await actions.search(term);
      setResults(r.ok ? r.data : []);
    }, 180);
    return () => clearTimeout(id);
  }, [q, actions]);

  async function pick(studentId: string) {
    setLoading(true);
    setResults(null);
    const r = await actions.dues(studentId);
    setLoading(false);
    if (!r.ok) { show({ tone: 'error', title: translateError(r.code, locale) }); return; }
    load(r.data);
    setQ('');
  }
  function load(d: StudentDues) {
    setDues(d);
    setSelected(defaultSelection(d));
    setAmountTouched(false);
    setErrors({});
    setDone(null);
  }
  async function refresh() {
    if (!dues) return;
    const r = await actions.dues(dues.student.id);
    if (r.ok) load(r.data);
  }
  function reset() {
    setDues(null); setDone(null); setSelected(new Set()); setAmountTouched(false); setMethod('CASH'); setReference(''); setErrors({});
    setTimeout(() => searchRef.current?.focus(), 0);
  }

  async function onSearchEnter() {
    const term = q.trim();
    if (!term) return;
    const r: PayerPick[] = results ?? (await actions.search(term).then((x) => (x.ok ? x.data : [])));
    const exact = r.find((s) => String(s.code) === term) ?? (r.length === 1 ? r[0] : undefined);
    if (exact) await pick(exact.id);
    else setResults(r);
  }

  function validate(): boolean {
    const e: typeof errors = {};
    if (typed === null) e.amount = t.finance.amountInvalid;
    else if (typed <= 0) e.amount = t.finance.amountZero;
    else if (typed > total) e.amount = f(t.finance.amountOver, { amount: money(total) });
    if (method !== 'CASH' && reference.trim().length < 3) e.reference = t.finance.referenceRequired;
    setErrors(e);
    return !e.amount && !e.reference;
  }
  function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    if (!dues || !picked.length) return;
    if (validate()) setConfirm(true);
  }
  async function collect() {
    if (!dues || busy) return;
    setBusy(true);
    const r = await actions.collect({ studentId: dues.student.id, method, reference: method === 'CASH' ? undefined : reference.trim(), lines });
    setBusy(false);
    setConfirm(false);
    if (r.ok) {
      setDone(r.data);
      show({ tone: 'success', title: f(t.finance.successTitle, { amount: money(r.data.amount) }), body: f(t.finance.successBody, { code: r.data.code, student: iso(r.data.student.name) }) });
      const fresh = await actions.dues(dues.student.id);
      if (fresh.ok) { setDues(fresh.data); setSelected(defaultSelection(fresh.data)); setAmountTouched(false); setReference(''); }
      return;
    }
    if (r.code === 'AMOUNT_EXCEEDS_DUE' || r.code === 'CHARGE_NOT_OPEN') {
      await refresh();
      show({ tone: 'error', title: t.finance.staleDues });
    } else if (r.fields?.reference) setErrors({ reference: t.finance.referenceRequired });
    else show({ tone: 'error', title: translateError(r.code, locale) });
  }

  // One receipt belongs to one branch (it is numbered per branch): the selection stays inside one branch.
  const branchIds = [...new Set(charges.map((c) => c.branchId))];
  const multiBranch = branchIds.length > 1;
  const activeBranch = picked[0]?.branchId ?? charges.find((c) => c.dueDate <= (dues?.today ?? ''))?.branchId ?? branchIds[0];
  const [switched, setSwitched] = useState<string | null>(null);
  const toggle = (id: string) => {
    const c = charges.find((x) => x.id === id)!;
    if (picked.length && c.branchId !== picked[0]!.branchId) {
      setSelected(new Set([id]));
      setSwitched(c.branchName);
      return;
    }
    setSwitched(null);
    setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  };
  const inBranch = charges.filter((c) => c.branchId === activeBranch);
  const dueNow = inBranch.filter((c) => c.dueDate <= (dues?.today ?? ''));
  const sections = branchIds.map((b) => ({ id: b, name: charges.find((c) => c.branchId === b)!.branchName, items: charges.filter((c) => c.branchId === b) }));

  return (
    <>
      <PageHeader title={t.finance.collectTitle} description={t.finance.collectBody}
        actions={<Link href={routes.receipts()} className={buttonClass('secondary')}><ReceiptText aria-hidden className="size-4" />{t.nav.receipts}</Link>} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className={cn('flex min-w-0 flex-col gap-6', dues ? 'lg:col-span-8' : 'lg:col-span-12 lg:max-w-3xl')}>
          <Card>
            {!dues ? (
              <div className="relative">
                <Input ref={searchRef} label={t.finance.findStudent} type="search" autoFocus iconStart={<Search />} placeholder={t.finance.findPlaceholder} hint={t.finance.findHint}
                  value={q} onChange={(e) => setQ(e.target.value)} aria-controls={resultsId}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void onSearchEnter(); } }} />
                <div id={resultsId} aria-live="polite">
                  {results && results.length === 0 && <p className="mt-3 text-sm text-ink2">{t.finance.noMatch}</p>}
                  {results && results.length > 0 && (
                    <ul aria-label={t.finance.findStudent} className="mt-3 divide-y divide-line rounded-xl border border-line">
                      {results.map((s) => (
                        <li key={s.id}>
                          <button type="button" onClick={() => void pick(s.id)}
                            className="flex w-full items-center gap-3 px-4 py-3 text-start transition-base hover:bg-card2 focus-visible:bg-card2 focus-visible:outline-none">
                            <Avatar name={s.name} size="sm" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold text-ink">{s.name}</span>
                              <span className="block text-xs text-ink2"><bdi dir="ltr" className="tabular">{s.code}</bdi> · {gradeLabel(s.grade)} · {s.branchName}</span>
                            </span>
                            {!s.active && <Pill tone="neutral" dot={false}>{t.students.inactive}</Pill>}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {loading && <Skeleton className="mt-4 h-20 rounded-xl" />}
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-4">
                  <Avatar name={dues.student.name} size="lg" />
                  <div className="min-w-0 flex-1 basis-40">
                    <h2 className="truncate text-lg font-semibold text-ink">
                      <Link href={routes.student(dues.student.id)} className="hover:text-brand focus-visible:text-brand">{dues.student.name}</Link>
                    </h2>
                    <p className="text-sm text-ink2"><bdi dir="ltr" className="tabular">{dues.student.code}</bdi> · {gradeLabel(dues.student.grade)} · {dues.student.branchName}</p>
                  </div>
                  <Button variant="secondary" className="max-sm:w-full" iconStart={<UserRoundPlus className="size-4" />} onClick={reset}>{t.finance.changeStudent}</Button>
                </div>
                {!dues.student.active && <AttentionBar tone="info" icon={<CircleUserRound />} title={t.finance.inactiveStudent} />}
                <dl aria-label={t.finance.totalsLabel} className="grid grid-cols-3 gap-3">
                  <Total label={t.finance.dueNow} value={money(dues.totals.due)} strong />
                  <Total label={t.finance.overdueTotal} value={money(dues.totals.overdue)} tone={dues.totals.overdue ? 'danger' : undefined} />
                  <Total label={t.finance.upcoming} value={money(dues.totals.upcoming)} />
                </dl>
              </div>
            )}
          </Card>

          {!dues ? (
            <Card padded={false}><EmptyState kind="search" title={t.finance.pickFirst} body={t.finance.pickFirstBody} /></Card>
          ) : (
            <>
              <SectionCard title={t.finance.chargesTitle} description={t.finance.chargesBody} padded={false}
                trailing={charges.length > 0 && (
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setSelected(new Set(dueNow.map((c) => c.id)))}>{t.finance.selectDue}</Button>
                    <Button size="sm" variant="ghost" onClick={() => setSelected(new Set(inBranch.map((c) => c.id)))}>{t.finance.selectAll}</Button>
                  </div>
                )}>
                {charges.length === 0 ? (
                  <EmptyState kind="money" title={t.money.noDue} />
                ) : (
                  <>
                  {multiBranch && (
                    <p role="status" className="flex items-start gap-2 border-b border-line bg-info-soft/40 px-5 py-3 text-sm text-ink sm:px-6">
                      <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-info" />
                      {switched ? f(t.finance.branchSwitched, { branch: switched }) : t.finance.oneBranch}
                    </p>
                  )}
                  {sections.map((sec) => (
                  <section key={sec.id} aria-label={sec.name}>
                  {multiBranch && <h3 className="flex items-center gap-2 border-b border-line bg-card2 px-5 py-2 text-xs font-semibold text-ink2 sm:px-6"><MapPin aria-hidden className="size-3.5" />{sec.name}</h3>}
                  <ul aria-label={multiBranch ? sec.name : t.finance.chargesTitle} className="divide-y divide-line border-b border-line last:border-b-0">
                    {sec.items.map((c) => {
                      const on = selected.has(c.id);
                      const share = lines.find((l) => l.chargeId === c.id)?.amount ?? 0;
                      return (
                        <li key={c.id} className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3.5 sm:px-6', on && 'bg-accent-soft/25')}>
                          <Checkbox label={`${label(c)} — ${c.groupName}`} hideLabel checked={on} onChange={() => toggle(c.id)} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-ink">{label(c)}</p>
                            <p className="truncate text-xs text-ink2">{c.groupName}</p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <DueState dueDate={c.dueDate} today={dues.today} remaining={c.remaining} />
                            {c.discount > 0 && <Pill tone="accent" dot={false} icon={<Percent aria-hidden className="size-3.5" />}>{f(t.finance.discountShort, { amount: money(c.discount) })}</Pill>}
                            {c.paid > 0 && <Pill tone="info" dot={false}>{f(t.finance.paidPart, { amount: money(c.paid) })}</Pill>}
                          </div>
                          <div className="ms-auto flex items-center gap-2">
                            <div className="w-28 text-end">
                              <p className="tabular text-sm font-semibold text-ink">{money(c.remaining)}</p>
                              {on && share > 0 && share < c.remaining && <p className="tabular text-xs text-warning">{f(t.finance.partial, { amount: money(c.remaining - share) })}</p>}
                            </div>
                            {viewer.canDiscount && (
                              <Button size="sm" variant="ghost" iconStart={<Percent className="size-3.5" />} aria-label={`${t.finance.addDiscount} — ${label(c)}`} onClick={() => setDiscountFor(c)}>
                                {t.finance.addDiscount}
                              </Button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  </section>
                  ))}
                  </>
                )}
              </SectionCard>
            </>
          )}
        </div>

        <div className={cn('lg:col-span-4 lg:row-span-2', !dues && !done && 'hidden')}>
          <div className="flex flex-col gap-4 lg:sticky lg:top-24">
            {done && <SuccessCard receipt={done} routes={routes} onNext={reset} />}
            {dues && charges.length > 0 && (
              <Card>
                <form noValidate onSubmit={onSubmit} aria-label={t.finance.payTitle} className="flex flex-col gap-4">
                  <h2 className="flex items-center gap-2 text-md font-semibold text-ink"><Wallet aria-hidden className="size-5 text-accent-strong" />{t.finance.payTitle}</h2>
                  <Input label={t.finance.payAmount} inputMode="decimal" ltr value={amountText} hint={t.finance.payAmountHint} error={errors.amount}
                    end={<span className="me-3 text-sm text-ink2">{locale === 'ar' ? 'ج.م' : 'EGP'}</span>}
                    onChange={(e) => { setAmountText(e.target.value); setAmountTouched(true); setErrors((x) => ({ ...x, amount: undefined })); }} />
                  <fieldset>
                    <legend className="mb-2 text-sm font-medium text-ink">{t.finance.methodsLabel}</legend>
                    <div className="grid grid-cols-3 gap-2">
                      {PAYMENT_METHODS.map((m) => (
                        <label key={m} className={cn('flex cursor-pointer flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-xs font-semibold transition-base focus-within:ring-3 focus-within:ring-focus/30',
                          method === m ? 'border-accent bg-accent-soft/40 text-ink' : 'border-line text-ink2 hover:border-line2')}>
                          <input type="radio" name="method" value={m} checked={method === m} className="sr-only"
                            onChange={() => { setMethod(m); setErrors((x) => ({ ...x, reference: undefined })); }} />
                          <span aria-hidden className="[&>svg]:size-5">{methodIcon(m)}</span>{methodLabel(m)}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  {method === 'CASH'
                    ? <p className="text-xs text-ink2">{t.finance.cashNote}</p>
                    : <Input label={t.finance.reference} required ltr maxLength={60} value={reference} hint={t.finance.referenceHint} error={errors.reference}
                        onChange={(e) => { setReference(e.target.value); setErrors((x) => ({ ...x, reference: undefined })); }} />}
                  {/* The number the cashier says out loud, on a navy surface in both themes. */}
                  <dl data-theme="dark" className="surface-hero relative isolate overflow-hidden rounded-xl p-5 text-sm">
                    <div className="flex justify-between"><dt className="text-ink2">{f(t.finance.selected, { count: num(picked.length) })}</dt><dd className="tabular text-ink">{money(total)}</dd></div>
                    <div className="mt-2 flex justify-between"><dt className="text-ink2">{t.finance.after}</dt><dd className="tabular text-ink">{money(Math.max(0, dues.totals.open - Math.min(paying, total)))}</dd></div>
                    <div className="mt-4 border-t border-dashed border-line2 pt-4">
                      <dt className="eyebrow">{t.finance.paying}</dt>
                      <dd className="display tabular mt-1 text-3xl font-semibold text-ink">{money(typed !== null && typed <= total ? typed : 0)}</dd>
                    </div>
                  </dl>
                  <Button type="submit" variant="primary" size="lg" block iconStart={<Wallet className="size-5" />} disabled={!picked.length}>
                    {f(t.finance.collectCta, { amount: money(typed !== null && typed <= total ? typed : total) })}
                  </Button>
                </form>
              </Card>
            )}
          </div>
        </div>
        {dues && <div className="min-w-0 lg:col-span-8"><RecentReceipts dues={dues} routes={routes} /></div>}
      </div>

      {dues && (
        <Modal open={confirm} onClose={() => setConfirm(false)} title={f(t.finance.confirmTitle, { amount: money(paying) })}
          description={f(t.finance.confirmBody, { student: iso(dues.student.name), method: methodLabel(method) })}
          footer={<>
            <Button onClick={() => setConfirm(false)}>{t.common.cancel}</Button>
            <Button variant="primary" loading={busy} iconStart={<ReceiptText className="size-4" />} onClick={() => void collect()}>{t.common.confirm}</Button>
          </>}>
          <p className="eyebrow mb-2">{t.finance.allocation}</p>
          <ul className="flex flex-col gap-2 rounded-lg border border-dashed border-line2 bg-card2 p-4 text-sm">
            {lines.map((l) => {
              const c = charges.find((x) => x.id === l.chargeId)!;
              return (
                <li key={l.chargeId}>
                  <div className="flex justify-between gap-3"><span className="min-w-0">{label(c)} <span className="text-ink2">· {c.groupName}</span></span><span className="tabular shrink-0">{money(l.amount)}</span></div>
                  {l.amount < c.remaining && <p className="text-xs text-warning">{f(t.finance.partial, { amount: money(c.remaining - l.amount) })}</p>}
                </li>
              );
            })}
            <li className="mt-1 flex justify-between border-t border-line pt-3 font-semibold"><span>{t.finance.paying}</span><span className="tabular">{money(paying)}</span></li>
          </ul>
          {method !== 'CASH' && <p className="mt-3 text-sm text-ink2">{t.finance.reference}: <bdi dir="ltr" className="tabular">{reference.trim()}</bdi></p>}
        </Modal>
      )}

      {discountFor && (
        <DiscountDialog charge={discountFor} title={label(discountFor)} onClose={() => setDiscountFor(null)}
          onSave={async (amount, reason) => {
            const r = await actions.discount(discountFor.id, amount, reason);
            if (!r.ok) return r;
            setDiscountFor(null);
            show({ tone: 'success', title: t.finance.discountSaved });
            await refresh();
            return r;
          }} />
      )}
    </>
  );
}

/** What is due now (today or earlier) is selected on open; the upcoming stays optional. */
function defaultSelection(d: StudentDues | null): Set<string> {
  const due = (d?.charges ?? []).filter((c) => c.dueDate <= d!.today);
  const branch = due[0]?.branchId;
  return new Set(due.filter((c) => c.branchId === branch).map((c) => c.id));
}

function Total({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: 'danger' }) {
  return (
    <div className="rounded-xl border border-line bg-card2 px-3 py-2.5">
      <dt className="text-xs text-ink2">{label}</dt>
      <dd className={cn('tabular mt-0.5 text-sm font-semibold sm:text-md', strong ? 'text-ink' : 'text-ink2', tone === 'danger' && 'text-danger')}>{value}</dd>
    </div>
  );
}

function SuccessCard({ receipt, routes, onNext }: { receipt: ReceiptDetail; routes: FinanceRoutes; onNext: () => void }) {
  const { t, f, money } = usePrefs();
  return (
    <Card role="status" className="border-success/40">
      <div className="flex items-start gap-3">
        <CircleCheck aria-hidden className="size-6 shrink-0 text-success" />
        <div className="min-w-0">
          <h2 className="text-md font-semibold text-ink">{f(t.finance.successTitle, { amount: money(receipt.amount) })}</h2>
          <p className="mt-0.5 text-sm text-ink2">{f(t.finance.successBody, { code: receipt.code, student: iso(receipt.student.name) })}</p>
        </div>
      </div>
      <div className="mt-4 grid gap-2">
        <Link href={`${routes.receipt(receipt.id)}${routes.receipt(receipt.id).includes('?') ? '&' : '?'}print=1`} className={buttonClass('primary', 'md', 'w-full')}>
          <Printer aria-hidden className="size-4" />{t.finance.print}
        </Link>
        <Button variant="secondary" block onClick={onNext}>{t.finance.next}</Button>
      </div>
    </Card>
  );
}

function RecentReceipts({ dues, routes }: { dues: StudentDues; routes: FinanceRoutes }) {
  const { t, money, date } = usePrefs();
  return (
    <SectionCard title={t.finance.recentReceipts} description={t.finance.recentReceiptsBody} padded={false}>
      {dues.receipts.length === 0 ? <p className="px-5 py-4 text-sm text-ink2 sm:px-6">{t.finance.noReceipts}</p> : (
        <ul aria-label={t.finance.recentReceipts} className="divide-y divide-line">
          {dues.receipts.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3 sm:px-6">
              <Link href={routes.receipt(r.id)} className="tabular text-sm font-semibold text-ink hover:text-brand focus-visible:text-brand"><bdi dir="ltr">{r.code}</bdi></Link>
              <span className="text-sm text-ink2">{date(new Date(r.createdAt), { day: 'numeric', month: 'short', year: 'numeric' })}</span>
              <MethodPill method={r.method} />
              {r.voided && <Pill tone="danger" dot={false}>{t.money.voided}</Pill>}
              <span className={cn('tabular ms-auto text-sm font-semibold', r.voided ? 'text-ink2 line-through' : 'text-ink')}>{money(r.amount)}</span>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

/** Owner / accountant: the whole discount of one item, with a reason. */
export function DiscountDialog({ charge, title, onClose, onSave }: {
  charge: DueCharge; title: string; onClose: () => void;
  onSave: (amount: number, reason: string) => Promise<{ ok: boolean; code?: string }>;
}) {
  const { t, f, money, locale } = usePrefs();
  const day = useDayShort();
  const max = charge.amount - charge.paid;
  const [amount, setAmount] = useState(charge.discount ? poundsText(charge.discount) : '');
  const [reason, setReason] = useState(charge.discountReason ?? '');
  const [errors, setErrors] = useState<{ amount?: string; reason?: string }>({});
  const [busy, setBusy] = useState(false);
  async function save(value: number) {
    const e: typeof errors = {};
    if (value > max) e.amount = f(t.finance.discountMax, { amount: money(max) });
    if (reason.trim().length < 3) e.reason = t.finance.voidReasonHint;
    setErrors(e);
    if (e.amount || e.reason) return;
    setBusy(true);
    const r = await onSave(value, reason.trim());
    setBusy(false);
    if (!r.ok) setErrors({ amount: r.code === 'AMOUNT_EXCEEDS_DUE' ? f(t.finance.discountMax, { amount: money(max) }) : translateError(r.code as never, locale) });
  }
  const parsed = parseMoney(amount);
  return (
    <Modal open onClose={onClose} title={f(t.finance.discountTitle, { item: title })} description={`${charge.groupName} · ${f(t.finance.dueOn, { date: day(charge.dueDate) })}`}
      footer={<>
        {charge.discount > 0 && <Button variant="ghost" className="me-auto" onClick={() => void save(0)}>{t.finance.removeDiscount}</Button>}
        <Button onClick={onClose}>{t.common.cancel}</Button>
        <Button variant="primary" loading={busy} onClick={() => {
          if (parsed === null || parsed <= 0) { setErrors({ amount: t.finance.amountInvalid }); return; }
          void save(parsed);
        }}>{t.common.save}</Button>
      </>}>
      <p className="mb-4 text-sm text-ink2">{t.finance.discountBody}</p>
      <div className="flex flex-col gap-4">
        <Input label={t.finance.discountAmount} required autoFocus inputMode="decimal" ltr value={amount} error={errors.amount}
          hint={f(t.finance.discountMax, { amount: money(max) })} end={<span className="me-3 text-sm text-ink2">{locale === 'ar' ? 'ج.م' : 'EGP'}</span>}
          onChange={(e) => { setAmount(e.target.value); setErrors((x) => ({ ...x, amount: undefined })); }} />
        <Input label={t.finance.discountReason} required maxLength={200} value={reason} hint={t.finance.discountReasonHint} error={errors.reason}
          onChange={(e) => { setReason(e.target.value); setErrors((x) => ({ ...x, reason: undefined })); }} />
      </div>
    </Modal>
  );
}
