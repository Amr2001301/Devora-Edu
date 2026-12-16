'use client';

import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import {
  Check, CircleCheck, CirclePause, Copy, GraduationCap, Headset, KeyRound, Mail, Pencil, Phone, Plus, Power, Search, UserPlus, Users,
} from 'lucide-react';
import { translateError, type ErrorCode, type PlanLimits } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { Avatar, Badge, Button, EmptyState, IconButton, Input, KpiCard, Modal, useToast, type Tone } from '@/components/ui';
import { cn } from '@/lib/cn';
import {
  TEAM_ROLES, type AccessInput, type ActionResult, type MemberInput, type PasswordResult, type SettingsBranch, type SettingsMember,
  type TeamData, type TeamRole,
} from './types';

const ROLE_TONE: Record<TeamRole, Tone> = { OWNER: 'info', TEACHER: 'accent', STAFF: 'neutral', ACCOUNTANT: 'warning' };

type Dialog =
  | { kind: 'invite' }
  | { kind: 'edit'; member: SettingsMember }
  | { kind: 'deactivate'; member: SettingsMember }
  | { kind: 'reset'; member: SettingsMember }
  | { kind: 'password'; name: string; login: string; password: string }
  | null;

/** Egyptian mobile → 01xxxxxxxxx (same rule as the API), or null. */
export function egMobile(raw: string): string | null {
  const digits = raw.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[\s\-()]/g, '');
  const local = digits.replace(/^(\+20|0020|20)(?=1)/, '0');
  return /^01[0125]\d{8}$/.test(local) ? local : null;
}
const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

/**
 * Settings → Team (W15d). Who can sign in to the center and what they can do: roles (several per
 * person), branch scope, pause/activate, and owner-issued one-time passwords. Pure view.
 */
