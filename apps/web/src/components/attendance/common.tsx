'use client';

import { BellOff, BellRing, CircleAlert, MailCheck } from 'lucide-react';
import type { AttendanceCounts } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { Meter, Pill } from '@/components/ui';
import type { NoticeStatus, RosterStudent } from './types';

/** A long date in the center's own calendar (the API's YYYY-MM-DD is a center-time day). */
export function useDayLabel() {
  const { date } = usePrefs();
  return (day: string, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) =>
    date(new Date(`${day}T12:00:00.000Z`), { ...opts, timeZone: 'UTC' });
}

/** A moment shown as a clock time in the center's timezone. */
export function useClock(timeZone: string) {
  const { date } = usePrefs();
  return (iso: string) => date(new Date(iso), { hour: 'numeric', minute: '2-digit', timeZone });
}

/** Present + late + excused + absent, as one bar. Text is in the label (never color alone). */
export function CountsMeter({ counts, className }: { counts: AttendanceCounts; className?: string }) {
  const { t, num } = usePrefs();
  return (
    <Meter
      className={className}
      label={t.nav.attendance}
      parts={[
        { value: counts.present, className: 'bg-accent', label: `${num(counts.present)} ${t.attendance.present}` },
        { value: counts.late, className: 'bg-warning', label: `${num(counts.late)} ${t.attendance.late}` },
        { value: counts.excused, className: 'bg-info', label: `${num(counts.excused)} ${t.attendance.excused}` },
        { value: counts.absent, className: 'bg-danger', label: `${num(counts.absent)} ${t.attendance.absent}` },
        { value: counts.unmarked, className: 'bg-line2', label: `${num(counts.unmarked)} ${t.attendance.unmarked}` },
      ]}
    />
  );
}

const NOTICE: Record<NoticeStatus, { tone: 'info' | 'success' | 'neutral' | 'danger'; Icon: typeof BellRing }> = {
  PENDING: { tone: 'info', Icon: BellRing },
  SENT: { tone: 'success', Icon: MailCheck },
  CANCELLED: { tone: 'neutral', Icon: BellOff },
  FAILED: { tone: 'danger', Icon: CircleAlert },
};

/** The guardian's absence notice for one student: queued (with its time), sent, cancelled or failed. */
export function NoticeChip({ notice, timeZone }: { notice: NonNullable<RosterStudent['notice']>; timeZone: string }) {
  const { t, f } = usePrefs();
  const clock = useClock(timeZone);
  const { tone, Icon } = NOTICE[notice.status];
  const text = {
    PENDING: f(t.attendance.noticePending, { time: clock(notice.sendAfter) }),
    SENT: f(t.attendance.noticeSent, { time: clock(notice.sentAt ?? notice.sendAfter) }),
    CANCELLED: t.attendance.noticeCancelled,
    FAILED: t.attendance.noticeFailed,
  }[notice.status];
  return <Pill tone={tone} dot={false} icon={<Icon aria-hidden className="size-3.5" />}>{text}</Pill>;
}
