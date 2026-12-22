'use client';

import { useId, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { CalendarDays, Hash, CirclePause, GraduationCap, HeartHandshake, History, IdCard, LayoutGrid, MapPin, MessageCircle, Pencil, Phone, Power, ShieldCheck, Star, Trash2, UserPlus, Users } from 'lucide-react';
import { normalizeEgMobile, translateError, type Grade, type GuardianRelation } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { AttentionBar, Avatar, Breadcrumbs, Button, FieldRows, IconButton, Input, KpiCard, Modal, Pill, SectionCard, Select, buttonClass, useToast } from '@/components/ui';
import { telHref, whatsappHref } from '@/lib/contact';
import { cn } from '@/lib/cn';
import { StudentGroupsCard } from './student-groups';
import { StudentAttendanceCard } from '@/components/attendance/student-attendance';
import { StudentDuesCard } from '@/components/finance/student-dues';
import { ChipRadios, ContactButtons, RELATIONS, StudentCode, useGradeLabel, useGradeOptions, useGuardianLookup, useRelationLabel } from './common';
import type { ProfileActions, Result, StudentBranch, StudentDetail, StudentGuardian, StudentRoutes } from './types';

type Dialog =
  | { kind: 'edit' }
  | { kind: 'deactivate' }
  | { kind: 'addGuardian' }
  | { kind: 'editGuardian'; guardian: StudentGuardian }
  | { kind: 'unlink'; guardian: StudentGuardian }
  | null;

/**
 * W4 — student profile (Detail template): header with name, code, grade, status and actions; guardians
 * with call/WhatsApp; details; siblings and the consent/registration history. Groups, attendance and
 * payments join this page with their slices. Pure view: data + actions come from the container.
 */
export function StudentProfile({ student, branches, actions, routes, onChange }: {
  student: StudentDetail; branches: StudentBranch[]; actions: ProfileActions; routes: StudentRoutes; onChange: (s: StudentDetail) => void;
}) {
  const { t, f, date, num, locale } = usePrefs();
  const { show } = useToast();
  const gradeLabel = useGradeLabel();
  const relationLabel = useRelationLabel();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const multiBranch = branches.length > 1;
  const s = student;

  const closeIf = (...kinds: NonNullable<Dialog>['kind'][]) => () => setDialog((d) => (d && kinds.includes(d.kind) ? null : d));

  /** Runs a mutation; on success re-renders with the fresh student and shows `done`. */
  async function run(call: () => Promise<Result<StudentDetail>>, done: string): Promise<Result<StudentDetail>> {
    setBusy(true);
    const r = await call();
    setBusy(false);
    if (r.ok) { onChange(r.data); setDialog(null); show({ tone: 'success', title: done }); }
    return r;
  }
  const toastError = (r: Result<unknown>) => { if (!r.ok) show({ tone: 'error', title: translateError(r.code, locale) }); };

  const primary = s.guardians.find((g) => g.primary) ?? s.guardians[0];
  const day = (iso: string) => date(new Date(iso), { dateStyle: 'medium' });

  return (
    <>
      <section aria-labelledby="student-name" className="surface relative mb-5 overflow-hidden rounded-2xl">
        <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_100%_0%,var(--glow-accent),transparent_55%)] ltr:bg-[radial-gradient(120%_90%_at_0%_0%,var(--glow-accent),transparent_55%)]" />
        <div className="relative flex flex-col gap-5 p-5 sm:p-7">
          <Breadcrumbs items={[{ label: t.nav.students, href: routes.list }, { label: s.name }]} />
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-center gap-4 sm:gap-5">
              <span className="rounded-full p-1 ring-2 ring-accent/40 ring-offset-2 ring-offset-card"><Avatar name={s.name} size="lg" /></span>
              <div className="min-w-0">
                <h1 id="student-name" className="display text-2xl font-semibold leading-tight text-ink [overflow-wrap:anywhere] sm:text-3xl">{s.name}</h1>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <StudentCode code={s.code} />
                  <Pill tone="info" dot={false} icon={<GraduationCap aria-hidden className="size-3.5" />}>{gradeLabel(s.grade)}</Pill>
                  {s.active ? <Pill tone="success">{t.students.active}</Pill> : <Pill tone="warning">{t.students.inactive}</Pill>}
                  {multiBranch && <Pill tone="neutral" dot={false} icon={<MapPin aria-hidden className="size-3.5" />}>{s.branchName}</Pill>}
                </div>
                {primary && (
                  <p className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink2">
                    <Phone aria-hidden className="size-3.5" />
                    <span>{t.student.primary}:</span>
                    <span className="font-medium text-ink">{primary.name}</span>
                    <bdi dir="ltr" className="tabular">{primary.phone}</bdi>
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 max-sm:[&>*]:grow">
              {primary && <ContactActions name={primary.name} phone={primary.phone} />}
              <Button variant="primary" iconStart={<Pencil className="size-4" />} onClick={() => setDialog({ kind: 'edit' })}>{t.student.edit}</Button>
            </div>
          </div>
        </div>
      </section>

      {!s.active && (
        <div className="mb-5">
          <AttentionBar icon={<CirclePause />} title={t.student.inactiveTitle} text={t.student.inactiveBanner}>
            <Button variant="primary" loading={busy} iconStart={<Power className="size-4" />}
              onClick={async () => toastError(await run(() => actions.setActive(true), f(t.student.activated, { name: s.name })))}>
              {t.student.activate}
            </Button>
          </AttentionBar>
        </div>
      )}

      <dl aria-label={t.student.summaryLabel} className="mb-6 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <KpiCard icon={<Users />} label={t.student.guardians} value={num(s.guardians.length)} line={primary ? f(t.student.kpiPrimary, { name: primary.name }) : undefined} />
        <KpiCard icon={<HeartHandshake />} label={t.student.siblings} value={num(s.siblings.length)} line={s.siblings.length ? s.siblings.map((x) => x.name.split(' ')[0]).join('، ') : t.student.kpiNoSiblings} />
        <KpiCard icon={<CalendarDays />} label={t.student.kpiSince} value={date(new Date(s.createdAt), { month: 'short' })} line={[date(new Date(s.createdAt), { year: 'numeric' }), s.createdBy ? f(t.student.by, { name: s.createdBy }) : null].filter(Boolean).join(' · ')} />
        {actions.groups ? (
          <KpiCard icon={<LayoutGrid />} label={t.student.kpiGroups} value={num(s.groups.length)}
            line={s.groups.length ? f(t.student.kpiGroupsLine, { count: num(s.groups.reduce((n, g) => n + g.slots.length, 0)) }) : t.student.kpiNoGroups} />
        ) : (
          <KpiCard icon={<Hash />} label={t.students.code} value={String(s.code)} line={t.student.kpiCodeLine} />
        )}
      </dl>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-8">
          <SectionCard
            icon={<Users />} title={t.student.guardians} description={t.student.guardiansBody} padded={false}
            trailing={s.guardians.length < 3 && <Button size="sm" iconStart={<UserPlus className="size-4" />} onClick={() => setDialog({ kind: 'addGuardian' })}>{t.student.addGuardianShort}</Button>}
          >
            <ul className="divide-y divide-line">
              {s.guardians.map((g) => (
                <li key={g.id} className="flex flex-wrap items-center gap-4 px-5 py-4 sm:px-6">
                  <Avatar name={g.name} />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink [overflow-wrap:anywhere]">{g.name}</span>
                      <Pill tone="neutral" dot={false}>{relationLabel(g.relation)}</Pill>
                      {g.primary && <Pill tone="accent" dot={false} icon={<Star aria-hidden className="size-3" />}>{t.student.primary}</Pill>}
                    </p>
                    <p className="mt-1 text-sm text-ink2"><bdi dir="ltr" className="tabular">{g.phone}</bdi></p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <ContactButtons name={g.name} phone={g.phone} />
                    <span aria-hidden className="mx-1 h-6 w-px bg-line" />
                    {!g.primary && (
                      <IconButton size="sm" label={f(t.student.setPrimary, { name: g.name })} icon={<Star className="size-4" />} disabled={busy}
                        onClick={async () => toastError(await run(() => actions.setPrimary(g.id), t.student.saved))} />
                    )}
                    <IconButton size="sm" label={f(t.student.editGuardian, { name: g.name })} icon={<Pencil className="size-4" />} onClick={() => setDialog({ kind: 'editGuardian', guardian: g })} />
                    {s.guardians.length > 1 && (
                      <IconButton size="sm" label={f(t.student.unlink, { name: g.name })} icon={<Trash2 className="size-4" />} onClick={() => setDialog({ kind: 'unlink', guardian: g })} />
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {s.guardians.length >= 3 && <p className="border-t border-line px-6 py-3 text-sm text-ink2">{t.student.guardianLimit}</p>}
          </SectionCard>

          {actions.groups && routes.group && <StudentGroupsCard student={s} actions={actions.groups} groupHref={routes.group} onChange={onChange} />}

          {actions.dues && <StudentDuesCard load={actions.dues.load} routes={actions.dues.routes} />}
          {actions.attendance && <StudentAttendanceCard load={actions.attendance.month} thisMonth={actions.attendance.thisMonth} sessionHref={routes.session} />}

          <SectionCard icon={<IdCard />} title={t.student.details} description={t.student.detailsBody} padded={false}
            trailing={<Button size="sm" variant="ghost" iconStart={<Pencil className="size-4" />} onClick={() => setDialog({ kind: 'edit' })}>{t.common.edit}</Button>}>
            <FieldRows
              empty={t.student.none}
              fields={[
                { label: t.students.grade, value: gradeLabel(s.grade) },
                ...(multiBranch ? [{ label: t.student.branch, value: s.branchName }] : []),
                { label: t.student.studentPhone, value: s.phone, ltr: true },
                { label: t.student.school, value: s.school },
              ]}
            />
            <div className="px-5 py-4 sm:px-6">
              <p className="text-sm text-ink2">{t.student.notes}</p>
              <p className={cn('mt-1 whitespace-pre-line text-md', s.notes ? 'text-ink' : 'text-ink2')}>{s.notes ?? t.student.none}</p>
            </div>
          </SectionCard>
        </div>

        <aside className="flex min-w-0 flex-col gap-6 lg:sticky lg:top-24 lg:col-span-4">
          <SectionCard icon={<HeartHandshake />} title={t.student.siblings}>
            {s.siblings.length ? (
              <ul className="flex flex-col gap-2">
                {s.siblings.map((x) => (
                  <li key={x.id}>
                    <Link href={routes.profile(x.id)} className="flex items-center gap-3 rounded-xl border border-line p-3 transition-base hover:border-accent/50 hover:bg-accent-soft/40 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-focus/30">
                      <Avatar name={x.name} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-ink">{x.name}</span>
                        {!x.active && <span className="text-xs text-warning">{t.students.inactive}</span>}
                      </span>
                      <StudentCode code={x.code} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-xl border border-dashed border-line2 px-4 py-5 text-center text-sm text-ink2">{t.student.noSiblings}</p>
            )}
          </SectionCard>

          <SectionCard icon={<History />} title={t.student.history}>
            <ol className="relative flex flex-col gap-5 ps-5 before:absolute before:inset-y-1.5 before:start-1.5 before:w-px before:bg-line">
              <TimelineItem tone="success" title={t.student.timelineConsent} at={day(s.consentAt)} by={s.consentBy} />
              <TimelineItem tone="accent" title={t.student.timelineRegistered} at={day(s.createdAt)} by={s.createdBy} />
            </ol>
          </SectionCard>

          <SectionCard icon={<Power />} title={t.student.statusCard}>
            <p className="mb-4 text-sm text-ink2">{s.active ? t.student.statusActiveBody : t.student.inactiveBanner}</p>
            {s.active ? (
              <Button variant="danger" size="sm" iconStart={<Power className="size-4" />} onClick={() => setDialog({ kind: 'deactivate' })}>{t.student.deactivate}</Button>
            ) : null}
          </SectionCard>
        </aside>
      </div>

      <EditProfileDialog
        open={dialog?.kind === 'edit'} student={s} branches={branches} busy={busy} onClose={closeIf('edit')}
        onSave={(d) => run(() => actions.update(d), t.student.saved)}
      />

      <Modal
        open={dialog?.kind === 'deactivate'} onClose={closeIf('deactivate')} size="sm"
        title={f(t.student.deactivateTitle, { name: s.name })} description={t.student.deactivateBody}
        footer={<>
          <Button onClick={() => setDialog(null)}>{t.common.cancel}</Button>
          <Button variant="danger" loading={busy} iconStart={<Power className="size-4" />}
            onClick={async () => toastError(await run(() => actions.setActive(false), f(t.student.deactivated, { name: s.name })))}>
            {t.student.deactivate}
          </Button>
        </>}
      />

      <Modal
        open={dialog?.kind === 'unlink'} onClose={closeIf('unlink')} size="sm"
        title={dialog?.kind === 'unlink' ? f(t.student.unlinkTitle, { name: dialog.guardian.name }) : ''} description={t.student.unlinkBody}
        footer={dialog?.kind === 'unlink' && <>
          <Button onClick={() => setDialog(null)}>{t.common.cancel}</Button>
          <Button variant="danger" loading={busy} iconStart={<Trash2 className="size-4" />}
            onClick={async () => toastError(await run(() => actions.unlinkGuardian(dialog.guardian.id), f(t.student.guardianRemoved, { name: dialog.guardian.name })))}>
            {t.student.unlinkConfirm}
          </Button>
        </>}
      />

      <GuardianDialog
        open={dialog?.kind === 'addGuardian' || dialog?.kind === 'editGuardian'}
        guardian={dialog?.kind === 'editGuardian' ? dialog.guardian : undefined}
        studentName={s.name}
        studentId={s.id}
        siblings={s.siblings.length}
        busy={busy}
        lookup={actions.lookupGuardian}
        onClose={closeIf('addGuardian', 'editGuardian')}
        onSave={(d) =>
          dialog?.kind === 'editGuardian'
            ? run(() => actions.updateGuardian(dialog.guardian.id, d), f(t.student.guardianSaved, { name: d.name }))
            : run(() => actions.linkGuardian(d), f(t.student.guardianAdded, { name: d.name }))
        }
      />
    </>
  );
}

function TimelineItem({ tone, title, at, by }: { tone: 'success' | 'accent'; title: string; at: string; by: string | null }) {
  const { t, f } = usePrefs();
  return (
    <li className="relative">
      <span aria-hidden className={cn('absolute -start-5 top-1.5 size-3 rounded-full ring-4 ring-card', tone === 'success' ? 'bg-success' : 'bg-accent-strong')} />
      <p className="font-semibold text-ink">{title}</p>
      <p className="mt-0.5 text-sm text-ink2">{at}{by ? ` · ${f(t.student.by, { name: by })}` : ''}</p>
    </li>
  );
}

/** Labeled call / WhatsApp buttons for the page header. */
function ContactActions({ name, phone }: { name: string; phone: string }) {
  const { t, f } = usePrefs();
  const tel = telHref(phone);
  const wa = whatsappHref(phone);
  if (!tel || !wa) return null;
  return (
    <>
      <a href={tel} className={buttonClass('secondary')} aria-label={f(t.student.call, { name })}><Phone aria-hidden className="size-4" />{t.student.callShort}</a>
      <a href={wa} target="_blank" rel="noopener noreferrer" className={buttonClass('secondary')} aria-label={f(t.student.whatsapp, { name })}>
        <MessageCircle aria-hidden className="size-4" />{t.student.whatsappShort}
      </a>
    </>
  );
}

function EditProfileDialog({ open, student, branches, busy, onClose, onSave }: {
  open: boolean; student: StudentDetail; branches: StudentBranch[]; busy: boolean; onClose: () => void;
  onSave: (d: { name: string; grade: Grade; branchId: string; phone: string; school: string; notes: string }) => Promise<Result<StudentDetail>>;
}) {
  const { t, f, locale } = usePrefs();
  const gradeOptions = useGradeOptions();
  const formId = useId();
  const [errors, setErrors] = useState<{ name?: string; phone?: string; form?: string }>({});
  // Branch choices: active ones, plus the current one even if it was switched off.
  const branchOptions = branches.filter((b) => b.active || b.id === student.branchId).map((b) => ({ value: b.id, label: b.name }));

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const get = (k: string) => String(d.get(k) ?? '').trim();
    const next = { name: get('name'), grade: get('grade') as Grade, branchId: get('branchId') || student.branchId, phone: get('phone'), school: get('school'), notes: get('notes') };
    const errs = {
      name: next.name.split(/\s+/).filter(Boolean).length < 2 ? t.student.nameRequired : undefined,
      phone: next.phone && !normalizeEgMobile(next.phone) ? t.student.phoneInvalid : undefined,
    };
    setErrors(errs);
    if (errs.name || errs.phone) return;
    const r = await onSave(next);
    if (!r.ok) setErrors(r.fields?.phone ? { phone: t.student.phoneInvalid } : { form: translateError(r.code, locale) });
  }

  return (
    <Modal
      open={open} onClose={() => { setErrors({}); onClose(); }} size="lg" title={f(t.student.editTitle, { name: student.name })}
      footer={<>
        <Button onClick={onClose}>{t.common.cancel}</Button>
        <Button type="submit" form={formId} variant="primary" loading={busy}>{t.common.save}</Button>
      </>}
    >
      {open && (
        <form id={formId} noValidate onSubmit={submit} className="grid gap-5 sm:grid-cols-2">
          <Input name="name" label={t.student.fullName} required maxLength={120} defaultValue={student.name} error={errors.name} className="sm:col-span-2" />
          <Select name="grade" label={t.students.grade} required options={gradeOptions} defaultValue={student.grade} />
          {branchOptions.length > 1 && <Select name="branchId" label={t.student.branch} required options={branchOptions} defaultValue={student.branchId} />}
          <Input name="phone" label={t.student.studentPhone} optionalLabel={t.common.optional} ltr inputMode="tel" defaultValue={student.phone ?? ''} error={errors.phone} />
          <Input name="school" label={t.student.school} optionalLabel={t.common.optional} maxLength={120} defaultValue={student.school ?? ''} />
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label htmlFor={`${formId}-notes`} className="text-sm font-medium text-ink">{t.student.notes}</label>
            <textarea id={`${formId}-notes`} name="notes" rows={3} maxLength={500} defaultValue={student.notes ?? ''}
              className="w-full rounded-sm border border-line2 bg-card px-3.5 py-2.5 text-md text-ink shadow-sm hover:border-ink3 focus:border-focus focus:outline-none focus:ring-3 focus:ring-focus/20" />
          </div>
          {errors.form && <p role="alert" className="text-sm text-danger sm:col-span-2">{errors.form}</p>}
        </form>
      )}
    </Modal>
  );
}

function GuardianDialog({ open, guardian, studentName, studentId, siblings, busy, lookup, onClose, onSave }: {
  open: boolean; guardian?: StudentGuardian; studentName: string; studentId: string; siblings: number; busy: boolean;
  lookup: ProfileActions['lookupGuardian']; onClose: () => void;
  onSave: (d: { name: string; phone: string; relation: GuardianRelation; primary?: boolean }) => Promise<Result<StudentDetail>>;
}) {
  const { t, f } = usePrefs();
  return (
    <Modal
      open={open} onClose={onClose} size="md"
      title={guardian ? f(t.student.editGuardianTitle, { name: guardian.name }) : f(t.student.addGuardianTitle, { name: studentName })}
      description={guardian && siblings > 0 ? f(t.student.sharedGuardian, { count: String(siblings) }) : undefined}
    >
      {open && <GuardianForm key={guardian?.id ?? `new-${studentId}`} guardian={guardian} busy={busy} lookup={lookup} onCancel={onClose} onSave={onSave} />}
    </Modal>
  );
}

function GuardianForm({ guardian, busy, lookup, onCancel, onSave }: {
  guardian?: StudentGuardian; busy: boolean; lookup: ProfileActions['lookupGuardian']; onCancel: () => void;
  onSave: (d: { name: string; phone: string; relation: GuardianRelation; primary?: boolean }) => Promise<Result<StudentDetail>>;
}) {
  const { t, f, locale } = usePrefs();
  const relationLabel = useRelationLabel();
  const [phone, setPhone] = useState(guardian?.phone ?? '');
  const [name, setName] = useState(guardian?.name ?? '');
  const [relation, setRelation] = useState<GuardianRelation>(guardian?.relation ?? 'MOTHER');
  const [primary, setPrimary] = useState(false);
  const [errors, setErrors] = useState<{ phone?: string; name?: string; form?: string }>({});
  // Adding: a known number links the existing guardian (their recorded name is kept).
  const { match } = useGuardianLookup(guardian ? '' : phone, lookup);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const normalized = normalizeEgMobile(phone);
    const errs = { phone: normalized ? undefined : t.student.phoneInvalid, name: match || name.trim().length >= 2 ? undefined : t.student.guardianNameRequired };
    setErrors(errs);
    if (errs.phone || errs.name) return;
    const r = await onSave({ name: match?.name ?? name.trim(), phone: normalized!, relation, ...(guardian ? {} : { primary }) });
    if (!r.ok) {
      if (r.code === 'GUARDIAN_PHONE_TAKEN' || r.code === 'CONFLICT' || r.fields?.phone) setErrors({ phone: translateError(r.code, locale) });
      else setErrors({ form: translateError(r.code, locale) });
    }
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5 pb-2">
      <Input label={t.student.guardianPhone} required ltr inputMode="tel" autoFocus placeholder="01xxxxxxxxx" value={phone} error={errors.phone}
        iconStart={<Phone />} onChange={(e) => { setPhone(e.target.value); setErrors({}); }} />
      {match ? (
        <p role="status" className="rounded-xl border border-success/30 bg-success-soft p-3 text-sm font-medium text-ink">{f(t.student.existingGuardian, { name: match.name })}</p>
      ) : (
        <Input label={t.student.guardianName} required maxLength={120} value={name} error={errors.name} onChange={(e) => { setName(e.target.value); setErrors({}); }} />
      )}
      <ChipRadios name="guardian-relation" label={t.student.relation} value={relation} options={RELATIONS.map((r) => ({ value: r, label: relationLabel(r) }))} onChange={setRelation} />
      {!guardian && (
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={primary} onChange={(e) => setPrimary(e.target.checked)} className="size-4.5 accent-[var(--accent-strong)]" />
          {t.student.makePrimary}
        </label>
      )}
      {errors.form && <p role="alert" className="text-sm text-danger">{errors.form}</p>}
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button onClick={onCancel}>{t.common.cancel}</Button>
        <Button type="submit" variant="primary" loading={busy}>{t.common.save}</Button>
      </div>
    </form>
  );
}

/** Link to a student's profile with the code, used by the list. */
export function StudentLink({ id, name, routes, className }: { id: string; name: string; routes: StudentRoutes; className?: string }) {
  return <Link href={routes.profile(id)} className={cn('font-medium text-ink hover:text-brand hover:underline', className)}>{name}</Link>;
}

