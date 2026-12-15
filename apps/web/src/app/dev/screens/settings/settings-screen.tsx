'use client';

import { useState } from 'react';
import {
  Building2, CircleAlert, CircleCheck, CirclePause, DoorOpen, Globe, MapPin, Pencil, Phone, Plus, Power, Sparkles, Users,
} from 'lucide-react';
import { PLANS, planLimits, translateError, type PlanKey } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { ScreenFrame } from '@/components/dev/screen-frame';
import { PageHeader } from '@/components/shell/app-shell';
import {
  Badge, Button, Card, CardHeader, EmptyState, IconButton, IconTile, Input, Meter, Modal, Select, Skeleton, Tabs, useToast,
} from '@/components/ui';
import { BRANCHES, CENTER, type MockBranch, type MockRoom } from '@/mock/data';
import { cn } from '@/lib/cn';

type Tab = 'center' | 'branches' | 'plan';
type View = 'normal' | 'loading' | 'error' | 'limit' | 'single' | 'empty';

const PLAN_LABEL: Record<PlanKey, 'planTrial' | 'planSolo' | 'planCenter' | 'planNetwork'> = {
  trial: 'planTrial', solo: 'planSolo', center: 'planCenter', network: 'planNetwork',
};

function initialBranches(view: View): MockBranch[] {
  if (view === 'single') return [BRANCHES[0]!];
  if (view === 'empty') return [{ ...BRANCHES[0]!, rooms: [] }];
  return BRANCHES;
}

/**
 * W15 — Settings (Form + List templates), OWNER only.
 * Center details, branches with their rooms, and plan usage. Mirrors the slice 3 API:
 * names unique per center/branch, plan limits on active branches/rooms, deactivate instead of delete.
 */
export function SettingsScreen({ state, tab: tabParam }: { state?: string; tab?: string }) {
  const { t } = usePrefs();
  const view = (['loading', 'error', 'limit', 'single', 'empty'].includes(state ?? '') ? state : 'normal') as View;
  const [tab, setTab] = useState<Tab>(tabParam === 'center' || tabParam === 'plan' ? tabParam : 'branches');
  const [branches, setBranches] = useState<MockBranch[]>(() => initialBranches(view));
  const plan: PlanKey = view === 'limit' ? 'trial' : 'center';

  const panel =
    tab === 'center' ? <CenterPanel /> :
    tab === 'plan' ? <PlanPanel plan={plan} branches={branches} /> :
    <BranchesPanel view={view} plan={plan} branches={branches} setBranches={setBranches} />;

  return (
    <ScreenFrame mobileTitle={t.settings.title}>
      <PageHeader eyebrow={`${t.nav.groupManage} · ${CENTER.name}`} title={t.settings.title} />
      <Tabs
        label={t.settings.sections}
        value={tab}
        onChange={(id) => setTab(id as Tab)}
        items={[
          { id: 'center', label: t.settings.tabCenter },
          { id: 'branches', label: t.settings.tabBranches, count: branches.length },
          { id: 'plan', label: t.settings.tabPlan },
        ]}
        panel={<div className="pt-2">{panel}</div>}
      />
    </ScreenFrame>
  );
}

/* ─── Center details ───────────────────────────────────────────── */

