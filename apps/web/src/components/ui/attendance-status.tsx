'use client';

import { CircleCheck, CircleX, Clock, FileCheck, CircleDashed } from 'lucide-react';
import { usePrefs } from '../providers';
import { Badge, type Tone } from './badge';

export type AttendanceState = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED' | 'UNMARKED';

export const ATTENDANCE_META: Record<AttendanceState, { tone: Tone; Icon: typeof CircleCheck; key: 'present' | 'absent' | 'late' | 'excused' | 'unmarked' }> = {
  PRESENT: { tone: 'success', Icon: CircleCheck, key: 'present' },
  ABSENT: { tone: 'danger', Icon: CircleX, key: 'absent' },
  LATE: { tone: 'warning', Icon: Clock, key: 'late' },
  EXCUSED: { tone: 'info', Icon: FileCheck, key: 'excused' },
  UNMARKED: { tone: 'neutral', Icon: CircleDashed, key: 'unmarked' },
};

/** Attendance status: icon + text + color (never color alone). */
export function AttendanceStatus({ state, size }: { state: AttendanceState; size?: 'sm' | 'md' }) {
  const { t } = usePrefs();
  const { tone, Icon, key } = ATTENDANCE_META[state];
  return (
    <Badge tone={tone} size={size} icon={<Icon aria-hidden />}>
      {t.attendance[key]}
    </Badge>
  );
}
