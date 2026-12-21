'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { isDay } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { SessionSheet } from '@/components/attendance/session-sheet';
import type { MeetingRef, SessionRoster } from '@/components/attendance/types';
import { Card, EmptyState, buttonClass } from '@/components/ui';
import { GroupsGate, LoadError, PageSkeleton } from '../../groups/groups-access';
import { ATTENDANCE_ROUTES, fetchSession, sessionActions } from '../attendance-api';
import { useCenterClock } from '../use-center-clock';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** W2 bound to the API. A meeting that does not exist (or is out of scope) answers 404. */
export function SessionClient(props: { groupId: string; date?: string; start?: string }) {
  return <GroupsGate><Session {...props} /></GroupsGate>;
}

function Session({ groupId, date, start }: { groupId: string; date?: string; start?: string }) {
  const { t } = usePrefs();
  const { today } = useCenterClock();
  const day = date && isDay(date) ? date : today;
  const startMin = Number(start);
  const valid = UUID.test(groupId) && Number.isInteger(startMin) && startMin >= 0 && startMin < 1440;
  const meeting = useMemo<MeetingRef>(() => ({ groupId, date: day, startMin }), [groupId, day, startMin]);
  const actions = useMemo(() => sessionActions(meeting), [meeting]);
  const [state, setState] = useState<'loading' | 'notfound' | 'error' | SessionRoster>(valid ? 'loading' : 'notfound');

  const load = useCallback(async () => {
    if (!valid) return;
    setState('loading');
    const r = await fetchSession(meeting);
    setState(r.ok ? r.data : r.code === 'NOT_FOUND' || r.code === 'VALIDATION_FAILED' ? 'notfound' : 'error');
  }, [meeting, valid]);
  useEffect(() => { void load(); }, [load]);

  if (state === 'loading') return <PageSkeleton />;
  if (state === 'error') return <LoadError onRetry={() => void load()} />;
  if (state === 'notfound') {
    return (
      <Card padded={false}>
        <EmptyState kind="search" title={t.attendance.notFoundTitle} body={t.attendance.notFoundBody}
          action={<Link href={ATTENDANCE_ROUTES.day(day)} className={buttonClass('secondary')}>{t.attendance.backToDay}</Link>} />
      </Card>
    );
  }
  return <SessionSheet roster={state} actions={actions} routes={ATTENDANCE_ROUTES} onChange={setState} />;
}