function CenterPanel() {
  const { t, locale } = usePrefs();
  const { show } = useToast();
  const [digits, setDigits] = useState<'LATIN' | 'ARABIC_INDIC'>('LATIN');
  return (
    <Card className="max-w-3xl">
      <CardHeader icon={<Building2 />} title={t.settings.centerInfo} description={t.settings.centerInfoBody} />
      <form
        className="grid grid-cols-1 gap-5 sm:grid-cols-2"
        onSubmit={(e) => { e.preventDefault(); show({ tone: 'success', title: t.settings.saved }); }}
      >
        <Input label={t.settings.centerName} defaultValue={CENTER.name} required className="sm:col-span-2" />
        <Select
          label={t.settings.defaultLanguage}
          defaultValue={locale}
          options={[{ value: 'ar', label: t.settings.langAr }, { value: 'en', label: t.settings.langEn }]}
        />
        <Input label={t.settings.timezone} value={t.settings.timezoneValue} readOnly iconStart={<Globe />} hint={t.settings.timezoneHint} />
        <fieldset className="sm:col-span-2">
          <legend className="text-sm font-medium text-ink">{t.settings.digits}</legend>
          <p className="mt-1 text-xs text-ink2">{t.settings.digitsHint}</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {([['LATIN', t.settings.digitsLatin, '1,250'], ['ARABIC_INDIC', t.settings.digitsArabic, '١٬٢٥٠']] as const).map(([value, label, sample]) => (
              <label
                key={value}
                className={cn(
                  'relative flex cursor-pointer flex-col gap-1 rounded-xl border p-4 transition-base has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus',
                  digits === value ? 'border-accent bg-accent-soft' : 'border-line2 bg-card hover:bg-card2',
                )}
              >
                <input type="radio" name="digits" value={value} checked={digits === value} onChange={() => setDigits(value)} className="sr-only" />
                <span className="flex items-center justify-between gap-2 text-sm font-medium">
                  {label}
                  {digits === value && <CircleCheck aria-hidden className="size-4 text-accent-strong" />}
                </span>
                <bdi dir="ltr" className="display text-2xl font-semibold text-ink">{sample}</bdi>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex justify-end sm:col-span-2">
          <Button type="submit" variant="primary">{t.common.save}</Button>
        </div>
      </form>
    </Card>
  );
}

/* ─── Branches & rooms ─────────────────────────────────────────── */

type RoomDraft = { branchId: string; room?: MockRoom };

function BranchesPanel({ view, plan, branches, setBranches }: {
  view: View; plan: PlanKey; branches: MockBranch[]; setBranches: (fn: (b: MockBranch[]) => MockBranch[]) => void;
}) {
  const { t, f, num } = usePrefs();
  const { show } = useToast();
  const limits = planLimits(plan);
  const activeCount = branches.filter((b) => b.active).length;
  const atLimit = limits.maxBranches !== null && activeCount >= limits.maxBranches;
  const [branchDraft, setBranchDraft] = useState<MockBranch | 'new' | null>(null);
  const [roomDraft, setRoomDraft] = useState<RoomDraft | null>(null);
  const [confirmOff, setConfirmOff] = useState<MockBranch | null>(null);

  if (view === 'loading') {
    return <div className="grid gap-6 xl:grid-cols-2">{[0, 1].map((i) => <Skeleton key={i} className="h-80 w-full rounded-2xl" />)}</div>;
  }
  if (view === 'error') {
    return <Card><EmptyState kind="error" title={t.states.errorTitle} body={t.states.errorBody} action={<Button>{t.common.retry}</Button>} /></Card>;
  }

  const setActive = (b: MockBranch, active: boolean) => {
    setBranches((list) => list.map((x) => (x.id === b.id ? { ...x, active } : x)));
    show({ tone: active ? 'success' : 'info', title: f(active ? t.settings.activated : t.settings.deactivated, { name: b.name }) });
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{t.settings.branchesTitle}</h2>
          <p className="mt-1 text-sm text-ink2">
            {limits.maxBranches === null
              ? `${num(activeCount)} · ${t.settings.unlimited}`
              : f(t.settings.branchesUsage, { used: num(activeCount), limit: num(limits.maxBranches) })}
          </p>
        </div>
        <Button variant="primary" iconStart={<Plus className="size-4" />} disabled={atLimit} onClick={() => setBranchDraft('new')}>
          {t.settings.newBranch}
        </Button>
      </div>

      {atLimit && (
        <div role="status" className="flex flex-wrap items-start gap-3 rounded-2xl border border-warning/30 bg-warning-soft p-4">
          <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-warning" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink">{t.settings.limitTitle}</p>
            <p className="mt-0.5 text-sm text-ink2">{f(t.settings.limitBody, { limit: num(limits.maxBranches!) })}</p>
          </div>
          <Button size="sm" variant="neutral" iconStart={<Sparkles className="size-4" />}>{t.settings.upgrade}</Button>
        </div>
      )}

      {branches.length === 1 && (
        <p className="flex items-center gap-2 text-sm text-ink2"><Building2 aria-hidden className="size-4" />{t.settings.singleBranchNote}</p>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-2">
        {branches.map((b) => (
          <BranchCard
            key={b.id}
            branch={b}
            roomLimit={limits.maxRoomsPerBranch}
            canActivate={!atLimit}
            onEdit={() => setBranchDraft(b)}
            onDeactivate={() => setConfirmOff(b)}
            onActivate={() => setActive(b, true)}
            onRoom={(room) => setRoomDraft({ branchId: b.id, room })}
            onToggleRoom={(room) => setBranches((list) => list.map((x) => (x.id !== b.id ? x : { ...x, rooms: x.rooms.map((r) => (r.id === room.id ? { ...r, active: !r.active } : r)) })))}
          />
        ))}
      </div>

      <BranchModal
        draft={branchDraft}
        taken={(name, id) => branches.some((b) => b.id !== id && same(b.name, name))}
        onClose={() => setBranchDraft(null)}
        onSave={(data) => {
          setBranches((list) =>
            branchDraft === 'new'
              ? [...list, { id: `b${Date.now()}`, active: true, rooms: [], ...data }]
              : list.map((x) => (x.id === (branchDraft as MockBranch).id ? { ...x, ...data } : x)),
          );
          setBranchDraft(null);
          show({ tone: 'success', title: t.settings.branchSaved });
        }}
      />
      <RoomModal
        draft={roomDraft}
        taken={(name, id) => !!roomDraft && branches.find((b) => b.id === roomDraft.branchId)!.rooms.some((r) => r.id !== id && same(r.name, name))}
        onClose={() => setRoomDraft(null)}
        onSave={(data) => {
          const d = roomDraft!;
          setBranches((list) => list.map((x) => (x.id !== d.branchId ? x : {
            ...x,
            rooms: d.room ? x.rooms.map((r) => (r.id === d.room!.id ? { ...r, ...data } : r)) : [...x.rooms, { id: `r${Date.now()}`, active: true, ...data }],
          })));
          setRoomDraft(null);
          show({ tone: 'success', title: t.settings.roomSaved });
        }}
      />
      <Modal
        open={!!confirmOff}
        onClose={() => setConfirmOff(null)}
        size="sm"
        title={confirmOff ? f(t.settings.deactivateBranch, { name: confirmOff.name }) : ''}
        description={t.settings.deactivateBranchBody}
        footer={
          <>
            <Button onClick={() => setConfirmOff(null)}>{t.common.cancel}</Button>
            <Button variant="danger" iconStart={<Power className="size-4" />} onClick={() => { setActive(confirmOff!, false); setConfirmOff(null); }}>
              {t.settings.deactivate}
            </Button>
          </>
        }
      />
    </div>
  );
}

const same = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

function BranchCard({ branch: b, roomLimit, canActivate, onEdit, onDeactivate, onActivate, onRoom, onToggleRoom }: {
  branch: MockBranch; roomLimit: number | null; canActivate: boolean;
  onEdit: () => void; onDeactivate: () => void; onActivate: () => void;
  onRoom: (room?: MockRoom) => void; onToggleRoom: (room: MockRoom) => void;
}) {
  const { t, f, num } = usePrefs();
  const activeRooms = b.rooms.filter((r) => r.active).length;
  const roomsFull = roomLimit !== null && activeRooms >= roomLimit;
  const seats = b.rooms.filter((r) => r.active).reduce((s, r) => s + r.capacity, 0);
  return (
    <Card padded={false} className={cn('overflow-hidden', !b.active && 'bg-card2 shadow-none')}>
      <div className="flex items-start gap-4 p-5 sm:p-6">
        <IconTile tone={b.active ? 'accent' : 'neutral'}><Building2 /></IconTile>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-md font-semibold">{b.name}</h3>
            {b.active
              ? <Badge size="sm" tone="success" icon={<CircleCheck aria-hidden />}>{t.settings.active}</Badge>
              : <Badge size="sm" icon={<CirclePause aria-hidden />}>{t.settings.inactive}</Badge>}
          </div>
          <p className="mt-1.5 flex items-start gap-1.5 text-sm text-ink2"><MapPin aria-hidden className="mt-0.5 size-4 shrink-0" />{b.address}</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-ink2"><Phone aria-hidden className="size-4 shrink-0" /><span dir="ltr" className="tabular [unicode-bidi:plaintext]">{b.phone}</span></p>
        </div>
        <div className="flex shrink-0 gap-1">
          <IconButton size="sm" label={f(t.settings.actionsFor, { action: t.settings.editBranch, name: b.name })} icon={<Pencil className="size-4" />} onClick={onEdit} />
          {b.active && <IconButton size="sm" label={f(t.settings.actionsFor, { action: t.settings.deactivate, name: b.name })} icon={<Power className="size-4" />} onClick={onDeactivate} />}
        </div>
      </div>

      {b.active ? (
        <div className="border-t border-line">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 pb-1 pt-4 sm:px-6">
            <h4 className="eyebrow">{t.settings.rooms}</h4>
            <p className="text-xs text-ink2">
              {roomLimit === null ? num(activeRooms) : f(t.settings.roomsUsage, { used: num(activeRooms), limit: num(roomLimit) })}
              {' · '}{f(t.settings.seats, { count: num(seats) })}
            </p>
          </div>
          {b.rooms.length === 0 ? (
            <EmptyState kind="calendar" className="px-6 py-6" title={t.settings.noRoomsTitle} body={t.settings.noRoomsBody}
              action={<Button variant="primary" size="sm" iconStart={<Plus className="size-4" />} onClick={() => onRoom()}>{t.settings.newRoom}</Button>} />
          ) : (
            <>
              <ul className="px-2 sm:px-3">
                {b.rooms.map((r) => (
                  <li key={r.id} className={cn('flex items-center gap-3 rounded-md px-3 py-2.5 transition-base hover:bg-card2', !r.active && 'text-ink2')}>
                    <DoorOpen aria-hidden className={cn('size-4 shrink-0', r.active ? 'text-accent' : 'text-ink2')} />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{r.name}</span>
                    {!r.active && <Badge size="sm" icon={<CirclePause aria-hidden />}>{t.settings.inactive}</Badge>}
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs text-ink2"><Users aria-hidden className="size-3.5" />{f(t.settings.seats, { count: num(r.capacity) })}</span>
                    <IconButton size="sm" label={f(t.settings.actionsFor, { action: t.settings.editRoom, name: r.name })} icon={<Pencil className="size-4" />} onClick={() => onRoom(r)} />
                    <IconButton
                      size="sm"
                      label={f(t.settings.actionsFor, { action: r.active ? t.settings.deactivate : t.settings.activate, name: r.name })}
                      icon={<Power className={cn('size-4', !r.active && 'text-success')} />}
                      disabled={!r.active && roomsFull}
                      onClick={() => onToggleRoom(r)}
                    />
                  </li>
                ))}
              </ul>
              <div className="px-3 pb-3 pt-1 sm:px-4">
                <Button variant="ghost" size="sm" iconStart={<Plus className="size-4" />} disabled={roomsFull} onClick={() => onRoom()}>{t.settings.newRoom}</Button>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4 sm:px-6">
          <p className="text-sm text-ink2">{f(t.settings.hiddenRooms, { count: num(b.rooms.length) })}</p>
          <Button size="sm" iconStart={<Power className="size-4 text-success" />} disabled={!canActivate} onClick={onActivate}>{t.settings.activate}</Button>
        </div>
      )}
    </Card>
  );
}

function BranchModal({ draft, taken, onClose, onSave }: {
  draft: MockBranch | 'new' | null; taken: (name: string, id?: string) => boolean; onClose: () => void;
  onSave: (d: { name: string; address: string; phone: string }) => void;
}) {
  const { t, locale } = usePrefs();
  const editing = draft && draft !== 'new' ? draft : null;
  const [error, setError] = useState<string>();
  return (
    <Modal
      open={!!draft}
      onClose={() => { setError(undefined); onClose(); }}
      title={editing ? t.settings.editBranch : t.settings.newBranch}
    >
      <form
        id="branch-form"
        key={editing?.id ?? String(!!draft)}
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const data = Object.fromEntries(new FormData(e.currentTarget)) as { name: string; address: string; phone: string };
          if (!data.name.trim()) return setError(t.settings.nameRequired);
          if (taken(data.name, editing?.id)) return setError(translateError('NAME_TAKEN', locale));
          setError(undefined);
          onSave(data);
        }}
      >
        <Input name="name" label={t.settings.branchName} defaultValue={editing?.name} required error={error} autoFocus />
        <Input name="address" label={t.settings.address} defaultValue={editing?.address} iconStart={<MapPin />} optionalLabel={t.common.optional} />
        <Input name="phone" label={t.settings.branchPhone} defaultValue={editing?.phone} iconStart={<Phone />} hint={t.settings.branchPhoneHint} inputMode="tel" ltr optionalLabel={t.common.optional} />
        <div className="flex justify-end gap-2 pt-2">
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button type="submit" variant="primary">{t.common.save}</Button>
        </div>
      </form>
    </Modal>
  );
}

function RoomModal({ draft, taken, onClose, onSave }: {
  draft: RoomDraft | null; taken: (name: string, id?: string) => boolean; onClose: () => void;
  onSave: (d: { name: string; capacity: number }) => void;
}) {
  const { t, locale } = usePrefs();
  const [errors, setErrors] = useState<{ name?: string; capacity?: string }>({});
  const room = draft?.room;
  const branch = BRANCHES.find((b) => b.id === draft?.branchId);
  return (
    <Modal
      open={!!draft}
      onClose={() => { setErrors({}); onClose(); }}
      size="sm"
      title={room ? t.settings.editRoom : t.settings.newRoom}
      description={branch?.name}
    >
      <form
        key={room?.id ?? String(!!draft)}
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const name = String(fd.get('name') ?? '');
          const capacity = Number(fd.get('capacity'));
          const next = {
            name: !name.trim() ? t.settings.nameRequired : taken(name, room?.id) ? translateError('NAME_TAKEN', locale) : undefined,
            capacity: Number.isInteger(capacity) && capacity >= 1 && capacity <= 1000 ? undefined : t.settings.capacityInvalid,
          };
          setErrors(next);
          if (!next.name && !next.capacity) onSave({ name: name.trim(), capacity });
        }}
      >
        <Input name="name" label={t.settings.roomName} placeholder={t.settings.roomNamePlaceholder} defaultValue={room?.name} required error={errors.name} autoFocus />
        <Input name="capacity" label={t.settings.capacity} defaultValue={room?.capacity} required inputMode="numeric" ltr iconStart={<Users />} hint={t.settings.capacityHint} error={errors.capacity} />
        <div className="flex justify-end gap-2 pt-2">
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button type="submit" variant="primary">{t.common.save}</Button>
        </div>
      </form>
    </Modal>
  );
}

/* ─── Plan usage ───────────────────────────────────────────────── */

function PlanPanel({ plan, branches }: { plan: PlanKey; branches: MockBranch[] }) {
  const { t, f, num } = usePrefs();
  const limits = PLANS[plan];
  const active = branches.filter((b) => b.active);
  const rows = [
    { label: t.settings.branchesMeter, used: active.length, limit: limits.maxBranches },
    ...active.map((b) => ({ label: f(t.settings.roomsMeter, { branch: b.name }), used: b.rooms.filter((r) => r.active).length, limit: limits.maxRoomsPerBranch })),
  ];
  return (
    <div className="grid max-w-4xl gap-6 lg:grid-cols-5">
      <div data-theme="dark" className="surface-navy relative isolate overflow-hidden rounded-2xl p-6 lg:col-span-2">
        <span aria-hidden className="pointer-events-none absolute -end-10 -top-10 -z-10 size-40 rounded-full bg-[radial-gradient(circle,var(--glow-accent),transparent_70%)]" />
        <p className="text-sm text-ink2">{t.settings.planTitle}</p>
        <p className="display mt-2 text-3xl font-semibold text-ink">{t.settings[PLAN_LABEL[plan]]}</p>
        <p className="mt-4 text-sm text-ink2">{t.settings.planNote}</p>
        <Button variant="primary" className="mt-6" iconStart={<Sparkles className="size-4" />}>{t.settings.upgrade}</Button>
      </div>
      <Card className="lg:col-span-3">
        <CardHeader title={t.settings.usage} />
        <ul className="flex flex-col gap-5">
          {rows.map((r) => {
            const full = r.limit !== null && r.used >= r.limit;
            return (
              <li key={r.label}>
                <div className="mb-2 flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate font-medium">{r.label}</span>
                  <span className={cn('tabular inline-flex shrink-0 items-center gap-1', full ? 'font-semibold text-warning' : 'text-ink2')}>
                    {full && <CircleAlert aria-hidden className="size-3.5" />}
                    {r.limit === null ? `${num(r.used)} · ${t.settings.unlimited}` : `${num(r.used)} ${t.common.of} ${num(r.limit)}`}
                  </span>
                </div>
                <Meter
                  label={r.label}
                  parts={[
                    { value: r.used, className: full ? 'bg-warning' : 'bg-accent', label: num(r.used) },
                    { value: r.limit === null ? 0 : Math.max(0, r.limit - r.used), className: 'bg-line', label: r.limit === null ? t.settings.unlimited : num(r.limit) },
                  ]}
                />
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
