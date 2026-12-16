'use client';

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  Armchair, BellRing, Building2, CircleAlert, CircleCheck, CirclePause, DoorOpen, Globe, MapPin, Pencil, Phone, Plus, Power, Sparkles, Users,
} from 'lucide-react';
import { ABSENCE_DELAY_MAX, planLimits, translateError, type ErrorCode, type PlanLimits } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import {
  Badge, Button, EmptyState, IconButton, Input, KpiCard, Meter, Modal, Skeleton, Tabs, useToast,
} from '@/components/ui';
import { cn } from '@/lib/cn';
import type {
  ActionResult, BranchInput, CenterInput, RoomInput, SettingsActions, SettingsBranch, SettingsCenter, SettingsRoom, SettingsTab, TeamData,
} from './types';
import { TeamPanel } from './team-panel';

const PLAN_LABEL: Record<string, 'planTrial' | 'planSolo' | 'planCenter' | 'planNetwork'> = {
  trial: 'planTrial', solo: 'planSolo', center: 'planCenter', network: 'planNetwork',
};

export interface SettingsViewProps {
  center: SettingsCenter | null;
  branches: SettingsBranch[];
  actions: SettingsActions;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  initialTab?: SettingsTab;
  /** Team tab data; the tab is hidden when absent. */
  team?: TeamData;
}

/**
 * W15 — Settings. Enterprise layout: underline section tabs; each section is a two-column row
 * (explanation on the start side, controls on the end side); branches are master–detail.
 * Pure view: data in, actions out. Used by the wireframe (mock) and the real page (API).
 */
export function SettingsView({ center, branches, actions, loading, error, onRetry, initialTab = 'general', team }: SettingsViewProps) {
  const { t } = usePrefs();
  const [tab, setTab] = useState<SettingsTab>(initialTab === 'team' && !team ? 'general' : initialTab);
  const limits = planLimits(center?.plan ?? 'solo');

  let panel: ReactNode;
  if (error) {
    panel = <div className="surface rounded-2xl p-6"><EmptyState kind="error" title={t.states.errorTitle} body={t.states.errorBody} action={onRetry && <Button onClick={onRetry}>{t.common.retry}</Button>} /></div>;
  } else if (loading || !center) {
    panel = <SettingsSkeleton />;
  } else if (tab === 'general') {
    panel = <GeneralPanel center={center} save={actions.saveCenter} />;
  } else if (tab === 'branches') {
    panel = <BranchesPanel branches={branches} limits={limits} actions={actions} />;
  } else if (tab === 'team' && team) {
    panel = <TeamPanel team={team} branches={branches} limits={limits} />;
  } else {
    panel = <PlanPanel plan={center.plan} limits={limits} branches={branches} teachers={team?.members.filter((m) => m.active && m.roles.includes('TEACHER')).length} />;
  }

  return (
    <Tabs
      label={t.settings.sections}
      value={tab}
      onChange={(id) => setTab(id as SettingsTab)}
      items={[
        { id: 'general', label: t.settings.tabGeneral },
        { id: 'branches', label: t.settings.tabBranches, count: loading ? undefined : branches.length },
        ...(team ? [{ id: 'team', label: t.team.tab, count: loading ? undefined : team.members.filter((m) => m.active).length }] : []),
        { id: 'plan', label: t.settings.tabPlan },
      ]}
      panel={panel}
    />
  );
}

function SettingsSkeleton() {
  return (
    <div className="flex flex-col gap-10">
      {[0, 1].map((i) => (
        <div key={i} className="grid gap-6 lg:grid-cols-3">
          <div className="flex flex-col gap-2"><Skeleton className="h-5 w-40" /><Skeleton className="h-4 w-56" /></div>
          <Skeleton className="h-44 w-full rounded-2xl lg:col-span-2" />
        </div>
      ))}
    </div>
  );
}

