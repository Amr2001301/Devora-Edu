'use client';

import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CircleCheck, Plus, Sparkles, Trash2, TriangleAlert } from 'lucide-react';
import {
  MAX_SLOTS_PER_GROUP, WEEK_ORDER, findConflicts, hhmmToMinutes, minutesToHhmm, selfOverlaps, translateError, validSlot, type BookedSlot, type Grade,
} from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { PageHeader } from '@/components/shell/app-shell';
import { Button, FormLayout, FormSection, IconButton, Input, Kbd, Select, buttonClass, useToast, type FormStep } from '@/components/ui';
import { useGradeLabel, useGradeOptions } from '@/components/students/common';
import { cn } from '@/lib/cn';
import { FeeFields, feeDraftOf, feeOf, useFeeLine } from '@/components/finance/common';
import { useConflictText, useWeekdayLabel } from './common';
import type { ConflictInfo, GroupBranch, GroupDetail, GroupFormActions, GroupInput, GroupRoutes, RoomOption, TeacherOption } from './types';

interface SlotDraft { key: number; weekday: string; start: string; end: string; roomId: string }
type Errors = Partial<Record<string, string>>;

let keySeq = 0;
const draft = (p: Partial<SlotDraft> = {}): SlotDraft => ({ key: ++keySeq, weekday: '', start: '16:00', end: '17:30', roomId: '', ...p });

/**
 * W12 — new group / edit group (Form template): numbered steps card beside three panels — details,
 * weekly times (live room/teacher clash check against `booked`, the API re-checks on save), size.
 * Pure view; `booked` is every active group's slots the user may see.
 */
