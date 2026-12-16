'use client';

import { useId, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, CirclePause, History, Pencil, Phone, Power, ShieldCheck, Star, Trash2, UserPlus, Users } from 'lucide-react';
import { normalizeEgMobile, translateError, type Grade, type GuardianRelation } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { Avatar, Badge, Button, Card, CardHeader, IconButton, Input, Modal, Select, useToast } from '@/components/ui';
import { cn } from '@/lib/cn';
import { ChipRadios, ContactButtons, RELATIONS, StudentCode, StudentStatus, useGradeLabel, useGradeOptions, useGuardianLookup, useRelationLabel } from './common';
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
  const { t, f, date, locale } = usePrefs();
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

  return (
    <>
      <nav aria-label={t.student.back} className="mb-4">
        <Link href={routes.list} className="inline-flex items-center gap-1.5 rounded-sm text-sm text-ink2 hover:text-brand focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-focus/30">
          <ArrowLeft aria-hidden className="flip-rtl size-4" />{t.student.back}
        </Link>
      </nav>

      <header className="surface mb-6 flex flex-wrap items-center gap-4 rounded-2xl p-5 sm:gap-5 sm:p-6">
        <Avatar name={s.name} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="display min-w-0 text-xl font-semibold text-ink [overflow-wrap:anywhere] sm:text-2xl">{s.name}</h1>
            <StudentCode code={s.code} />
          </div>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink2">
            <span>{gradeLabel(s.grade)}</span>
            {multiBranch && <><span aria-hidden>·</span><span>{s.branchName}</span></>}
            <span aria-hidden>·</span>
            <StudentStatus active={s.active} />
          </p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <Button iconStart={<Pencil className="size-4" />} onClick={() => setDialog({ kind: 'edit' })}>{t.student.edit}</Button>
          {s.active ? (
            <Button variant="ghost" iconStart={<Power className="size-4" />} onClick={() => setDialog({ kind: 'deactivate' })}>{t.student.deactivate}</Button>
          ) : (
            <Button variant="primary" loading={busy} onClick={async () => toastError(await run(() => actions.setActive(true), f(t.student.activated, { name: s.name })))}>
              {t.student.activate}
            </Button>
          )}
        </div>
      </header>

      {!s.active && (
        <p role="status" className="mb-6 flex items-start gap-3 rounded-2xl border border-warning/30 bg-warning-soft p-4 text-sm text-ink">
          <CirclePause aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />{t.student.inactiveBanner}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-8">
          <Card padded={false}>
            <div className="p-5 pb-0 sm:p-6 sm:pb-0">
              <CardHeader
                icon={<Users />} title={t.student.guardians}
                action={s.guardians.length < 3 && <Button size="sm" iconStart={<UserPlus className="size-4" />} onClick={() => setDialog({ kind: 'addGuardian' })}>{t.common.add}</Button>}
                className="mb-3"
              />
            </div>
            <ul className="divide-y divide-line">
              {s.guardians.map((g) => (
                <li key={g.id} className="flex flex-wrap items-center gap-3 px-5 py-4 sm:px-6">
                  <Avatar name={g.name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-ink [overflow-wrap:anywhere]">{g.name}</span>
                      <Badge size="sm">{relationLabel(g.relation)}</Badge>
                      {g.primary && <Badge size="sm" tone="info" icon={<Star className="size-3" />}>{t.student.primary}</Badge>}
                    </p>
                    <p className="mt-0.5 text-sm text-ink2"><bdi dir="ltr" className="tabular">{g.phone}</bdi></p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <ContactButtons name={g.name} phone={g.phone} />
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
          </Card>

          <Card>
            <CardHeader icon={<Pencil />} title={t.student.details} action={<Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'edit' })}>{t.common.edit}</Button>} />
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <Detail label={t.students.grade}>{gradeLabel(s.grade)}</Detail>
              {multiBranch && <Detail label={t.student.branch}>{s.branchName}</Detail>}
              <Detail label={t.student.studentPhone}>{s.phone ? <bdi dir="ltr" className="tabular">{s.phone}</bdi> : null}</Detail>
              <Detail label={t.student.school}>{s.school}</Detail>
              <Detail label={t.student.notes} wide>{s.notes ? <span className="whitespace-pre-line">{s.notes}</span> : null}</Detail>
            </dl>
          </Card>
        </div>

        <aside className="flex min-w-0 flex-col gap-6 lg:col-span-4">
          <Card>
            <CardHeader icon={<Users />} title={t.student.siblings} className="mb-3" />
            {s.siblings.length ? (
              <ul className="flex flex-col gap-2">
                {s.siblings.map((x) => (
                  <li key={x.id}>
                    <Link href={routes.profile(x.id)} className="flex items-center gap-3 rounded-xl border border-line p-3 transition-base hover:border-ink3 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-focus/30">
                      <Avatar name={x.name} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-ink">{x.name}</span>
                        {!x.active && <span className="text-xs text-warning">{t.students.inactive}</span>}
                      </span>
                      <StudentCode code={x.code} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink2">{t.student.noSiblings}</p>
            )}
          </Card>

          <Card>
            <CardHeader icon={<History />} title={t.student.history} className="mb-3" />
            <ul className="flex flex-col gap-3 text-sm">
              <li className="flex gap-3">
                <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
                <span>
                  <span className="block text-ink">{f(t.student.consentOn, { date: date(new Date(s.consentAt), { dateStyle: 'medium' }) })}</span>
                  {s.consentBy && <span className="block text-ink2">{f(t.student.by, { name: s.consentBy })}</span>}
                </span>
              </li>
              <li className="flex gap-3">
                <UserPlus aria-hidden className="mt-0.5 size-4 shrink-0 text-ink2" />
                <span>
                  <span className="block text-ink">{f(t.student.registered, { date: date(new Date(s.createdAt), { dateStyle: 'medium' }) })}</span>
                  {s.createdBy && <span className="block text-ink2">{f(t.student.by, { name: s.createdBy })}</span>}
                </span>
              </li>
            </ul>
          </Card>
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

function Detail({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  const { t } = usePrefs();
  return (
    <div className={cn('min-w-0', wide && 'sm:col-span-2')}>
      <dt className="text-sm text-ink2">{label}</dt>
      <dd className="mt-0.5 text-md text-ink [overflow-wrap:anywhere]">{children ?? <span className="text-ink2">{t.student.none}</span>}</dd>
    </div>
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

