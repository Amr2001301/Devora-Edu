'use client';

import { useState, type ReactNode } from 'react';
import { ArrowRight, Mail, Plus, Printer, Search, Trash2, Wallet } from 'lucide-react';
import { usePrefs } from '@/components/providers';
import { DevToolbar } from '@/components/dev/dev-toolbar';
import { Logo, LogoMark } from '@/components/brand/logo';
import {
  AttendanceStatus, Avatar, Badge, Button, Card, CardHeader, Checkbox, DatePicker, EmptyState, IconButton,
  Input, Kbd, Modal, Select, Skeleton, Table, Tabs, useToast, type Column, type SortState,
} from '@/components/ui';
import { STUDENTS, type MockStudent } from '@/mock/data';

function Section({ id, title, children, note }: { id: string; title: string; children: ReactNode; note?: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="min-w-0 scroll-mt-24">
      <h2 id={`${id}-h`} className="text-xl font-semibold text-ink">{title}</h2>
      {note && <p className="mt-1 text-sm text-ink2">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid items-center gap-3 border-t border-line py-4 first:border-t-0 md:grid-cols-[140px_1fr]">
      <p className="text-sm text-ink2">{label}</p>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}

const TEXT = { '2xl': 'text-2xl font-semibold', xl: 'text-xl font-semibold', lg: 'text-lg', md: 'text-md', sm: 'text-sm', xs: 'text-xs' } as const;
const RADII = { xs: 'rounded-xs', sm: 'rounded-sm', md: 'rounded-md', lg: 'rounded-lg', xl: 'rounded-xl', '2xl': 'rounded-2xl', '3xl': 'rounded-3xl' } as const;

const SWATCHES = [
  ['bg', 'خلفية الصفحة', 'Page background'], ['bg2', 'خلفية ثانوية', 'Secondary background'], ['card', 'الكروت', 'Cards'],
  ['card2', 'مناطق', 'Areas'], ['line2', 'حدود', 'Borders'], ['ink', 'نص أساسي', 'Primary text'], ['ink2', 'نص ثانوي', 'Secondary text'],
  ['ink3', 'زخرفي/معطّل فقط', 'Decorative/disabled only'], ['brand', 'روابط وfocus', 'Links & focus'], ['accent', 'تمييز Edu', 'Edu accent'],
  ['accent-strong', 'زر رئيسي/نص', 'Primary button/text'], ['gold', 'تمييز دافي', 'Warm highlight'], ['btn', 'زر Devora', 'Devora button'],
  ['success', 'نجاح', 'Success'], ['warning', 'تحذير', 'Warning'], ['danger', 'خطأ', 'Error'], ['info', 'معلومة', 'Info'],
  ['logo-tile', 'خلفية اللوجو', 'Logo tile'],
] as const;

export function StyleGuide() {
  const { t, locale, money } = usePrefs();
  const { show } = useToast();
  const [tab, setTab] = useState('all');
  const [date, setDate] = useState<string | null>('2026-12-15');
  const [modal, setModal] = useState<null | 'dialog' | 'sheet' | 'danger'>(null);
  const [sort, setSort] = useState<SortState>({ key: 'name', dir: 'asc' });
  const [density, setDensity] = useState<'comfortable' | 'compact'>('comfortable');

  const rows = [...STUDENTS.slice(0, 6)].sort((a, b) => {
    if (!sort) return 0;
    const v = sort.key === 'balance' ? a.balance - b.balance : a.name.localeCompare(b.name, 'ar');
    return sort.dir === 'asc' ? v : -v;
  });
  const columns: Column<MockStudent>[] = [
    { key: 'name', header: t.students.name, sortable: true, cell: (s) => (
      <span className="flex items-center gap-3"><Avatar name={s.name} size="sm" /><span className="max-w-64 truncate font-medium">{s.name}</span></span>
    ) },
    { key: 'code', header: t.students.code, cell: (s) => <span className="tabular" dir="ltr">{s.code}</span> },
    { key: 'grade', header: t.students.grade, hideBelow: 'md', cell: (s) => s.grade[locale] },
    { key: 'att', header: t.nav.attendance, cell: (s) => <AttendanceStatus state={s.attendance} size="sm" /> },
    { key: 'balance', header: t.students.balance, numeric: true, sortable: true, cell: (s) => (s.balance ? <span className="text-danger">{money(s.balance)}</span> : <span className="text-ink2">—</span>) },
  ];

  const nav = ['colors', 'type', 'buttons', 'inputs', 'cards', 'table', 'badges', 'tabs', 'overlays', 'feedback', 'brand'];

  return (
    <>
      <DevToolbar />
      <div className="page-wash"><div className="mx-auto max-w-content px-4 py-10 sm:px-6 lg:px-10">
        <header className="mb-10">
          <p className="eyebrow">Devora Edu · Design system</p>
          <h1 className="display mt-2 text-2xl font-semibold sm:text-3xl">{t.dev.styleguide}</h1>
          <p className="mt-2 max-w-2xl text-ink2">
            {locale === 'ar'
              ? 'كل المكوّنات بكل حالاتها، مبنية على tokens هوية Devora. غيّر اللغة والمظهر من فوق لمراجعة كل التركيبات.'
              : 'Every component in every state, built on the Devora identity tokens. Switch language and theme above to review all combinations.'}
          </p>
          <nav className="mt-4 flex flex-wrap gap-2" aria-label="sections">
            {nav.map((n) => <a key={n} href={`#${n}`} className="rounded-full border border-line px-3 py-1 text-sm text-ink2 hover:text-ink">{n}</a>)}
          </nav>
        </header>

        <div className="flex flex-col gap-14">
          <Section id="colors" title={locale === 'ar' ? 'الألوان' : 'Colors'} note={locale === 'ar' ? 'قيم Devora بدون تغيير + لون Edu الزمردي. ink3 للزخرفة والمعطّل بس (تباينه أقل من AA).' : 'Devora values unchanged + the Edu emerald. ink3 is decorative/disabled only (below AA).'}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {SWATCHES.map(([name, useAr, useEn]) => (
                <div key={name} className="overflow-hidden rounded-lg border border-line bg-card">
                  <div className="h-16 border-b border-line" style={{ background: `var(--${name})` }} />
                  <div className="p-3">
                    <p className="text-sm font-medium"><bdi dir="ltr">--{name}</bdi></p>
                    <p className="text-xs text-ink2">{locale === 'ar' ? useAr : useEn}</p>
                  </div>
                </div>
              ))}
            </div>
          </Section>

          <Section id="type" title={locale === 'ar' ? 'الخطوط والمقاسات' : 'Typography & scales'}>
            <Card>
              {(['2xl', 'xl', 'lg', 'md', 'sm', 'xs'] as const).map((s) => (
                <div key={s} className="flex items-baseline gap-6 border-t border-line py-3 first:border-t-0">
                  <span className="w-16 shrink-0 text-xs text-ink2" dir="ltr">{s}</span>
                  <p className={TEXT[s]}>
                    {locale === 'ar' ? 'تم تسجيل الحضور — 1,250 ج.م' : 'Attendance saved — 1,250 EGP'}
                  </p>
                </div>
              ))}
              <div className="mt-4 flex flex-wrap items-end gap-4 border-t border-line pt-4">
                {[1, 2, 3, 4, 6, 8, 10, 14].map((n) => (
                  <div key={n} className="text-center">
                    <div className="bg-accent-soft" style={{ width: `var(--space-${n})`, height: `var(--space-${n})` }} />
                    <p className="mt-1 text-xs text-ink2">{n * 4}</p>
                  </div>
                ))}
                {(['xs', 'sm', 'md', 'lg', 'xl', '2xl', '3xl'] as const).map((r) => (
                  <div key={r} className="text-center">
                    <div className={`size-12 border border-line2 bg-card2 ${RADII[r]}`} />
                    <p className="mt-1 text-xs text-ink2"><bdi dir="ltr">{r}</bdi></p>
                  </div>
                ))}
              </div>
            </Card>
          </Section>

          <Section id="buttons" title={locale === 'ar' ? 'الأزرار' : 'Buttons'} note={locale === 'ar' ? 'زر رئيسي واحد بس في كل شاشة (أخضر). الأفعال المدمّرة بلون الخطأ وبتأكيد.' : 'Only one primary (emerald) button per screen. Destructive actions use danger and confirm.'}>
            <Card>
              {(['primary', 'neutral', 'secondary', 'ghost', 'danger'] as const).map((v) => (
                <Row key={v} label={v}>
                  <Button variant={v} iconStart={v === 'danger' ? <Trash2 className="size-4" /> : v === 'primary' ? <Wallet className="size-4" /> : undefined}>
                    {v === 'danger' ? t.money.void : v === 'primary' ? t.money.collect : t.common.save}
                  </Button>
                  <Button variant={v} forceState="hover">hover</Button>
                  <Button variant={v} forceState="focus">focus</Button>
                  <Button variant={v} disabled>disabled</Button>
                  <Button variant={v} loading>{t.common.loading}</Button>
                </Row>
              ))}
              <Row label="sizes">
                <Button variant="primary" size="sm">sm 36</Button>
                <Button variant="primary">md 42</Button>
                <Button variant="primary" size="lg">lg 52</Button>
                <Button variant="secondary" iconEnd={<ArrowRight className="flip-rtl size-4" />}>{t.common.next}</Button>
              </Row>
              <Row label="icon">
                <IconButton label={t.common.print} icon={<Printer className="size-5" />} />
                <IconButton label={t.common.add} variant="secondary" icon={<Plus className="size-5" />} />
                <IconButton label={t.common.print} forceState="focus" icon={<Printer className="size-5" />} />
                <IconButton label={t.common.print} disabled icon={<Printer className="size-5" />} />
                <IconButton label={t.common.print} loading icon={<Printer className="size-5" />} />
              </Row>
            </Card>
          </Section>

          <Section id="inputs" title={locale === 'ar' ? 'الحقول' : 'Form fields'}>
            <Card className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
              <Input label={t.students.name} placeholder="مثال: يوسف محمود" required />
              <Input label={t.students.phone} placeholder="01xxxxxxxxx" ltr inputMode="tel" hint={locale === 'ar' ? 'رقم ولي الأمر للإشعارات' : "Parent's number for notifications"} />
              <Input label={t.common.search} iconStart={<Search />} placeholder={t.students.searchPlaceholder} />
              <Input label="hover" forceState="hover" defaultValue="مريم السيد" />
              <Input label="focus" forceState="focus" defaultValue="مريم السيد" />
              <Input label={t.money.amount} error={locale === 'ar' ? 'المبلغ أكبر من المستحق (700 ج.م). اكتب مبلغ أقل.' : 'Amount exceeds the due (700 EGP). Enter a smaller amount.'} defaultValue="1,200" ltr />
              <Input label="disabled" disabled defaultValue="M-1040" ltr />
              <Input label={t.common.optional} optionalLabel={t.common.optional} placeholder="…" iconStart={<Mail />} />
              <Select label={t.students.grade} placeholder={locale === 'ar' ? 'اختار المرحلة' : 'Select grade'} options={[{ value: '12', label: 'الثالث الثانوي' }, { value: '11', label: 'الثاني الثانوي' }]} />
              <Select label="error" error={locale === 'ar' ? 'اختار مجموعة.' : 'Choose a group.'} options={[{ value: '1', label: 'فيزياء 3ث' }]} placeholder="—" />
              <Select label="disabled" disabled options={[{ value: '1', label: t.money.cash }]} />
              <DatePicker label={locale === 'ar' ? 'تاريخ الدفع' : 'Payment date'} value={date} onChange={setDate} />
              <DatePicker label="focus" value={null} onChange={() => {}} forceState="focus" />
              <DatePicker label="error" value={null} onChange={() => {}} error={locale === 'ar' ? 'اختار تاريخ البداية.' : 'Pick a start date.'} />
              <div className="flex flex-col gap-3">
                <Checkbox label={locale === 'ar' ? 'ولي الأمر موافق على تسجيل البيانات' : 'Parent consents to data processing'} defaultChecked />
                <Checkbox label="disabled" disabled />
              </div>
            </Card>
          </Section>

          <Section id="cards" title={locale === 'ar' ? 'الكروت' : 'Cards'}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Card>
                <CardHeader title={t.today.collectedToday} description={locale === 'ar' ? 'فرع مدينة نصر' : 'Nasr City branch'} />
                <p className="tabular text-2xl font-semibold">{money(1845000)}</p>
              </Card>
              <Card>
                <CardHeader title={t.today.next} action={<Badge tone="accent">{t.today.upcoming}</Badge>} />
                <p className="text-sm text-ink2">{locale === 'ar' ? 'فيزياء 3ث — قاعة 2' : 'Physics G12 — Room 2'}</p>
              </Card>
              <Card className="bg-card2">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="mt-3 h-8 w-3/4" />
                <Skeleton className="mt-3 h-3 w-full" />
              </Card>
            </div>
          </Section>

          <Section id="table" title={locale === 'ar' ? 'الجداول' : 'Tables'}>
            <div className="mb-3 flex gap-2">
              <Button size="sm" variant={density === 'comfortable' ? 'neutral' : 'secondary'} onClick={() => setDensity('comfortable')}>comfortable</Button>
              <Button size="sm" variant={density === 'compact' ? 'neutral' : 'secondary'} onClick={() => setDensity('compact')}>compact</Button>
            </div>
            <Table caption={t.students.title} columns={columns} rows={rows} rowKey={(r) => r.id} sort={sort} onSort={setSort} density={density} />
            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <Table caption="loading" columns={columns.slice(0, 3)} rows={[]} rowKey={(r) => r.id} loading />
              <Table caption="empty" columns={columns.slice(0, 3)} rows={[]} rowKey={(r) => r.id} empty={<EmptyState kind="search" title={t.students.noMatchTitle} body={t.students.noMatchBody} />} />
            </div>
          </Section>

          <Section id="badges" title={locale === 'ar' ? 'الحالات والشارات' : 'Status & badges'} note={locale === 'ar' ? 'الحالة دايمًا أيقونة + نص + لون.' : 'Status is always icon + text + color.'}>
            <Card>
              <Row label={t.nav.attendance}>
                {(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED', 'UNMARKED'] as const).map((s) => <AttendanceStatus key={s} state={s} />)}
              </Row>
              <Row label="tones">
                {(['neutral', 'accent', 'success', 'warning', 'danger', 'info'] as const).map((tone) => <Badge key={tone} tone={tone}>{tone}</Badge>)}
                <Badge tone="danger" size="sm">{t.money.voided}</Badge>
              </Row>
              <Row label="avatar">
                <Avatar name="يوسف محمود" size="sm" /><Avatar name="مريم السيد" /><Avatar name="Karim Adel" size="lg" /><Avatar name="عبد الرحمن الشرقاوي" />
              </Row>
              <Row label="kbd"><Kbd>Ctrl</Kbd><Kbd>K</Kbd><Kbd>ح</Kbd><Kbd>غ</Kbd></Row>
            </Card>
          </Section>

          <Section id="tabs" title={locale === 'ar' ? 'التبويبات' : 'Tabs'} note={locale === 'ar' ? 'الأسهم بتمشي مع اتجاه القراءة.' : 'Arrow keys follow reading direction.'}>
            <Tabs
              label={t.students.title}
              value={tab}
              onChange={setTab}
              items={[
                { id: 'all', label: t.common.all, count: 40 },
                { id: 'overdue', label: t.money.overdue, count: 9 },
                { id: 'inactive', label: t.students.inactive, count: 3 },
                { id: 'disabled', label: 'disabled', disabled: true },
              ]}
              panel={<p className="text-sm text-ink2">{tab}</p>}
            />
          </Section>

          <Section id="overlays" title={locale === 'ar' ? 'النوافذ' : 'Modal & sheet'}>
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => setModal('dialog')}>Modal</Button>
              <Button onClick={() => setModal('sheet')}>Sheet</Button>
              <Button variant="danger" iconStart={<Trash2 className="size-4" />} onClick={() => setModal('danger')}>{t.money.void}</Button>
            </div>
            <Modal open={modal === 'dialog'} onClose={() => setModal(null)} title={t.money.collectPayment} description="مريم السيد — M-1047"
              footer={<><Button onClick={() => setModal(null)}>{t.common.cancel}</Button><Button variant="primary" onClick={() => setModal(null)}>{t.money.confirmCollect}</Button></>}>
              <Input label={t.money.amount} defaultValue="350" ltr />
            </Modal>
            <Modal variant="sheet" open={modal === 'sheet'} onClose={() => setModal(null)} title={t.today.quickActions}>
              <div className="grid gap-2 pb-2">
                <Button block size="lg" variant="primary">{t.today.takeAttendance}</Button>
                <Button block size="lg">{t.money.collect}</Button>
              </div>
            </Modal>
            <Modal open={modal === 'danger'} onClose={() => setModal(null)} size="sm" title={`${t.money.void} 1047-ن`} description={t.money.voidConfirm}
              footer={<><Button onClick={() => setModal(null)}>{t.common.cancel}</Button><Button variant="danger" onClick={() => setModal(null)}>{t.money.void}</Button></>}>
              <Input label={t.money.voidReason} required placeholder={locale === 'ar' ? 'مثال: المبلغ اتسجل مرتين' : 'e.g. recorded twice'} />
            </Modal>
          </Section>

          <Section id="feedback" title={locale === 'ar' ? 'الرسايل والحالات الفاضية' : 'Feedback & empty states'}>
            <div className="mb-6 flex flex-wrap gap-3">
              <Button onClick={() => show({ title: t.attendance.saved, body: t.attendance.summary.replace('{present}', '31').replace('{absent}', '4').replace('{late}', '2'), action: { label: t.common.undo, onAction: () => {} } })}>Toast + undo</Button>
              <Button onClick={() => show({ tone: 'error', title: t.states.errorTitle, body: t.states.errorBody })}>Toast error</Button>
              <Button onClick={() => show({ tone: 'warning', title: t.attendance.syncing, body: t.attendance.offline })}>Toast offline</Button>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              <Card padded={false}><EmptyState kind="students" title={t.students.emptyTitle} body={t.students.emptyBody} action={<Button variant="primary" iconStart={<Plus className="size-4" />}>{t.students.new}</Button>} /></Card>
              <Card padded={false}><EmptyState kind="calendar" title={t.today.noSessionsTitle} body={t.today.noSessionsBody} action={<Button>{t.today.openSchedule}</Button>} /></Card>
              <Card padded={false}><EmptyState kind="money" title={t.money.noDue} /></Card>
              <Card padded={false}><EmptyState kind="error" title={t.states.errorTitle} body={t.states.errorBody} action={<Button>{t.common.retry}</Button>} /></Card>
            </div>
          </Section>

          <Section id="brand" title={locale === 'ar' ? 'الهوية' : 'Brand'} note={locale === 'ar' ? 'بلورة Devora الشفافة جوه مربع كحلي (30×30، radius 8). المربع فاضي لحد ما يوصل crystal.png.' : 'Transparent Devora crystal inside a navy tile (30×30, radius 8). Tile is empty until crystal.png arrives.'}>
            <Card className="flex flex-wrap items-center gap-8">
              <Logo />
              <LogoMark size={30} />
              <LogoMark size={64} />
              <LogoMark size={120} />
            </Card>
          </Section>
        </div>
      </div></div>
    </>
  );
}
