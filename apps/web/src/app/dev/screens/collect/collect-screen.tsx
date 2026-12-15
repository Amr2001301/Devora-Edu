'use client';

import { useMemo, useState } from 'react';
import { CircleAlert, Printer, Receipt, Search, Send, Wallet } from 'lucide-react';
import { usePrefs } from '@/components/providers';
import { ScreenFrame, parseState } from '@/components/dev/screen-frame';
import { PageHeader } from '@/components/shell/app-shell';
import { Avatar, Badge, Button, Card, CardHeader, Checkbox, EmptyState, Input, Modal, Select, useToast } from '@/components/ui';
import { CENTER } from '@/mock/data';
import { DUE_ITEMS, STUDENTS } from '@/mock/data';
import { cn } from '@/lib/cn';

/**
 * W6 — collect a payment (Form template). Target: ≤ 20 s / 4 clicks:
 * find student → oldest dues pre-selected → confirm → receipt.
 */
export function CollectScreen({ state }: { state?: string }) {
  const { t, locale, money, date } = usePrefs();
  const { show } = useToast();
  const view = parseState(state);
  const student = STUDENTS[4]!;
  const items = view === 'empty' ? [] : DUE_ITEMS;
  const [selected, setSelected] = useState<Set<string>>(() => new Set(items.filter((i) => i.overdue).map((i) => i.id)));
  const total = useMemo(() => items.filter((i) => selected.has(i.id)).reduce((s, i) => s + i.amount, 0), [items, selected]);
  const [amount, setAmount] = useState<string>('');
  const paid = amount === '' ? total : Math.round(Number(amount.replace(/,/g, '')) * 100);
  const tooMuch = paid > total;
  const [confirm, setConfirm] = useState(false);

  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  return (
    <ScreenFrame mobileTitle={t.money.collectPayment}>
      <PageHeader eyebrow={`${t.nav.finance} · ${CENTER.branches[0]!.name}`} title={t.money.collectPayment} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="flex flex-col gap-6 lg:col-span-8">
          <Card>
            <Input label={t.students.title} iconStart={<Search />} placeholder={t.students.searchPlaceholder} defaultValue={student.code} ltr />
            <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-line bg-card2 p-4">
              <Avatar name={student.name} size="lg" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-semibold">{student.name}</p>
                <p className="text-sm text-ink2"><span dir="ltr" className="tabular">{student.code}</span> · {student.grade[locale]}</p>
                <p className="text-sm text-ink2">{student.parentName} · <span dir="ltr" className="tabular">{student.parentPhone}</span></p>
              </div>
              {student.balance > 0 && <Badge tone="danger" icon={<CircleAlert aria-hidden />}>{t.money.overdue} · <span className="tabular">{money(student.balance)}</span></Badge>}
            </div>
          </Card>

          <Card>
            <CardHeader icon={<Wallet />} title={t.money.due} description={locale === 'ar' ? 'الأقدم متحدد تلقائيًا' : 'Oldest items are pre-selected'} />
            {items.length === 0 ? (
              <EmptyState kind="money" className="py-6" title={t.money.noDue} />
            ) : (
              <ul className="flex flex-col divide-y divide-line">
                {items.map((i) => (
                  <li key={i.id} className={cn('flex items-center gap-3 py-3.5', selected.has(i.id) && 'text-ink')}>
                    <Checkbox label={i.label[locale]} hideLabel checked={selected.has(i.id)} onChange={() => toggle(i.id)} />
                    <span className="min-w-0 flex-1 text-sm font-medium">{i.label[locale]}</span>
                    {i.overdue && <Badge size="sm" tone="danger" icon={<CircleAlert aria-hidden />}>{t.money.overdue}</Badge>}
                    <span className="tabular w-28 text-end text-sm font-medium">{money(i.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <Card className="h-fit lg:sticky lg:top-24 lg:col-span-4">
          <CardHeader icon={<Receipt />} title={t.money.receipt} description={<>{date(new Date('2026-12-15T12:00:00Z'))} · <span dir="ltr" className="tabular">NSR-2026-01047</span></>} />
          <div className="flex flex-col gap-4">
            <Input
              label={t.money.amount}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={(total / 100).toLocaleString('en-US')}
              inputMode="decimal"
              ltr
              hint={locale === 'ar' ? 'سيبه فاضي لو هيدفع المستحق كله' : 'Leave empty to pay the full selection'}
              error={tooMuch ? (locale === 'ar' ? `المبلغ أكبر من المستحق (${money(total)}). اكتب مبلغ أقل.` : `Amount exceeds the due (${money(total)}). Enter a smaller amount.`) : undefined}
            />
            <Select label={t.money.method} options={[{ value: 'cash', label: t.money.cash }]} defaultValue="cash" />
            {/* Totals on a navy surface (both themes): the number the cashier says out loud. */}
            <dl data-theme="dark" className="surface-hero relative isolate overflow-hidden rounded-xl p-5 text-sm">
              <div className="flex justify-between"><dt className="text-ink2">{t.money.total}</dt><dd className="tabular text-ink">{money(total)}</dd></div>
              <div className="mt-2 flex justify-between"><dt className="text-ink2">{t.money.remaining}</dt><dd className="tabular text-ink">{money(Math.max(0, total - paid))}</dd></div>
              <div className="mt-4 border-t border-dashed border-line2 pt-4">
                <dt className="eyebrow">{t.money.paid}</dt>
                <dd className="display tabular mt-1 text-3xl font-semibold text-ink">{money(tooMuch ? 0 : paid)}</dd>
              </div>
            </dl>
            <Button variant="primary" size="lg" block iconStart={<Wallet className="size-5" />} disabled={total === 0 || tooMuch || paid <= 0} onClick={() => setConfirm(true)}>
              {t.money.confirmCollect}
            </Button>
          </div>
        </Card>
      </div>

      {/* Financial action: explicit confirmation with a receipt preview. */}
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title={t.money.confirmCollect}
        description={`${student.name} · ${money(paid)}`}
        footer={<>
          <Button onClick={() => setConfirm(false)}>{t.common.cancel}</Button>
          <Button variant="primary" iconStart={<Receipt className="size-4" />} onClick={() => { setConfirm(false); show({ title: t.money.collected, body: `${t.money.receiptNo} NSR-2026-01047` }); }}>
            {t.common.confirm}
          </Button>
        </>}
      >
        <div className="rounded-lg border border-dashed border-line2 bg-card2 p-4 text-sm">
          <div className="flex justify-between"><span className="text-ink2">{t.money.receiptNo}</span><span className="tabular" dir="ltr">NSR-2026-01047</span></div>
          {items.filter((i) => selected.has(i.id)).map((i) => (
            <div key={i.id} className="mt-2 flex justify-between"><span>{i.label[locale]}</span><span className="tabular">{money(i.amount)}</span></div>
          ))}
          <div className="mt-3 flex justify-between border-t border-line pt-3 font-semibold"><span>{t.money.paid}</span><span className="tabular">{money(paid)}</span></div>
        </div>
        <div className="mt-3 flex gap-2 text-sm text-ink2">
          <Printer aria-hidden className="size-4" /><Send aria-hidden className="size-4" />
          <span>{locale === 'ar' ? 'هيتطبع ويتبعت لولي الأمر' : 'Will be printed and sent to the parent'}</span>
        </div>
      </Modal>
    </ScreenFrame>
  );
}