export function GroupForm({ group, branches, rooms, teachers, booked, defaultBranchId, actions, routes, fees = false }: {
  group?: GroupDetail;
  branches: GroupBranch[];
  rooms: RoomOption[];
  teachers: TeacherOption[];
  booked: BookedSlot[];
  defaultBranchId?: string;
  actions: GroupFormActions;
  routes: GroupRoutes;
  /** Show the price step (slice 7; on once its wireframes are approved). */
  fees?: boolean;
}) {
  const { t, f, num, time, locale } = usePrefs();
  const router = useRouter();
  const { show } = useToast();
  const formId = useId();
  const gradeLabel = useGradeLabel();
  const gradeOptions = useGradeOptions();
  const dayLabel = useWeekdayLabel();
  const conflictText = useConflictText();
  const editing = !!group;

  const [name, setName] = useState(group?.name ?? '');
  const [nameTouched, setNameTouched] = useState(editing);
  const [subject, setSubject] = useState(group?.subject ?? '');
  const [grade, setGrade] = useState<Grade | ''>(group?.grade ?? '');
  const [branchId, setBranchId] = useState(group?.branchId ?? defaultBranchId ?? branches[0]?.id ?? '');
  const [teacherId, setTeacherId] = useState(group?.teacherId ?? '');
  const [capacity, setCapacity] = useState(group ? String(group.capacity) : '');
  const [slots, setSlots] = useState<SlotDraft[]>(() =>
    group ? group.slots.map((s) => draft({ weekday: String(s.weekday), start: minutesToHhmm(s.startMin), end: minutesToHhmm(s.endMin), roomId: s.roomId })) : [draft()]);
  const [fee, setFee] = useState(() => feeDraftOf(group));
  const [errors, setErrors] = useState<Errors>({});
  const [serverConflicts, setServerConflicts] = useState<ConflictInfo[]>([]);
  const [busy, setBusy] = useState(false);
  const [focusTick, setFocusTick] = useState(0);

  useEffect(() => {
    if (focusTick) document.querySelector<HTMLElement>(`[id="${formId}"] [aria-invalid="true"]`)?.focus();
  }, [focusTick, formId]);

  const branchRooms = rooms.filter((r) => r.branchId === branchId && r.active);
  const branchTeachers = teachers.filter((x) => x.allBranches || x.branchIds.includes(branchId));
  const roomName = (id: string) => rooms.find((r) => r.id === id)?.name ?? '';

  /** Draft → API shape (invalid fields become values validSlot rejects). */
  const parsed = slots.map((s) => ({
    weekday: s.weekday === '' ? -1 : Number(s.weekday),
    startMin: hhmmToMinutes(s.start) ?? -1,
    endMin: hhmmToMinutes(s.end) ?? -1,
    roomId: s.roomId,
  }));
  const overlaps = new Set(selfOverlaps(parsed.filter((p) => p.weekday >= 0)).map((i) => i));
  const live = useMemo(
    // Room clashes show before a teacher is picked; teacher clashes once one is.
    () => findConflicts({ teacherId: teacherId || '—', slots: parsed.map((p) => (validSlot(p) && p.roomId ? p : { ...p, weekday: -1 })), selfId: group?.id }, booked),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(parsed), teacherId, booked, group?.id],
  );
  const conflicts = [...live, ...serverConflicts.filter((c) => !c.groupName)];
  const slotConflicts = (i: number) => conflicts.filter((c) => c.slot === i);

  // Name follows the details until the user types their own.
  const firstSlot = [...parsed].filter((p) => p.weekday >= 0 && p.startMin >= 0).sort((a, b) => WEEK_ORDER.indexOf(a.weekday as never) - WEEK_ORDER.indexOf(b.weekday as never))[0];
  const days = [...new Set(parsed.filter((p) => p.weekday >= 0).map((p) => p.weekday))].sort((a, b) => WEEK_ORDER.indexOf(a as never) - WEEK_ORDER.indexOf(b as never));
  const suggestion = subject.trim() && grade
    ? `${subject.trim()} ${gradeLabel(grade)}${days.length ? ` — ${days.map(dayLabel).join(locale === 'ar' ? ' و' : ' & ')}${firstSlot ? ` ${time(firstSlot.startMin)}` : ''}` : ''}`
    : '';
  useEffect(() => {
    if (nameTouched) return;
    setName(suggestion);
    if (suggestion) setErrors((x) => (x.name ? { ...x, name: undefined } : x));
  }, [suggestion, nameTouched]);

  const minRoom = useMemo(() => {
    const chosen = rooms.filter((r) => slots.some((s) => s.roomId === r.id));
    return chosen.sort((a, b) => a.capacity - b.capacity)[0];
  }, [rooms, slots]);
  const cap = Number(capacity);

  const patch = (key: number, p: Partial<SlotDraft>) => {
    setSlots((l) => l.map((s) => (s.key === key ? { ...s, ...p } : s)));
    setServerConflicts([]);
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith('slots.'))));
  };

  function validate(): Errors {
    const e: Errors = {};
    if (name.trim().length < 2) e.name = t.group.nameRequired;
    if (subject.trim().length < 2) e.subject = t.group.subjectRequired;
    if (!grade) e.grade = t.group.gradeRequired;
    if (!teacherId) e.teacherId = t.group.teacherRequired;
    else if (!branchTeachers.some((x) => x.id === teacherId)) e.teacherId = t.group.teacherNotInBranch;
    if (!Number.isInteger(cap) || cap < 1 || cap > 1000) e.capacity = t.group.capacityInvalid;
    else if (group && cap < group.enrolled) e.capacity = f(t.group.capacityBelow, { count: num(group.enrolled) });
    const fp = feeOf(fee);
    if (fees && !fp.ok) e.fee = t.finance[fp.error];
    parsed.forEach((p, i) => {
      if (p.weekday < 0 || !validSlot(p)) e[`slots.${i}.time`] = t.group.slotInvalid;
      else if (overlaps.has(i)) e[`slots.${i}.time`] = t.group.slotOverlap;
      if (!branchRooms.some((r) => r.id === p.roomId)) e[`slots.${i}.roomId`] = t.group.roomInvalid;
    });
    return e;
  }

  async function submit() {
    if (busy) return;
    const e = validate();
    setErrors(e);
    if (Object.values(e).some(Boolean) || live.length) {
      setFocusTick((n) => n + 1);
      if (live.length && !Object.values(e).some(Boolean)) show({ tone: 'error', title: t.group.fixSchedule });
      return;
    }
    const fp = feeOf(fee);
    const input: GroupInput = { name: name.trim(), subject: subject.trim(), grade: grade as Grade, branchId, teacherId, capacity: cap, slots: parsed, ...(fees && fp.ok ? fp.fee : {}) };
    setBusy(true);
    const r = group ? await actions.update(group.id, input) : await actions.create(input);
    setBusy(false);
    if (r.ok) {
      show({ tone: 'success', title: group ? t.group.saved : f(t.group.created, { name: r.data.name }) });
      router.push(routes.detail(r.data.id));
      return;
    }
    if (r.code === 'SCHEDULE_CONFLICT') {
      setServerConflicts(((r.details?.conflicts as ConflictInfo[] | undefined) ?? []));
      show({ tone: 'error', title: translateError(r.code, locale) });
      return;
    }
    const fe: Errors = {};
    for (const k of Object.keys(r.fields ?? {})) {
      if (k === 'name') fe.name = translateError('NAME_TAKEN', locale);
      else if (k === 'teacherId') fe.teacherId = t.group.teacherNotInBranch;
      else if (k === 'capacity') fe.capacity = f(t.group.capacityBelow, { count: num(Number(r.details?.enrolled ?? group?.enrolled ?? 0)) });
      else if (k === 'feeAmount') fe.fee = t.finance.feeRequired;
      else if (/^slots\.\d+\.roomId$/.test(k)) fe[k] = t.group.roomInvalid;
      else if (/^slots\.\d+\.time$/.test(k)) fe[k] = r.fields![k]?.[0] === 'overlap' ? t.group.slotOverlap : t.group.slotInvalid;
    }
    if (Object.keys(fe).length) { setErrors(fe); setFocusTick((n) => n + 1); }
    else show({ tone: 'error', title: translateError(r.code, locale) });
  }

  function onSubmit(e: FormEvent) { e.preventDefault(); void submit(); }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !busy) { e.preventDefault(); void submit(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const basicsDone = name.trim().length >= 2 && subject.trim().length >= 2 && !!grade && branchTeachers.some((x) => x.id === teacherId);
  const scheduleDone = parsed.every((p, i) => p.weekday >= 0 && validSlot(p) && !overlaps.has(i) && branchRooms.some((r) => r.id === p.roomId)) && conflicts.length === 0;
  const capacityDone = Number.isInteger(cap) && cap >= 1 && cap <= 1000;
  const teacherName = teachers.find((x) => x.id === teacherId)?.name;
  const feeParsed = feeOf(fee);
  const feeLine = useFeeLine();
  const feeChanged = !!group && feeParsed.ok && (feeParsed.fee.feeType !== group.feeType || feeParsed.fee.feeAmount !== group.feeAmount || feeParsed.fee.installments !== group.installments);
  const steps: FormStep[] = [
    { id: 'basics', num: '01', label: t.group.stepBasics, sub: basicsDone ? `${subject.trim()} · ${teacherName}` : t.group.stepBasicsSub, done: basicsDone },
    { id: 'schedule', num: '02', label: t.group.stepSchedule, sub: scheduleDone ? days.map(dayLabel).join('، ') : t.group.stepScheduleSub, done: scheduleDone },
    { id: 'capacity', num: '03', label: t.group.stepCapacity, sub: capacityDone ? f(t.groups.seats, { enrolled: num(group?.enrolled ?? 0), capacity: num(cap) }) : t.group.stepCapacitySub, done: capacityDone },
    ...(!fees ? [] : [{ id: 'fee', num: '04', label: t.finance.feeTitle, sub: feeParsed.ok ? feeLine(feeParsed.fee) : t.finance.feeBody, done: feeParsed.ok && (!!fee.feeType || !!group) }]),
  ];
  const title = group ? f(t.group.editTitle, { name: group.name }) : t.group.newTitle;
  const crumbs = group
    ? [{ label: t.nav.groups, href: routes.list }, { label: group.name, href: routes.detail(group.id) }, { label: t.common.edit }]
    : [{ label: t.nav.groups, href: routes.list }, { label: t.group.newTitle }];

  return (
    <>
      <PageHeader crumbs={crumbs} title={title} description={group ? t.group.editDescription : t.group.newDescription} />
      <form id={formId} noValidate onSubmit={onSubmit} className="pb-28">
        <FormLayout steps={steps} title={t.group.stepsTitle} badge={group ? t.group.editBadge : t.group.newBadge} info={t.group.info}>
          <FormSection id="basics" num="01" title={t.group.stepBasics} description={t.group.basicsBody} invalid={!!(errors.name || errors.subject || errors.grade || errors.teacherId)}>
            <div className="grid gap-5 sm:grid-cols-2">
              <Input label={t.group.subject} required autoFocus={!group} maxLength={60} placeholder={t.group.subjectPlaceholder} value={subject} error={errors.subject}
                onChange={(e) => { setSubject(e.target.value); setErrors((x) => ({ ...x, subject: undefined })); }} />
              <Select label={t.groups.grade} required placeholder={t.group.chooseGrade} options={gradeOptions} value={grade} error={errors.grade}
                onChange={(e) => { setGrade(e.target.value as Grade); setErrors((x) => ({ ...x, grade: undefined })); }} />
              {branches.length > 1 && (
                <Select label={t.groups.branch} required options={branches.map((b) => ({ value: b.id, label: b.name }))} value={branchId}
                  onChange={(e) => {
                    const next = e.target.value;
                    setBranchId(next);
                    // Rooms belong to a branch: clear the ones that do not.
                    setSlots((l) => l.map((s) => (rooms.some((r) => r.id === s.roomId && r.branchId === next) ? s : { ...s, roomId: '' })));
                  }} />
              )}
              <Select label={t.group.teacher} required placeholder={t.group.chooseTeacher} value={teacherId} error={errors.teacherId}
                options={branchTeachers.map((x) => ({ value: x.id, label: x.name }))}
                onChange={(e) => { setTeacherId(e.target.value); setServerConflicts([]); setErrors((x) => ({ ...x, teacherId: undefined })); }} />
              <div className="sm:col-span-2">
                <Input label={t.group.name} required maxLength={80} hint={t.group.nameHint} value={name} error={errors.name}
                  onChange={(e) => { setName(e.target.value); setNameTouched(true); setErrors((x) => ({ ...x, name: undefined })); }} />
                {nameTouched && suggestion && suggestion !== name.trim() && (
                  <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink2">
                    <Sparkles aria-hidden className="size-4 text-accent-strong" />
                    <span>{f(t.group.suggestion, { name: suggestion })}</span>
                    <Button size="sm" variant="ghost" onClick={() => { setName(suggestion); setNameTouched(false); }}>{t.group.useSuggestion}</Button>
                  </p>
                )}
              </div>
            </div>
          </FormSection>

          <FormSection id="schedule" num="02" title={t.group.stepSchedule} description={t.group.scheduleSectionBody}
            invalid={Object.keys(errors).some((k) => k.startsWith('slots.') && errors[k]) || conflicts.length > 0}>
            <ol className="flex flex-col gap-4">
              {slots.map((s, i) => {
                const n = num(i + 1);
                const clashes = slotConflicts(i);
                const p = parsed[i]!;
                const ok = p.weekday >= 0 && validSlot(p) && !!p.roomId && !clashes.length && !overlaps.has(i);
                return (
                  <li key={s.key} aria-label={f(t.group.slotN, { n })}
                    className={cn('rounded-xl border p-4', clashes.length ? 'border-danger/40 bg-danger-soft/30' : 'border-line')}>
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <p className="text-sm font-semibold text-ink">{f(t.group.slotN, { n })}</p>
                      {slots.length > 1 && (
                        <IconButton size="sm" label={f(t.group.removeSlot, { n })} icon={<Trash2 className="size-4" />}
                          onClick={() => { setSlots((l) => l.filter((x) => x.key !== s.key)); setServerConflicts([]); }} />
                      )}
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      <Select label={t.group.day} required placeholder={t.group.day} value={s.weekday} error={errors[`slots.${i}.time`] && p.weekday < 0 ? t.group.slotInvalid : undefined}
                        options={WEEK_ORDER.map((d) => ({ value: String(d), label: dayLabel(d) }))} onChange={(e) => patch(s.key, { weekday: e.target.value })} />
                      <Input label={t.group.from} required type="time" step={300} ltr value={s.start}
                        error={p.weekday >= 0 ? errors[`slots.${i}.time`] : undefined} onChange={(e) => patch(s.key, { start: e.target.value })} />
                      <Input label={t.group.to} required type="time" step={300} ltr value={s.end} onChange={(e) => patch(s.key, { end: e.target.value })} />
                      <Select label={t.group.room} required placeholder={t.group.chooseRoom} value={s.roomId} error={errors[`slots.${i}.roomId`]}
                        options={branchRooms.map((r) => ({ value: r.id, label: `${r.name} (${num(r.capacity)})` }))} onChange={(e) => patch(s.key, { roomId: e.target.value })} />
                    </div>
                    <div aria-live="polite" className="mt-3 flex flex-col gap-1.5">
                      {clashes.map((c, k) => (
                        <p key={k} className="flex items-start gap-2 text-sm font-medium text-danger">
                          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />{conflictText(c, roomName(s.roomId))}
                        </p>
                      ))}
                      {ok && (
                        <p className="flex items-center gap-2 text-sm text-success">
                          <CircleCheck aria-hidden className="size-4" />{t.group.free} · {f(t.group.duration, { minutes: num(p.endMin - p.startMin) })}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
            {slots.length < MAX_SLOTS_PER_GROUP && (
              <button type="button"
                onClick={() => setSlots((l) => [...l, draft({ start: l.at(-1)?.start, end: l.at(-1)?.end, roomId: l.at(-1)?.roomId })])}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line2 px-4 py-3 text-sm font-semibold text-accent-strong transition-base hover:border-accent hover:bg-accent-soft/50 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-focus/30">
                <Plus aria-hidden className="size-4" />{t.group.addSlot}
              </button>
            )}
          </FormSection>

          <FormSection id="capacity" num="03" title={t.group.stepCapacity} description={t.group.capacityBody} invalid={!!errors.capacity}>
            <div className="max-w-xs">
              <Input label={t.group.capacity} required type="number" inputMode="numeric" min={1} max={1000} ltr value={capacity} error={errors.capacity}
                hint={minRoom ? f(t.group.capacityHint, { count: num(minRoom.capacity) }) : undefined}
                onChange={(e) => { setCapacity(e.target.value); setErrors((x) => ({ ...x, capacity: undefined })); }} />
            </div>
            {minRoom && capacityDone && cap > minRoom.capacity && (
              <p role="status" className="mt-3 flex items-center gap-2 text-sm font-medium text-warning">
                <TriangleAlert aria-hidden className="size-4" />{f(t.group.capacityOverRoom, { room: minRoom.name, count: num(minRoom.capacity) })}
              </p>
            )}
          </FormSection>

          {fees && (
            <FormSection id="fee" num="04" title={t.finance.feeTitle} description={t.finance.feeBody} invalid={!!errors.fee}>
              <FeeFields value={fee} error={errors.fee} changed={feeChanged}
                onChange={(d) => { setFee(d); setErrors((x) => ({ ...x, fee: undefined })); }} />
            </FormSection>
          )}
        </FormLayout>

        <div role="region" aria-label={group ? t.group.saveChanges : t.group.save} className="glass fixed inset-x-0 bottom-0 z-20 border-t border-line max-md:pb-[env(safe-area-inset-bottom)] md:start-19 lg:start-68">
          <div className="flex items-center justify-end gap-3 px-4 py-3 sm:px-8">
            <p className="me-auto text-xs text-ink2 max-md:hidden"><bdi dir="ltr"><Kbd>Ctrl</Kbd> + <Kbd>Enter</Kbd></bdi></p>
            <Link href={group ? routes.detail(group.id) : routes.list} className={buttonClass('ghost')}>{t.common.cancel}</Link>
            <Button type="submit" variant="primary" loading={busy} iconStart={<CircleCheck className="size-4" />}>{group ? t.group.saveChanges : t.group.save}</Button>
          </div>
        </div>
      </form>
    </>
  );
}