export function TeamPanel({ team, branches, limits }: { team: TeamData; branches: SettingsBranch[]; limits: PlanLimits }) {
  const { t, f, num } = usePrefs();
  const { show } = useToast();
  const { members, selfUserId, actions } = team;
  const [query, setQuery] = useState('');
  const [role, setRole] = useState<TeamRole | 'all'>('all');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);

  const active = members.filter((m) => m.active);
  const teachers = active.filter((m) => m.roles.includes('TEACHER')).length;
  const office = active.filter((m) => m.roles.includes('STAFF') || m.roles.includes('ACCOUNTANT')).length;
  const teacherCap = limits.maxTeachers;
  const teachersFull = teacherCap !== null && teachers >= teacherCap;
  const activeBranches = branches.filter((b) => b.active);
  const branchName = (id: string) => branches.find((b) => b.id === id)?.name ?? '—';

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return members
      .filter((m) => role === 'all' || m.roles.includes(role))
      .filter((m) => !q || [m.name, m.email ?? '', m.phone ?? ''].some((v) => v.toLowerCase().includes(q)))
      .sort((a, b) => Number(b.active) - Number(a.active) || Number(b.userId === selfUserId) - Number(a.userId === selfUserId));
  }, [members, query, role, selfUserId]);

  // A native <dialog> fires `close` when it is swapped for the next one: only clear our own kind.
  const closeIf = (...kinds: NonNullable<Dialog>['kind'][]) => () => setDialog((d) => (d && kinds.includes(d.kind) ? null : d));
  const failed = (r: ActionResult | PasswordResult) => { if (!r.ok) show({ tone: 'error', title: translateError(r.code as ErrorCode) }); };

  async function toggle(m: SettingsMember, on: boolean) {
    setBusy(true);
    const r = await actions.setActive(m.id, on);
    setBusy(false);
    if (r.ok) { setDialog(null); show({ tone: 'success', title: f(on ? t.team.activated : t.team.deactivated, { name: m.name }) }); } else failed(r);
  }

  async function reset(m: SettingsMember) {
    setBusy(true);
    const r = await actions.resetPassword(m.id);
    setBusy(false);
    if (r.ok && r.temporaryPassword) setDialog({ kind: 'password', name: m.name, login: m.email ?? m.phone ?? '', password: r.temporaryPassword });
    else failed(r);
  }

  return (
    <div className="flex flex-col gap-6">
      <dl aria-label={t.team.summary} className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
        <KpiCard className="col-span-2 sm:col-span-1" icon={<Users />} label={t.team.statMembers} value={num(active.length)}
          line={members.length > active.length ? f(t.team.inactiveCount, { count: num(members.length - active.length) }) : undefined} />
        <KpiCard icon={<GraduationCap />} label={t.team.statTeachers} value={num(teachers)}
          unit={teacherCap === null ? undefined : f(t.settings.ofLimit, { limit: num(teacherCap) })}
          bar={teacherCap === null ? undefined : teachers / teacherCap} warn={teachersFull}
          line={teachersFull ? t.settings.limitTitle : undefined} />
        <KpiCard icon={<Headset />} label={t.team.statOffice} value={num(office)} line={t.team.statOfficeLine} />
      </dl>

      <section aria-label={t.team.caption} className="surface overflow-hidden rounded-2xl">
        {/* Toolbar */}
        <div className="flex flex-wrap items-end gap-3 border-b border-line p-4 sm:p-5">
          <div className="min-w-56 flex-1">
            <Input label={t.team.search} hideLabel type="search" placeholder={t.team.search} iconStart={<Search />} value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <Button variant="primary" iconStart={<UserPlus className="size-4" />} onClick={() => setDialog({ kind: 'invite' })}>{t.team.invite}</Button>
          <div role="group" aria-label={t.team.filterLabel} className="flex w-full flex-wrap gap-1.5">
            {(['all', ...TEAM_ROLES] as const).map((r) => {
              const on = role === r;
              const count = r === 'all' ? members.length : members.filter((m) => m.roles.includes(r)).length;
              return (
                <button
                  key={r}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setRole(r)}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm transition-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
                    on ? 'border-accent bg-accent-soft font-medium text-accent-strong' : 'border-line2 bg-card text-ink2 hover:bg-card2',
                  )}
                >
                  {on && <Check aria-hidden className="size-3.5" />}
                  {r === 'all' ? t.team.all : t.roles[r]}
                  <span className="tabular text-xs opacity-80">{num(count)}</span>
                </button>
              );
            })}
          </div>
        </div>

        {shown.length === 0 ? (
          <div className="p-6"><EmptyState kind="search" title={t.team.noResults} body={t.team.noResultsBody} /></div>
        ) : (
          <table className="w-full border-collapse text-sm max-md:block">
            <caption className="sr-only">{t.team.caption}</caption>
            <thead className="max-md:sr-only">
              <tr className="text-ink2">
                <th scope="col" className="eyebrow h-11 px-5 text-start">{t.team.colMember}</th>
                <th scope="col" className="eyebrow h-11 px-3 text-start">{t.team.colRoles}</th>
                <th scope="col" className="eyebrow h-11 px-3 text-start max-lg:hidden">{t.team.colBranches}</th>
                <th scope="col" className="eyebrow h-11 px-3 text-start">{t.team.colStatus}</th>
                <th scope="col" className="h-11 px-5"><span className="sr-only">{t.team.colActions}</span></th>
              </tr>
            </thead>
            <tbody className="max-md:block">
              {shown.map((m) => {
                const self = m.userId === selfUserId;
                const contact = m.email ?? m.phone;
                return (
                  <tr key={m.id} className="border-t border-line transition-base hover:bg-card2/60 max-md:grid max-md:w-full max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-2 max-md:p-4">
                    <td className="px-5 py-3 max-md:col-span-1 max-md:p-0">
                      <span className="flex min-w-0 items-center gap-3">
                        <Avatar name={m.name} size="sm" />
                        <span className="min-w-0">
                          <span className="flex items-center gap-2">
                            <span className={cn('truncate font-medium', !m.active && 'text-ink2')}>{m.name}</span>
                            {self && <Badge size="sm" tone="info">{t.team.you}</Badge>}
                          </span>
                          {contact && (
                            <span className="mt-0.5 flex items-center gap-1.5 text-xs text-ink2">
                              {m.email ? <Mail aria-hidden className="size-3" /> : <Phone aria-hidden className="size-3" />}
                              <bdi dir="ltr" className="truncate">{contact}</bdi>
                            </span>
                          )}
                        </span>
                      </span>
                    </td>
                    <td className="px-3 py-3 max-md:col-span-2 max-md:row-start-2 max-md:p-0">
                      <span className="flex flex-wrap gap-1.5">
                        {m.roles.map((r) => <Badge key={r} size="sm" tone={ROLE_TONE[r]}>{t.roles[r]}</Badge>)}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-ink2 max-lg:hidden">
                      {m.allBranches ? t.team.allBranches : m.branchIds.map(branchName).join('، ')}
                    </td>
                    <td className="px-3 py-3 max-md:hidden">
                      {m.active
                        ? <span className="inline-flex items-center gap-1.5 text-success"><CircleCheck aria-hidden className="size-3.5" />{t.team.active}</span>
                        : <span className="inline-flex items-center gap-1.5 text-ink2"><CirclePause aria-hidden className="size-3.5" />{t.team.inactive}</span>}
                    </td>
                    <td className="px-5 py-3 max-md:col-start-2 max-md:row-start-1 max-md:p-0">
                      <div className="flex items-center justify-end gap-0.5">
                        {!m.active && <span className="me-1 inline-flex items-center gap-1 text-xs text-ink2 md:hidden"><CirclePause aria-hidden className="size-3.5" />{t.team.inactive}</span>}
                        {!self && (
                          <>
                            <IconButton size="sm" label={f(t.team.actionsFor, { action: t.team.edit, name: m.name })} icon={<Pencil className="size-4" />} onClick={() => setDialog({ kind: 'edit', member: m })} />
                            {m.active && <IconButton size="sm" label={f(t.team.actionsFor, { action: t.team.resetPassword, name: m.name })} icon={<KeyRound className="size-4" />} onClick={() => setDialog({ kind: 'reset', member: m })} />}
                            <IconButton
                              size="sm"
                              label={f(t.team.actionsFor, { action: m.active ? t.team.deactivate : t.team.activate, name: m.name })}
                              icon={<Power className={cn('size-4', !m.active && 'text-accent-strong')} />}
                              onClick={() => (m.active ? setDialog({ kind: 'deactivate', member: m }) : void toggle(m, true))}
                            />
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <MemberDialog
        dialog={dialog?.kind === 'invite' || dialog?.kind === 'edit' ? dialog : null}
        branches={activeBranches}
        teachersFull={teachersFull}
        onClose={closeIf('invite', 'edit')}
        onInvite={async (d) => {
          const r = await actions.invite(d);
          if (r.ok) {
            if (r.temporaryPassword) setDialog({ kind: 'password', name: d.name, login: d.email ?? d.phone ?? '', password: r.temporaryPassword });
            else { setDialog(null); show({ tone: 'success', title: f(t.team.addedExisting, { name: d.name }) }); }
          }
          return r;
        }}
        onUpdate={async (m, d) => {
          const r = await actions.update(m.id, d);
          if (r.ok) { setDialog(null); show({ tone: 'success', title: f(t.team.saved, { name: m.name }) }); }
          return r;
        }}
      />

      <Modal
        open={dialog?.kind === 'deactivate'}
        onClose={closeIf('deactivate')}
        size="sm"
        title={dialog?.kind === 'deactivate' ? f(t.team.deactivateTitle, { name: dialog.member.name }) : ''}
        description={t.team.deactivateBody}
        footer={dialog?.kind === 'deactivate' && (
          <>
            <Button onClick={() => setDialog(null)}>{t.common.cancel}</Button>
            <Button variant="danger" loading={busy} iconStart={<Power className="size-4" />} onClick={() => void toggle(dialog.member, false)}>{t.team.deactivate}</Button>
          </>
        )}
      />

      <Modal
        open={dialog?.kind === 'reset'}
        onClose={closeIf('reset')}
        size="sm"
        title={dialog?.kind === 'reset' ? f(t.team.resetTitle, { name: dialog.member.name }) : ''}
        description={t.team.resetBody}
        footer={dialog?.kind === 'reset' && (
          <>
            <Button onClick={() => setDialog(null)}>{t.common.cancel}</Button>
            <Button variant="primary" loading={busy} iconStart={<KeyRound className="size-4" />} onClick={() => void reset(dialog.member)}>{t.team.resetConfirm}</Button>
          </>
        )}
      />

      <PasswordDialog dialog={dialog?.kind === 'password' ? dialog : null} onClose={closeIf('password')} />
    </div>
  );
}

/* ─── Add / edit ───────────────────────────────────────────────── */

function MemberDialog({ dialog, branches, teachersFull, onClose, onInvite, onUpdate }: {
  dialog: { kind: 'invite' } | { kind: 'edit'; member: SettingsMember } | null;
  branches: SettingsBranch[];
  teachersFull: boolean;
  onClose: () => void;
  onInvite: (d: MemberInput) => Promise<PasswordResult>;
  onUpdate: (m: SettingsMember, d: AccessInput) => Promise<ActionResult>;
}) {
  const { t, f, locale } = usePrefs();
  const member = dialog?.kind === 'edit' ? dialog.member : undefined;
  const [roles, setRoles] = useState<TeamRole[]>([]);
  const [all, setAll] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [errors, setErrors] = useState<{ name?: string; contact?: string; roles?: string; branches?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const formId = useId();

  useEffect(() => {
    if (!dialog) return;
    setRoles(member?.roles ?? []);
    setAll(member?.allBranches ?? true);
    setPicked(member?.branchIds ?? []);
    setErrors({});
  }, [dialog, member]);

  const owner = roles.includes('OWNER');
  const multiBranch = branches.length > 1;
  const toggleRole = (r: TeamRole) => setRoles((l) => (l.includes(r) ? l.filter((x) => x !== r) : [...l, r]));
  // Teacher can't be added past the plan limit (unless the member already is a teacher).
  const teacherLocked = teachersFull && !(member?.active && member.roles.includes('TEACHER'));

  async function submit(form: HTMLFormElement) {
    const fd = new FormData(form);
    const name = String(fd.get('name') ?? '').trim();
    const contact = String(fd.get('contact') ?? '').trim();
    const phone = egMobile(contact);
    const email = !phone && isEmail(contact) ? contact.toLowerCase() : undefined;
    const allBranches = owner || !multiBranch || all;
    const next = {
      name: !member && !name ? t.team.nameRequired : undefined,
      contact: !member && !phone && !email ? t.team.contactInvalid : undefined,
      roles: roles.length === 0 ? t.team.rolesRequired : undefined,
      branches: !allBranches && picked.length === 0 ? t.team.branchesRequired : undefined,
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    const access: AccessInput = { roles, allBranches, branchIds: allBranches ? [] : picked };
    setBusy(true);
    const r = member ? await onUpdate(member, access) : await onInvite({ ...access, name, ...(phone ? { phone } : { email }) });
    setBusy(false);
    if (!r.ok) {
      const msg = translateError(r.code as ErrorCode, locale);
      setErrors({ contact: r.fields?.email || r.fields?.phone || r.code === 'MEMBER_ALREADY_EXISTS' ? msg : undefined, form: r.fields?.email || r.fields?.phone || r.code === 'MEMBER_ALREADY_EXISTS' ? undefined : msg });
    }
  }

  return (
    <Modal
      open={!!dialog}
      onClose={onClose}
      size="lg"
      title={member ? f(t.team.editTitle, { name: member.name }) : t.team.inviteTitle}
      description={member ? (member.email ?? member.phone ?? undefined) : t.team.inviteBody}
      footer={dialog && (
        <>
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button type="submit" form={formId} variant="primary" loading={busy} iconStart={member ? undefined : <Plus className="size-4" />}>{member ? t.common.save : t.team.invite}</Button>
        </>
      )}
    >
      {dialog && (
        <form id={formId} className="flex flex-col gap-6" noValidate onSubmit={(e) => { e.preventDefault(); void submit(e.currentTarget); }}>
          {errors.form && <p role="alert" className="rounded-md bg-danger-soft p-3 text-sm text-danger">{errors.form}</p>}
          {!member && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Input name="name" label={t.team.name} required error={errors.name} maxLength={120} autoFocus />
              <Input name="contact" label={t.team.contact} hint={t.team.contactHint} required ltr inputMode="email" autoComplete="off" error={errors.contact} />
            </div>
          )}

          <fieldset>
            <legend className="text-sm font-medium text-ink">{t.team.roles}</legend>
            <p className="mt-1 text-xs text-ink2">{t.team.rolesHint}</p>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {TEAM_ROLES.map((r) => {
                const on = roles.includes(r);
                const locked = r === 'TEACHER' && teacherLocked && !on;
                return (
                  <label
                    key={r}
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-base',
                      'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus',
                      on ? 'border-accent bg-accent-soft ring-1 ring-accent' : 'border-line2 bg-card hover:bg-card2',
                      locked && 'cursor-not-allowed border-dashed bg-card2 hover:bg-card2',
                    )}
                  >
                    <input type="checkbox" className="sr-only" checked={on} disabled={locked} onChange={() => toggleRole(r)} aria-labelledby={`role-${r}-name`} aria-describedby={`role-${r}`} />
                    <span aria-hidden className={cn('mt-0.5 flex size-4.5 shrink-0 items-center justify-center rounded-xs border-2', on ? 'border-accent-strong bg-accent-strong text-btn-ink' : 'border-line2')}>
                      {on && <Check className="size-3" strokeWidth={3} />}
                    </span>
                    <span className="min-w-0">
                      <span id={`role-${r}-name`} className="block text-sm font-medium text-ink">{t.roles[r]}</span>
                      <span id={`role-${r}`} className="mt-0.5 block text-xs leading-relaxed text-ink2">{locked ? t.team.teacherLimit : t.team[`role${r}`]}</span>
                    </span>
                  </label>
                );
              })}
            </div>
            {errors.roles && <p role="alert" className="mt-2 text-sm text-danger">{errors.roles}</p>}
          </fieldset>

          {multiBranch && (
            <fieldset>
              <legend className="text-sm font-medium text-ink">{t.team.access}</legend>
              {owner ? (
                <p className="mt-2 text-sm text-ink2">{t.team.ownerAllBranches}</p>
              ) : (
                <>
                  <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                    <AccessOption on={all} onSelect={() => setAll(true)} title={t.team.accessAll} body={t.team.accessAllBody} />
                    <AccessOption on={!all} onSelect={() => setAll(false)} title={t.team.accessSome} body={t.team.accessSomeBody} />
                  </div>
                  {!all && (
                    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 rounded-xl border border-line bg-card2/50 p-3.5">
                      {branches.map((b) => (
                        <label key={b.id} className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink">
                          <input
                            type="checkbox"
                            className="size-4.5 cursor-pointer rounded-xs accent-[var(--accent-strong)]"
                            checked={picked.includes(b.id)}
                            onChange={() => setPicked((l) => (l.includes(b.id) ? l.filter((x) => x !== b.id) : [...l, b.id]))}
                          />
                          {b.name}
                        </label>
                      ))}
                    </div>
                  )}
                  {errors.branches && <p role="alert" className="mt-2 text-sm text-danger">{errors.branches}</p>}
                </>
              )}
            </fieldset>
          )}
        </form>
      )}
    </Modal>
  );
}

function AccessOption({ on, onSelect, title, body }: { on: boolean; onSelect: () => void; title: string; body: string }) {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-base',
        'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus',
        on ? 'border-accent bg-accent-soft ring-1 ring-accent' : 'border-line2 bg-card hover:bg-card2',
      )}
    >
      <input type="radio" name="branch-access" className="sr-only" checked={on} onChange={onSelect} />
      <span aria-hidden className={cn('mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border-2', on ? 'border-accent-strong' : 'border-line2')}>
        {on && <span className="size-1.5 rounded-full bg-accent-strong" />}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-ink">{title}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-ink2">{body}</span>
      </span>
    </label>
  );
}

/* ─── One-time password ────────────────────────────────────────── */

function PasswordDialog({ dialog, onClose }: { dialog: { name: string; login: string; password: string } | null; onClose: () => void }) {
  const { t, f } = usePrefs();
  const [copied, setCopied] = useState(false);
  useEffect(() => { setCopied(false); }, [dialog]);
  let body: ReactNode = null;
  if (dialog) {
    body = (
      <div className="flex flex-col gap-4">
        {dialog.login && (
          <p className="text-sm text-ink2">{t.team.loginWith} <bdi dir="ltr" className="font-medium text-ink">{dialog.login}</bdi></p>
        )}
        <div>
          <p className="text-sm font-medium text-ink">{t.team.passwordLabel}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-line2 bg-card2 p-2 ps-4">
            <code dir="ltr" className="tabular min-w-0 flex-1 whitespace-nowrap text-lg font-semibold tracking-wide text-ink">{dialog.password}</code>
            <Button
              size="sm"
              iconStart={copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              onClick={async () => { await navigator.clipboard?.writeText(dialog.password).catch(() => undefined); setCopied(true); }}
            >
              {copied ? t.team.copied : t.team.copy}
            </Button>
          </div>
          <p aria-live="polite" className="sr-only">{copied ? t.team.copied : ''}</p>
        </div>
      </div>
    );
  }
  return (
    <Modal
      open={!!dialog}
      onClose={onClose}
      size="sm"
      title={dialog ? f(t.team.passwordTitle, { name: dialog.name }) : ''}
      description={t.team.passwordBody}
      footer={<Button variant="primary" onClick={onClose}>{t.team.done}</Button>}
    >
      {body}
    </Modal>
  );
}
