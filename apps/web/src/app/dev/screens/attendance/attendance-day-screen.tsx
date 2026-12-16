'use client';

import { useMemo } from 'react';
import { isDay } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { ScreenFrame } from '@/components/dev/screen-frame';
import { AttendanceDayView } from '@/components/attendance/attendance-day';
import type { AttendanceDay } from '@/components/attendance/types';
import { attendanceStore } from '@/mock/attendance';
import { DEV_ATTENDANCE_ROUTES, roleOf } from './routes';

export function AttendanceDayScreen({ date, as, state }: { date?: string; as?: string; state?: string }) {
  const { t } = usePrefs();
  const store = useMemo(() => attendanceStore(roleOf(as)), [as]);
  const day: AttendanceDay | 'loading' | 'error' = state === 'loading' ? 'loading' : state === 'error' ? 'error'
    : { ...store.peekDay(date && isDay(date) ? date : undefined), ...(state === 'empty' ? { sessions: [] } : {}) };
  return (
    <ScreenFrame mobileTitle={t.nav.attendance}>
      <AttendanceDayView day={day} today={store.today} nowMin={store.nowMin} routes={DEV_ATTENDANCE_ROUTES} />
    </ScreenFrame>
  );
}