/** One settings row: what it is (start) + the controls (end). */
function Section({ title, body, children, className }: { title: string; body?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn('grid gap-x-10 gap-y-4 py-8 first:pt-0 lg:grid-cols-3', className)}>
      <div className="max-w-sm">
        <h2 className="text-md font-semibold text-ink">{title}</h2>
        {body && <p className="mt-1.5 text-sm leading-relaxed text-ink2">{body}</p>}
      </div>
      <div className="min-w-0 lg:col-span-2">{children}</div>
    </section>
  );
}

const panelClass = 'surface rounded-2xl';

/* ─── General ──────────────────────────────────────────────────── */

function GeneralPanel({ center, save }: { center: SettingsCenter; save: SettingsActions['saveCenter'] }) {
  const { t, f, num, locale } = usePrefs();
  const { show } = useToast();
  const initial = useMemo<CenterInput>(() => ({ name: center.name, defaultLocale: center.defaultLocale, numeralSystem: center.numeralSystem, absenceNoticeDelayMin: center.absenceNoticeDelayMin }), [center]);
  const [form, setForm] = useState<CenterInput>(initial);
  const [nameError, setNameError] = useState<string>();
  const [delayError, setDelayError] = useState<string>();
  const [saving, setSaving] = useState(false);
  useEffect(() => setForm(initial), [initial]);
  const dirty = form.name !== initial.name || form.defaultLocale !== initial.defaultLocale || form.numeralSystem !== initial.numeralSystem
    || form.absenceNoticeDelayMin !== initial.absenceNoticeDelayMin;

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (form.name.trim().length < 2) return setNameError(t.settings.nameRequired);
    const delay = form.absenceNoticeDelayMin;
    if (delay !== undefined && !(Number.isInteger(delay) && delay >= 0 && delay <= ABSENCE_DELAY_MAX)) return setDelayError(f(t.settings.absenceDelayRange, { min: num(0), max: num(ABSENCE_DELAY_MAX) }));
    setSaving(true);
    const { absenceNoticeDelayMin, ...rest } = form;
    const r = await save({ ...rest, name: form.name.trim(), ...(absenceNoticeDelayMin !== initial.absenceNoticeDelayMin ? { absenceNoticeDelayMin } : {}) });
    setSaving(false);
    if (r.ok) { setNameError(undefined); setDelayError(undefined); show({ tone: 'success', title: t.settings.saved }); }
    else if (r.fields?.name) setNameError(translateError(r.code, locale));
    else if (r.fields?.absenceNoticeDelayMin) setDelayError(f(t.settings.absenceDelayRange, { min: num(0), max: num(ABSENCE_DELAY_MAX) }));
    else show({ tone: 'error', title: translateError(r.code, locale) });
  }

  return (
    <form onSubmit={submit} className="divide-y divide-line pb-24">
      <Section title={t.settings.identityTitle} body={t.settings.identityBody}>
        <div className={cn(panelClass, 'p-5 sm:p-6')}>
          <Input label={t.settings.centerName} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required error={nameError} maxLength={120} />
        </div>
      </Section>

      <Section title={t.settings.localeTitle} body={t.settings.localeBody}>
        <div className={cn(panelClass, 'flex flex-col gap-6 p-5 sm:p-6')}>
          <ChoiceGroup
            legend={t.settings.defaultLanguage}
            value={form.defaultLocale}
            onChange={(v) => setForm({ ...form, defaultLocale: v as 'ar' | 'en' })}
            options={[
              { value: 'ar', label: t.settings.langAr, sample: 'أ', lang: 'ar' },
              { value: 'en', label: t.settings.langEn, sample: 'Aa', lang: 'en' },
            ]}
          />
          <ChoiceGroup
            legend={t.settings.digits}
            hint={t.settings.digitsHint}
            value={form.numeralSystem}
            onChange={(v) => setForm({ ...form, numeralSystem: v as CenterInput['numeralSystem'] })}
            options={[
              { value: 'LATIN', label: t.settings.digitsLatin, sample: '1,250' },
              { value: 'ARABIC_INDIC', label: t.settings.digitsArabic, sample: '١٬٢٥٠' },
            ]}
          />
        </div>
      </Section>

      <Section title={t.settings.regionTitle} body={t.settings.regionBody}>
        <div className={cn(panelClass, 'p-5 sm:p-6')}>
          <Input label={t.settings.timezone} value={center.timezone === 'Africa/Cairo' ? t.settings.timezoneValue : center.timezone} readOnly iconStart={<Globe />} hint={t.settings.timezoneHint} />
        </div>
      </Section>

      {initial.absenceNoticeDelayMin !== undefined && (
        <Section title={t.settings.noticesTitle} body={t.settings.noticesBody}>
          <div className={cn(panelClass, 'p-5 sm:p-6')}>
            <Input
              label={t.settings.absenceDelay}
              type="number" inputMode="numeric" step={1} ltr
              value={Number.isNaN(form.absenceNoticeDelayMin) ? '' : String(form.absenceNoticeDelayMin)}
              onChange={(e) => { setDelayError(undefined); setForm({ ...form, absenceNoticeDelayMin: e.target.value === '' ? Number.NaN : Number(e.target.value) }); }}
              iconStart={<BellRing />} end={<span className="me-2 text-sm text-ink2">{t.settings.minutes}</span>}
              hint={t.settings.absenceDelayHint} error={delayError} className="max-w-xs"
            />
          </div>
        </Section>
      )}

      {dirty && (
        <div role="region" aria-label={t.settings.unsaved} className="glass fixed inset-x-0 bottom-0 z-20 border-t border-line md:start-19 lg:start-68">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-8">
            <p className="flex items-center gap-2 text-sm font-medium"><CircleAlert aria-hidden className="size-4 text-warning" />{t.settings.unsaved}</p>
            <div className="flex gap-2">
              <Button onClick={() => { setForm(initial); setNameError(undefined); }}>{t.settings.discard}</Button>
              <Button type="submit" variant="primary" loading={saving}>{t.settings.saveChanges}</Button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}

function ChoiceGroup({ legend, hint, value, onChange, options }: {
  legend: string; hint?: string; value: string; onChange: (v: string) => void;
  options: { value: string; label: string; sample: string; lang?: string }[];
}) {
  return (
    <fieldset>
      <legend className="text-sm font-medium text-ink">{legend}</legend>
      {hint && <p className="mt-1 text-xs text-ink2">{hint}</p>}
      <div className="mt-3 grid grid-cols-2 gap-3">
        {options.map((o) => {
          const on = o.value === value;
          return (
            <label
              key={o.value}
              className={cn(
                'relative flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-3.5 transition-base',
                'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus',
                on ? 'border-accent bg-accent-soft ring-1 ring-accent' : 'border-line2 bg-card hover:bg-card2',
              )}
            >
              <input type="radio" name={legend} value={o.value} checked={on} onChange={() => onChange(o.value)} className="sr-only" />
              <span className="flex min-w-0 items-center gap-2.5">
                <span aria-hidden className={cn('flex size-4 shrink-0 items-center justify-center rounded-full border-2', on ? 'border-accent-strong' : 'border-line2')}>
                  {on && <span className="size-1.5 rounded-full bg-accent-strong" />}
                </span>
                <span className="truncate text-sm font-medium">{o.label}</span>
              </span>
              <bdi dir={o.lang === 'ar' ? 'rtl' : 'ltr'} lang={o.lang} aria-hidden className="display tabular text-lg font-semibold text-ink2">{o.sample}</bdi>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/* ─── Branches & rooms (master–detail) ─────────────────────────── */

type Dialog =
  | { kind: 'branch'; branch?: SettingsBranch }
  | { kind: 'room'; branch: SettingsBranch; room?: SettingsRoom }
  | { kind: 'deactivate'; branch: SettingsBranch }
  | null;

function BranchesPanel({ branches, limits, actions }: { branches: SettingsBranch[]; limits: PlanLimits; actions: SettingsActions }) {
  const { t, f, num, locale } = usePrefs();
  const { show } = useToast();
  const [selectedId, setSelectedId] = useState<string | undefined>(branches[0]?.id);
  const [dialog, setDialog] = useState<Dialog>(null);
  const selected = branches.find((b) => b.id === selectedId) ?? branches[0];
  // After creating a branch, open it once it shows up in the (refreshed) list.
  const [openName, setOpenName] = useState<string | null>(null);
  useEffect(() => {
    if (!openName) return;
    const key = openName.trim().replace(/\s+/g, ' ').toLowerCase();
    const created = branches.find((b) => b.name.toLowerCase() === key);
    if (created) { setSelectedId(created.id); setOpenName(null); }
  }, [branches, openName]);

  const active = branches.filter((b) => b.active);
  const inactive = branches.filter((b) => !b.active);
  const activeRooms = active.flatMap((b) => b.rooms.filter((r) => r.active));
  const seats = activeRooms.reduce((s, r) => s + r.capacity, 0);
  const atLimit = limits.maxBranches !== null && active.length >= limits.maxBranches;

  async function run(p: Promise<ActionResult>, success: string): Promise<ActionResult> {
    const r = await p;
    if (r.ok) show({ tone: 'success', title: success });
    else if (!r.fields) show({ tone: 'error', title: translateError(r.code, locale) });
    return r;
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Summary: the same navy KPI cards as the home screen. */}
      <dl aria-label={t.settings.summary} className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
        <KpiCard className="col-span-2 sm:col-span-1" icon={<Building2 />} label={t.settings.statBranches} value={num(active.length)}
            unit={limits.maxBranches === null ? undefined : f(t.settings.ofLimit, { limit: num(limits.maxBranches) })}
            bar={limits.maxBranches === null ? undefined : active.length / limits.maxBranches} warn={atLimit}
            line={atLimit ? t.settings.limitTitle : limits.maxBranches === null ? t.settings.unlimited : inactive.length ? f(t.settings.statInactive, { count: num(inactive.length) }) : undefined} />
        <KpiCard icon={<DoorOpen />} label={t.settings.statRooms} value={num(activeRooms.length)}
          line={f(t.settings.statRoomsLine, { count: num(active.length) })} />
        <KpiCard icon={<Armchair />} label={t.settings.statSeats} value={num(seats)}
          line={activeRooms.length ? f(t.settings.statSeatsLine, { avg: num(Math.round(seats / activeRooms.length)) }) : undefined} />
      </dl>

      {atLimit && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-2xl border border-warning/30 bg-warning-soft px-5 py-4">
          <CircleAlert aria-hidden className="size-5 shrink-0 text-warning" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink">{t.settings.limitTitle}</p>
            <p className="mt-0.5 text-sm text-ink2">{f(t.settings.limitBody, { limit: num(limits.maxBranches!) })}</p>
          </div>
          <Button size="sm" variant="neutral" iconStart={<Sparkles className="size-4" />}>{t.settings.upgrade}</Button>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Master: branch list */}
        <nav aria-label={t.settings.branchList} className={cn(panelClass, 'overflow-hidden lg:sticky lg:top-24 lg:col-span-4')}>
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
            <h2 className="text-md font-semibold">{t.settings.branchesTitle}</h2>
            <Button size="sm" variant="primary" iconStart={<Plus className="size-4" />} disabled={atLimit} onClick={() => setDialog({ kind: 'branch' })}>
              {t.settings.newBranch}
            </Button>
          </div>
          <BranchGroup title={t.settings.activeGroup} items={active} selectedId={selected?.id} onSelect={setSelectedId} />
          {inactive.length > 0 && <BranchGroup title={t.settings.inactiveGroup} items={inactive} selectedId={selected?.id} onSelect={setSelectedId} />}
          {branches.length === 1 && (
            <p className="flex items-start gap-2 border-t border-line px-5 py-4 text-xs leading-relaxed text-ink2">
              <Building2 aria-hidden className="mt-px size-3.5 shrink-0" />{t.settings.singleBranchNote}
            </p>
          )}
        </nav>

        {/* Detail: selected branch */}
        {selected && (
          <BranchDetail
            key={selected.id}
            branch={selected}
            roomLimit={limits.maxRoomsPerBranch}
            canActivate={!atLimit}
            onEdit={() => setDialog({ kind: 'branch', branch: selected })}
            onDeactivate={() => setDialog({ kind: 'deactivate', branch: selected })}
            onActivate={() => run(actions.setBranchActive(selected.id, true), f(t.settings.activated, { name: selected.name }))}
            onRoom={(room) => setDialog({ kind: 'room', branch: selected, room })}
            onToggleRoom={(room) => run(actions.setRoomActive(room.id, !room.active), f(room.active ? t.settings.deactivated : t.settings.activated, { name: room.name }))}
          />
        )}
      </div>

      <BranchDialog
        open={dialog?.kind === 'branch'}
        branch={dialog?.kind === 'branch' ? dialog.branch : undefined}
        onClose={() => setDialog(null)}
        onSubmit={async (d) => {
          const editing = dialog?.kind === 'branch' ? dialog.branch : undefined;
          const r = await run(editing ? actions.updateBranch(editing.id, d) : actions.createBranch(d), t.settings.branchSaved);
          if (r.ok) {
            setDialog(null);
            if (!editing) setOpenName(d.name);
          }
          return r;
        }}
      />
      <RoomDialog
        open={dialog?.kind === 'room'}
        branchName={dialog?.kind === 'room' ? dialog.branch.name : ''}
        room={dialog?.kind === 'room' ? dialog.room : undefined}
        onClose={() => setDialog(null)}
        onSubmit={async (d) => {
          if (dialog?.kind !== 'room') return { ok: true };
          const r = await run(dialog.room ? actions.updateRoom(dialog.room.id, d) : actions.createRoom(dialog.branch.id, d), t.settings.roomSaved);
          if (r.ok) setDialog(null);
          return r;
        }}
      />
      <Modal
        open={dialog?.kind === 'deactivate'}
        onClose={() => setDialog(null)}
        size="sm"
        title={dialog?.kind === 'deactivate' ? f(t.settings.deactivateBranch, { name: dialog.branch.name }) : ''}
        description={t.settings.deactivateBranchBody}
        footer={
          <>
            <Button onClick={() => setDialog(null)}>{t.common.cancel}</Button>
            <Button
              variant="danger"
              iconStart={<Power className="size-4" />}
              onClick={async () => {
                if (dialog?.kind !== 'deactivate') return;
                const b = dialog.branch;
                setDialog(null);
                await run(actions.setBranchActive(b.id, false), f(t.settings.deactivated, { name: b.name }));
              }}
            >
              {t.settings.deactivate}
            </Button>
          </>
        }
      />
    </div>
  );
}

function BranchGroup({ title, items, selectedId, onSelect }: { title: string; items: SettingsBranch[]; selectedId?: string; onSelect: (id: string) => void }) {
  const { t, f, num } = usePrefs();
  if (items.length === 0) return null;
  return (
    <div className="py-2">
      <p className="eyebrow px-5 pb-1 pt-2">{title}</p>
      <ul>
        {items.map((b) => {
          const on = b.id === selectedId;
          const rooms = b.rooms.filter((r) => r.active);
          return (
            <li key={b.id}>
              <button
                type="button"
                aria-current={on || undefined}
                onClick={() => onSelect(b.id)}
                className={cn(
                  'relative flex w-full items-center gap-3 px-5 py-3 text-start transition-base',
                  on ? 'bg-card2' : 'hover:bg-card2/60',
                )}
              >
                {on && <span aria-hidden className="absolute inset-y-2 start-0 w-0.5 rounded-e-full bg-accent" />}
                <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-sm border', b.active ? 'border-accent/20 bg-accent-soft text-accent-strong' : 'border-line bg-card2 text-ink2')}>
                  <Building2 aria-hidden className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{b.name}</span>
                  <span className="block truncate text-xs text-ink2">
                    {b.active
                      ? `${f(t.settings.roomsCount, { count: num(rooms.length) })} · ${f(t.settings.seats, { count: num(rooms.reduce((s, r) => s + r.capacity, 0)) })}`
                      : t.settings.inactive}
                  </span>
                </span>
                {!b.active && <CirclePause aria-hidden className="size-4 shrink-0 text-ink2" />}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function BranchDetail({ branch: b, roomLimit, canActivate, onEdit, onDeactivate, onActivate, onRoom, onToggleRoom }: {
  branch: SettingsBranch; roomLimit: number | null; canActivate: boolean;
  onEdit: () => void; onDeactivate: () => void; onActivate: () => void;
  onRoom: (room?: SettingsRoom) => void; onToggleRoom: (room: SettingsRoom) => void;
}) {
  const { t, f, num } = usePrefs();
  const activeRooms = b.rooms.filter((r) => r.active).length;
  const roomsFull = roomLimit !== null && activeRooms >= roomLimit;
  return (
    <section aria-labelledby={`branch-${b.id}`} className={cn(panelClass, 'min-w-0 overflow-hidden lg:col-span-8')}>
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line px-5 py-5 sm:px-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 id={`branch-${b.id}`} className="text-lg font-semibold">{b.name}</h2>
            {b.active
              ? <Badge size="sm" tone="success" icon={<CircleCheck aria-hidden />}>{t.settings.active}</Badge>
              : <Badge size="sm" icon={<CirclePause aria-hidden />}>{t.settings.inactive}</Badge>}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink2">
            <span className="inline-flex items-center gap-1.5"><MapPin aria-hidden className="size-4 shrink-0" />{b.address || t.settings.noAddress}</span>
            <span className="inline-flex items-center gap-1.5"><Phone aria-hidden className="size-4 shrink-0" />{b.phone ? <span dir="ltr" className="tabular [unicode-bidi:plaintext]">{b.phone}</span> : t.settings.noPhone}</span>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button size="sm" iconStart={<Pencil className="size-4" />} onClick={onEdit}>{t.common.edit}</Button>
          {b.active
            ? <Button size="sm" variant="ghost" iconStart={<Power className="size-4" />} onClick={onDeactivate}>{t.settings.deactivate}</Button>
            : <Button size="sm" variant="primary" iconStart={<Power className="size-4" />} disabled={!canActivate} onClick={onActivate}>{t.settings.activate}</Button>}
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3 pt-5 sm:px-6">
        <div>
          <h3 className="text-md font-semibold">{t.settings.rooms}</h3>
          <p className="mt-0.5 text-xs text-ink2">
            {roomLimit === null ? num(activeRooms) : f(t.settings.roomsUsage, { used: num(activeRooms), limit: num(roomLimit) })}
          </p>
        </div>
        {b.active && b.rooms.length > 0 && (
          <Button size="sm" iconStart={<Plus className="size-4" />} disabled={roomsFull} onClick={() => onRoom()}>{t.settings.newRoom}</Button>
        )}
      </div>

      {b.rooms.length === 0 ? (
        <EmptyState
          kind="calendar"
          className="px-6 pb-8 pt-2"
          title={t.settings.noRoomsTitle}
          body={t.settings.noRoomsBody}
          action={b.active && <Button variant="primary" size="sm" iconStart={<Plus className="size-4" />} onClick={() => onRoom()}>{t.settings.newRoom}</Button>}
        />
      ) : (
        <div className="overflow-x-auto px-2 pb-3 sm:px-3">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">{f(t.settings.roomsCaption, { branch: b.name })}</caption>
            <thead>
              <tr className="text-ink2">
                <th scope="col" className="eyebrow h-10 px-3 text-start">{t.settings.colRoom}</th>
                <th scope="col" className="eyebrow h-10 px-3 text-end">{t.settings.colSeats}</th>
                <th scope="col" className="eyebrow h-10 px-3 text-start max-sm:hidden">{t.settings.colStatus}</th>
                <th scope="col" className="h-10 px-3"><span className="sr-only">{t.settings.colActions}</span></th>
              </tr>
            </thead>
            <tbody>
              {b.rooms.map((r) => (
                <tr key={r.id} className="border-t border-line transition-base hover:bg-card2/60">
                  <td className="h-13 px-3">
                    <span className={cn('flex min-w-0 items-center gap-2.5 font-medium', !r.active && 'text-ink2')}>
                      <DoorOpen aria-hidden className={cn('size-4 shrink-0', r.active ? 'text-accent' : 'text-ink2')} />
                      <span className="truncate">{r.name}</span>
                    </span>
                  </td>
                  <td className="tabular px-3 text-end">
                    <span className="inline-flex items-center gap-1.5"><Users aria-hidden className="size-3.5 text-ink2" />{num(r.capacity)}</span>
                  </td>
                  <td className="px-3 max-sm:hidden">
                    {r.active
                      ? <span className="inline-flex items-center gap-1.5 text-success"><CircleCheck aria-hidden className="size-3.5" />{t.settings.active}</span>
                      : <span className="inline-flex items-center gap-1.5 text-ink2"><CirclePause aria-hidden className="size-3.5" />{t.settings.inactive}</span>}
                  </td>
                  <td className="px-3">
                    <div className="flex justify-end gap-0.5">
                      <IconButton size="sm" label={f(t.settings.actionsFor, { action: t.settings.editRoom, name: r.name })} icon={<Pencil className="size-4" />} onClick={() => onRoom(r)} />
                      <IconButton
                        size="sm"
                        label={f(t.settings.actionsFor, { action: r.active ? t.settings.deactivate : t.settings.activate, name: r.name })}
                        icon={<Power className={cn('size-4', !r.active && 'text-success')} />}
                        disabled={!b.active || (!r.active && roomsFull)}
                        onClick={() => onToggleRoom(r)}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/* ─── Dialogs ──────────────────────────────────────────────────── */

function fieldError(r: ActionResult, field: string, locale: 'ar' | 'en'): string | undefined {
  return !r.ok && r.fields?.[field] ? translateError(r.code as ErrorCode, locale) : undefined;
}

function BranchDialog({ open, branch, onClose, onSubmit }: {
  open: boolean; branch?: SettingsBranch; onClose: () => void; onSubmit: (d: BranchInput) => Promise<ActionResult>;
}) {
  const { t, locale } = usePrefs();
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setErrors({}); }, [open]);
  return (
    <Modal open={open} onClose={onClose} title={branch ? t.settings.editBranch : t.settings.newBranch}>
      {open && (
        <form
          className="flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const d = { name: String(fd.get('name') ?? '').trim(), address: String(fd.get('address') ?? '').trim(), phone: String(fd.get('phone') ?? '').trim() };
            if (d.name.length < 2) return setErrors({ name: t.settings.nameRequired });
            setBusy(true);
            const r = await onSubmit(d);
            setBusy(false);
            if (!r.ok) setErrors({ name: fieldError(r, 'name', locale), phone: fieldError(r, 'phone', locale) });
          }}
        >
          <Input name="name" label={t.settings.branchName} defaultValue={branch?.name} required error={errors.name} maxLength={80} autoFocus />
          <Input name="address" label={t.settings.address} defaultValue={branch?.address ?? ''} iconStart={<MapPin />} optionalLabel={t.common.optional} maxLength={200} />
          <Input name="phone" label={t.settings.branchPhone} defaultValue={branch?.phone ?? ''} iconStart={<Phone />} hint={t.settings.branchPhoneHint} error={errors.phone} inputMode="tel" ltr optionalLabel={t.common.optional} maxLength={20} />
          <div className="flex justify-end gap-2 pt-2">
            <Button onClick={onClose}>{t.common.cancel}</Button>
            <Button type="submit" variant="primary" loading={busy}>{t.common.save}</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function RoomDialog({ open, branchName, room, onClose, onSubmit }: {
  open: boolean; branchName: string; room?: SettingsRoom; onClose: () => void; onSubmit: (d: RoomInput) => Promise<ActionResult>;
}) {
  const { t, locale } = usePrefs();
  const [errors, setErrors] = useState<{ name?: string; capacity?: string }>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setErrors({}); }, [open]);
  return (
    <Modal open={open} onClose={onClose} size="sm" title={room ? t.settings.editRoom : t.settings.newRoom} description={branchName}>
      {open && (
        <form
          className="flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const name = String(fd.get('name') ?? '').trim();
            const raw = String(fd.get('capacity') ?? '').trim();
            const capacity = /^\d+$/.test(raw) ? Number(raw) : NaN;
            const next = {
              name: name ? undefined : t.settings.nameRequired,
              capacity: Number.isInteger(capacity) && capacity >= 1 && capacity <= 1000 ? undefined : t.settings.capacityInvalid,
            };
            setErrors(next);
            if (next.name || next.capacity) return;
            setBusy(true);
            const r = await onSubmit({ name, capacity });
            setBusy(false);
            if (!r.ok) setErrors({ name: fieldError(r, 'name', locale), capacity: r.fields?.capacity ? t.settings.capacityInvalid : undefined });
          }}
        >
          <Input name="name" label={t.settings.roomName} placeholder={t.settings.roomNamePlaceholder} defaultValue={room?.name} required error={errors.name} maxLength={60} autoFocus />
          <Input name="capacity" label={t.settings.capacity} defaultValue={room?.capacity} required inputMode="numeric" ltr iconStart={<Users />} hint={t.settings.capacityHint} error={errors.capacity} />
          <div className="flex justify-end gap-2 pt-2">
            <Button onClick={onClose}>{t.common.cancel}</Button>
            <Button type="submit" variant="primary" loading={busy}>{t.common.save}</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

/* ─── Plan ─────────────────────────────────────────────────────── */

function PlanPanel({ plan, limits, branches, teachers }: { plan: string; limits: PlanLimits; branches: SettingsBranch[]; teachers?: number }) {
  const { t, f, num } = usePrefs();
  const active = branches.filter((b) => b.active);
  const rows = [
    { label: t.settings.branchesMeter, used: active.length, limit: limits.maxBranches },
    ...(teachers !== undefined ? [{ label: t.team.statTeachers, used: teachers, limit: limits.maxTeachers }] : []),
    ...active.map((b) => ({ label: f(t.settings.roomsMeter, { branch: b.name }), used: b.rooms.filter((r) => r.active).length, limit: limits.maxRoomsPerBranch })),
  ];
  const label = PLAN_LABEL[plan];
  return (
    <div className="divide-y divide-line">
      <Section title={t.settings.planTitle} body={t.settings.planBody}>
        <div data-theme="dark" className="surface-navy relative isolate flex flex-wrap items-center justify-between gap-6 overflow-hidden rounded-2xl p-6 sm:p-7">
          <span aria-hidden className="pointer-events-none absolute -end-12 -top-12 -z-10 size-48 rounded-full bg-[radial-gradient(circle,var(--glow-accent),transparent_70%)]" />
          <div>
            <p className="text-sm text-ink2">{t.settings.planTitle}</p>
            <p className="display mt-1 text-3xl font-semibold text-ink">{label ? t.settings[label] : plan}</p>
            <p className="mt-3 text-sm text-ink2">{t.settings.planNote}</p>
          </div>
          <Button variant="primary" iconStart={<Sparkles className="size-4" />}>{t.settings.upgrade}</Button>
        </div>
      </Section>
      <Section title={t.settings.usage} body={t.settings.usageBody}>
        <ul className={cn(panelClass, 'divide-y divide-line')}>
          {rows.map((r) => {
            const full = r.limit !== null && r.used >= r.limit;
            return (
              <li key={r.label} className="px-5 py-4 sm:px-6">
                <div className="mb-2.5 flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate font-medium">{r.label}</span>
                  <span className={cn('tabular inline-flex shrink-0 items-center gap-1', full ? 'font-semibold text-warning' : 'text-ink2')}>
                    {full && <CircleAlert aria-hidden className="size-3.5" />}
                    {r.limit === null ? `${num(r.used)} · ${t.settings.unlimited}` : f(t.settings.of, { used: num(r.used), limit: num(r.limit) })}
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
      </Section>
    </div>
  );
}
