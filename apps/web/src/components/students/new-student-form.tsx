'use client';

import { useEffect, useId, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { CircleCheck, Plus, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { normalizeEgMobile, translateError, type Grade, type GuardianRelation } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { PageHeader } from '@/components/shell/app-shell';
import { Button, Card, FormLayout, FormSection, IconButton, Input, Kbd, Modal, Select, buttonClass, useToast, type FormStep } from '@/components/ui';
import { cn } from '@/lib/cn';
import { ChipRadios, RELATIONS, StudentCode, useGradeLabel, useGradeOptions, useGuardianLookup, useRelationLabel } from './common';
import type { GuardianMatch, NewStudentActions, NewStudentInput, StudentBranch, StudentDetail, StudentRoutes } from './types';

interface GuardianDraft { key: number; phone: string; name: string; relation: GuardianRelation }
type Errors = Record<string, string | undefined>;
type Duplicate = { code: number; studentId?: string; name?: string; active?: boolean };

let keySeq = 0;
const blankGuardian = (relation: GuardianRelation = 'FATHER'): GuardianDraft => ({ key: ++keySeq, phone: '', name: '', relation });

/**
 * W5 — new student (Form template, one page for the ≤ 90 s front-desk target): student → guardian(s)
 * found by mobile (siblings link automatically) → consent → save, then the code is shown. Pure view.
 */
export function NewStudentForm({ branches, defaultBranchId, actions, routes }: {
  branches: StudentBranch[]; defaultBranchId?: string; actions: NewStudentActions; routes: StudentRoutes;
}) {
  const { t, f, locale } = usePrefs();
  const { show } = useToast();
  const gradeLabel = useGradeLabel();
  const gradeOptions = useGradeOptions();
  const formId = useId();
  const usable = branches.filter((b) => b.active);

  const [name, setName] = useState('');
  const [grade, setGrade] = useState<Grade | ''>('');
  const [branchId, setBranchId] = useState(defaultBranchId && usable.some((b) => b.id === defaultBranchId) ? defaultBranchId : (usable[0]?.id ?? ''));
  const [more, setMore] = useState(false);
  const [phone, setPhone] = useState('');
  const [school, setSchool] = useState('');
  const [notes, setNotes] = useState('');
  const [guardians, setGuardians] = useState<GuardianDraft[]>(() => [blankGuardian()]);
  const [primaryKey, setPrimaryKey] = useState<number>(() => guardians[0]!.key);
  const [matches, setMatches] = useState<Record<number, GuardianMatch | null | undefined>>({});
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [duplicate, setDuplicate] = useState<Duplicate | null>(null);
  const [saved, setSaved] = useState<StudentDetail | null>(null);
  const [focusTick, setFocusTick] = useState(0);

  // After a failed submit (once the errors are rendered), move focus to the first invalid field.
  useEffect(() => {
    if (focusTick) document.querySelector<HTMLElement>(`[id="${formId}"] [aria-invalid="true"]`)?.focus();
  }, [focusTick, formId]);

  const patch = (key: number, p: Partial<GuardianDraft>) => setGuardians((l) => l.map((g) => (g.key === key ? { ...g, ...p } : g)));

  /** Save can come before the debounced guardian lookup answers: finish those lookups first. */
  async function settleMatches(): Promise<typeof matches> {
    const found = { ...matches };
    await Promise.all(guardians.map(async (g) => {
      const p = normalizeEgMobile(g.phone);
      if (!p || found[g.key] !== undefined) return;
      const r = await actions.lookupGuardian(p);
      found[g.key] = r.ok ? r.data : null;
    }));
    setMatches(found);
    return found;
  }

  function validate(matches: Record<number, GuardianMatch | null | undefined>): Errors {
    const e: Errors = {};
    if (name.trim().split(/\s+/).filter(Boolean).length < 2) e.name = t.student.nameRequired;
    if (!grade) e.grade = t.student.gradeRequired;
    if (phone.trim() && !normalizeEgMobile(phone)) e.phone = t.student.phoneInvalid;
    const seen = new Set<string>();
    guardians.forEach((g, i) => {
      const p = normalizeEgMobile(g.phone);
      if (!p) e[`g${i}.phone`] = t.student.phoneInvalid;
      else if (seen.has(p)) e[`g${i}.phone`] = t.student.phoneTwice;
      else seen.add(p);
      if (!matches[g.key] && g.name.trim().length < 2) e[`g${i}.name`] = t.student.guardianNameRequired;
    });
    if (!consent) e.consent = t.student.consentRequired;
    return e;
  }

  async function submit(allowDuplicate = false) {
    if (busy) return;
    setBusy(true);
    const settled = await settleMatches();
    setBusy(false);
    const e = validate(settled);
    setErrors(e);
    if (Object.values(e).some(Boolean)) { setFocusTick((n) => n + 1); return; }
    const input: NewStudentInput = {
      name: name.trim(),
      grade: grade as Grade,
      branchId,
      ...(phone.trim() ? { phone: phone.trim() } : {}),
      ...(school.trim() ? { school: school.trim() } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      guardians: guardians.map((g) => ({
        name: settled[g.key]?.name ?? g.name.trim(),
        phone: normalizeEgMobile(g.phone)!,
        relation: g.relation,
        primary: g.key === primaryKey,
      })),
      consent,
      ...(allowDuplicate ? { allowDuplicate: true } : {}),
    };
    setBusy(true);
    const r = await actions.create(input);
    setBusy(false);
    if (r.ok) { setDuplicate(null); setSaved(r.data); return; }
    if (r.code === 'POSSIBLE_DUPLICATE_STUDENT') { setDuplicate((r.details ?? { code: 0 }) as Duplicate); return; }
    setDuplicate(null);
    const fe: Errors = {};
    for (const k of Object.keys(r.fields ?? {})) {
      const m = /^guardians\.(\d+)\.phone$/.exec(k);
      if (m) fe[`g${m[1]}.phone`] = t.student.phoneInvalid;
      else if (k === 'phone') fe.phone = t.student.phoneInvalid;
      else if (k === 'name') fe.name = t.student.nameRequired;
    }
    if (Object.keys(fe).length) { setErrors(fe); setFocusTick((n) => n + 1); }
    else show({ tone: 'error', title: translateError(r.code, locale) });
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void submit();
  }

  // Ctrl/Cmd + Enter saves from anywhere in the form (front desk: keyboard first).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !saved && !busy) { e.preventDefault(); void submit(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function reset() {
    const g = blankGuardian();
    setName(''); setGrade(''); setPhone(''); setSchool(''); setNotes(''); setMore(false);
    setGuardians([g]); setPrimaryKey(g.key); setMatches({}); setConsent(false); setErrors({}); setSaved(null);
  }

  const crumbs = [{ label: t.nav.students, href: routes.list }, { label: t.student.newTitle }];

  if (saved) {
    return (
      <>
        <PageHeader crumbs={crumbs} title={t.student.newTitle} />
        <Card className="relative mx-auto max-w-xl overflow-hidden text-center" role="status">
          <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-[radial-gradient(ellipse_at_top,var(--glow-accent),transparent_70%)]" />
          <span aria-hidden className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-success-soft text-success"><CircleCheck className="size-7" /></span>
          <h2 className="text-xl font-semibold text-ink">{f(t.student.savedTitle, { name: saved.name })}</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-ink2">{t.student.savedBody}</p>
          <p className="my-6"><bdi dir="ltr" className="display tabular inline-block rounded-2xl border border-line2 bg-card2 px-6 py-3 text-4xl font-semibold tracking-wide text-ink">{saved.code}</bdi></p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link href={routes.profile(saved.id)} className={buttonClass('primary')}>{t.student.openProfile}</Link>
            <Button iconStart={<UserPlus className="size-4" />} onClick={reset} autoFocus>{t.student.another}</Button>
          </div>
        </Card>
      </>
    );
  }

  const studentDone = name.trim().split(/\s+/).filter(Boolean).length >= 2 && !!grade;
  const guardiansDone = guardians.every((g) => normalizeEgMobile(g.phone) && (matches[g.key] || g.name.trim().length >= 2));
  const firstGuardian = guardians[0];
  const guardianLabel = firstGuardian ? (matches[firstGuardian.key]?.name ?? firstGuardian.name.trim()) : '';
  const steps: FormStep[] = [
    { id: 'student', num: '01', label: t.student.sectionStudent, sub: studentDone ? `${name.trim()} · ${gradeLabel(grade as Grade)}` : t.student.stepStudentSub, done: studentDone },
    { id: 'guardians', num: '02', label: t.student.sectionGuardians, sub: guardiansDone && guardianLabel ? guardianLabel : t.student.stepGuardiansSub, done: guardiansDone },
    { id: 'consent', num: '03', label: t.student.stepConsent, sub: t.student.stepConsentSub, done: consent },
  ];

  return (
    <>
      <PageHeader crumbs={crumbs} title={t.student.newTitle} description={t.student.newBody} />
      <form id={formId} noValidate onSubmit={onSubmit} className="pb-28">
        <FormLayout steps={steps} title={t.student.stepsTitle} badge={t.student.newBadge} info={<><span className="font-semibold">{t.student.afterSave}: </span>{t.student.afterSaveBody}</>}>
          <FormSection id="student" num="01" title={t.student.sectionStudent} description={t.student.sectionStudentBody} invalid={!!(errors.name || errors.grade || errors.phone)}>
            <div className="grid gap-5 sm:grid-cols-2">
              <Input
                label={t.student.fullName} hint={t.student.fullNameHint} required autoFocus maxLength={120} autoComplete="off"
                className="sm:col-span-2" value={name} error={errors.name}
                onChange={(e) => { setName(e.target.value); if (errors.name) setErrors((x) => ({ ...x, name: undefined })); }}
              />
              <Select
                label={t.students.grade} required placeholder={t.student.gradePick} options={gradeOptions} value={grade} error={errors.grade}
                onChange={(e) => { setGrade(e.target.value as Grade); setErrors((x) => ({ ...x, grade: undefined })); }}
              />
              {usable.length > 1 && (
                <Select label={t.student.branch} required options={usable.map((b) => ({ value: b.id, label: b.name }))} value={branchId} onChange={(e) => setBranchId(e.target.value)} />
              )}
            </div>
            <div className="mt-6 rounded-xl border border-dashed border-line2">
              <button
                type="button" aria-expanded={more} onClick={() => setMore((v) => !v)}
                className="flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-start text-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-focus/30"
              >
                <span><span className="font-semibold text-ink">{t.student.more}</span> <span className="text-ink2">· {t.student.moreHint}</span></span>
                <span aria-hidden className="inline-flex size-7 items-center justify-center rounded-full border border-line2 text-ink2"><Plus className={cn('size-4 transition-base', more && 'rotate-45')} /></span>
              </button>
              {more && (
                <div className="grid gap-5 border-t border-dashed border-line2 p-4 sm:grid-cols-2">
                  <Input label={t.student.studentPhone} optionalLabel={t.common.optional} ltr inputMode="tel" autoComplete="off" value={phone} error={errors.phone}
                    onChange={(e) => { setPhone(e.target.value); setErrors((x) => ({ ...x, phone: undefined })); }} />
                  <Input label={t.student.school} optionalLabel={t.common.optional} maxLength={120} value={school} onChange={(e) => setSchool(e.target.value)} />
                  <div className="flex flex-col gap-1.5 sm:col-span-2">
                    <label htmlFor={`${formId}-notes`} className="flex items-baseline gap-2 text-sm font-medium text-ink">
                      {t.student.notes} <span className="text-xs font-regular text-ink2">({t.common.optional})</span>
                    </label>
                    <textarea
                      id={`${formId}-notes`} rows={3} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} aria-describedby={`${formId}-notes-hint`}
                      className="w-full rounded-sm border border-line2 bg-card px-3.5 py-2.5 text-md text-ink shadow-sm placeholder:text-ink2 hover:border-ink3 focus:border-focus focus:outline-none focus:ring-3 focus:ring-focus/20"
                    />
                    <p id={`${formId}-notes-hint`} className="text-sm text-ink2">{t.student.notesHint}</p>
                  </div>
                </div>
              )}
            </div>
          </FormSection>

          <FormSection id="guardians" num="02" title={t.student.sectionGuardians} description={t.student.sectionGuardiansBody}
            invalid={guardians.some((_, i) => errors[`g${i}.phone`] || errors[`g${i}.name`])}>
            <ol className="flex flex-col gap-4">
              {guardians.map((g, i) => (
                <GuardianFields
                  key={g.key}
                  index={i}
                  draft={g}
                  count={guardians.length}
                  primary={primaryKey === g.key}
                  errors={{ phone: errors[`g${i}.phone`], name: errors[`g${i}.name`] }}
                  lookup={actions.lookupGuardian}
                  onMatch={(m) => setMatches((x) => (x[g.key] === m ? x : { ...x, [g.key]: m }))}
                  onChange={(p) => { patch(g.key, p); setErrors((x) => ({ ...x, [`g${i}.phone`]: undefined, [`g${i}.name`]: undefined })); }}
                  onPrimary={() => setPrimaryKey(g.key)}
                  onRemove={() => {
                    setGuardians((l) => l.filter((x) => x.key !== g.key));
                    if (primaryKey === g.key) setPrimaryKey(guardians.find((x) => x.key !== g.key)!.key);
                  }}
                />
              ))}
            </ol>
            <div className="mt-5">
              {guardians.length < 3 ? (
                <button
                  type="button"
                  onClick={() => setGuardians((l) => [...l, blankGuardian(l.some((x) => x.relation === 'MOTHER') ? 'OTHER' : 'MOTHER')])}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line2 px-4 py-3 text-sm font-semibold text-accent-strong transition-base hover:border-accent hover:bg-accent-soft/50 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-focus/30"
                >
                  <Plus aria-hidden className="size-4" />{t.student.addGuardian}
                </button>
              ) : (
                <p className="text-sm text-ink2">{t.student.guardianLimit}</p>
              )}
            </div>
          </FormSection>

          <FormSection id="consent" num="03" title={t.student.stepConsent} description={t.student.stepConsentBody} invalid={!!errors.consent}>
            <label className={cn(
              'flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-base has-focus-visible:ring-3 has-focus-visible:ring-focus/30',
              consent ? 'border-accent/50 bg-accent-soft/60' : errors.consent ? 'border-danger bg-danger-soft/40' : 'border-line2 hover:border-ink3',
            )}>
              <input
                type="checkbox" checked={consent} aria-invalid={errors.consent ? true : undefined} aria-describedby={`${formId}-consent`}
                onChange={(e) => { setConsent(e.target.checked); setErrors((x) => ({ ...x, consent: undefined })); }}
                className="mt-0.5 size-5 shrink-0 cursor-pointer accent-[var(--accent-strong)]"
              />
              <span className="min-w-0">
                <span className="flex items-center gap-2 font-semibold text-ink"><ShieldCheck aria-hidden className="size-4 text-accent-strong" />{t.student.consent}</span>
                <span id={`${formId}-consent`} className={cn('mt-1 block text-sm', errors.consent ? 'text-danger' : 'text-ink2')}>{errors.consent ?? t.student.consentHint}</span>
              </span>
            </label>
          </FormSection>
        </FormLayout>

        <div role="region" aria-label={t.student.save} className="glass fixed inset-x-0 bottom-0 z-20 border-t border-line max-md:pb-[env(safe-area-inset-bottom)] md:start-19 lg:start-68">
          <div className="flex items-center justify-end gap-3 px-4 py-3 sm:px-8">
            <p className="me-auto text-xs text-ink2 max-md:hidden"><bdi dir="ltr"><Kbd>Ctrl</Kbd> + <Kbd>Enter</Kbd></bdi></p>
            <Link href={routes.list} className={buttonClass('ghost')}>{t.common.cancel}</Link>
            <Button type="submit" variant="primary" loading={busy} iconStart={<CircleCheck className="size-4" />}>{t.student.save}</Button>
          </div>
        </div>
      </form>

      <Modal
        open={!!duplicate}
        onClose={() => setDuplicate(null)}
        title={t.student.dupTitle}
        description={t.student.dupBody}
        size="sm"
        footer={duplicate && (
          <>
            <Button onClick={() => void submit(true)} loading={busy}>{t.student.saveAnyway}</Button>
            {duplicate.studentId && <Link href={routes.profile(duplicate.studentId)} className={buttonClass('primary')}>{t.student.openExisting}</Link>}
          </>
        )}
      >
        {duplicate && (duplicate.studentId ? (
          <div className="flex items-center gap-3 rounded-xl border border-line bg-card2 p-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium text-ink">{duplicate.name}</p>
              <p className="text-sm text-ink2">{duplicate.active === false ? t.students.inactive : t.students.active}</p>
            </div>
            <StudentCode code={duplicate.code} />
          </div>
        ) : (
          <p className="text-sm text-ink2">{f(t.student.dupHidden, { code: String(duplicate.code) })}</p>
        ))}
      </Modal>
    </>
  );
}

function GuardianFields({ index, draft, count, primary, errors, lookup, onMatch, onChange, onPrimary, onRemove }: {
  index: number; draft: GuardianDraft; count: number; primary: boolean; errors: { phone?: string; name?: string };
  lookup: NewStudentActions['lookupGuardian']; onMatch: (m: GuardianMatch | null | undefined) => void;
  onChange: (p: Partial<GuardianDraft>) => void; onPrimary: () => void; onRemove: () => void;
}) {
  const { t, f } = usePrefs();
  const relationLabel = useRelationLabel();
  const { loading, match } = useGuardianLookup(draft.phone, lookup);
  useEffect(() => onMatch(match), [match, onMatch]);
  const n = String(index + 1);

  return (
    <li className={cn('rounded-xl', count > 1 && 'border border-line p-4')} aria-label={count > 1 ? f(t.student.guardianN, { n }) : undefined}>
      {count > 1 && (
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-ink">{f(t.student.guardianN, { n })}</p>
          <div className="flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink">
              <input type="radio" name="primary-guardian" checked={primary} onChange={onPrimary} className="size-4 accent-[var(--accent-strong)]" />
              {t.student.primary}
            </label>
            <IconButton size="sm" label={f(t.student.removeGuardian, { n })} icon={<Trash2 className="size-4" />} onClick={onRemove} />
          </div>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label={t.student.guardianPhone} required ltr inputMode="tel" autoComplete="off" placeholder="01xxxxxxxxx"
          value={draft.phone} error={errors.phone} onChange={(e) => onChange({ phone: e.target.value })}
          hint={loading ? t.student.lookingUp : undefined}
        />
        {match ? (
          <div role="status" className="flex items-start gap-3 rounded-xl border border-success/30 bg-success-soft p-3 text-sm sm:self-end">
            <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
            <div className="min-w-0">
              <p className="font-semibold text-ink">{f(t.student.existingGuardian, { name: match.name })}</p>
              <p className="text-ink2">
                {match.students.length
                  ? f(t.student.existingChildren, { list: match.students.map((s) => `${s.name} (${s.code})`).join('، ') })
                  : t.student.existingNoChildren}
              </p>
            </div>
          </div>
        ) : (
          <Input label={t.student.guardianName} required maxLength={120} autoComplete="off" value={draft.name} error={errors.name} onChange={(e) => onChange({ name: e.target.value })} />
        )}
        <div className="sm:col-span-2">
          <ChipRadios
            name={`relation-${draft.key}`} label={t.student.relation} value={draft.relation}
            options={RELATIONS.map((r) => ({ value: r, label: relationLabel(r) }))} onChange={(relation) => onChange({ relation })}
          />
        </div>
      </div>
    </li>
  );
}

