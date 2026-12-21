'use client';

import { useCallback, useEffect, useState } from 'react';
import { isDay } from '@devora/shared';
import { AttendanceDayView } from '@/components/attendance/attendance-day';
import type { AttendanceDay } from '@/components/attendance/types';
import { GroupsGate } from '../groups/groups-access';
import { ATTENDANCE_ROUTES, fetchDay } from './attendance-api';
import { useCenterClock } from './use-center-clock';

/** W18 bound to the API: owner, front desk and teachers (the API limits a teacher to their groups). */
export function AttendanceDayClient({ date }: { date?: string }) {
  return <GroupsGate><Day date={date && isDay(date) ? date : undefined} /></GroupsGate>;
}

function Day({ date }: { date?: string }) {
  const { today, nowMin } = useCenterClock();
  const [day, setDay] = useState<AttendanceDay | 'loading' | 'error'>('loading');
  const load = useCallback(async () => {
    setDay('loading');
    const r = await fetchDay(date);
    setDay(r.ok ? r.data : 'error');
  }, [date]);
  useEffect(() => { void load(); }, [load]);
  return <AttendanceDayView day={day} today={today} nowMin={nowMin} routes={ATTENDANCE_ROUTES} onRetry={() => void load()} />;
}
