'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePrefs } from '@/components/providers';
import { ScreenFrame } from '@/components/dev/screen-frame';
import { SessionSheet } from '@/components/attendance/session-sheet';
import type { MeetingRef, SessionActions, SessionRoster } from '@/components/attendance/types';
import { Card, EmptyState, Skeleton, buttonClass } from '@/components/ui';
import { attendanceStore } from '@/mock/attendance';
import { DEV_ATTENDANCE_ROUTES, roleOf } from '../routes';

export function SessionScreen({ groupId, date, start, as, offline, state }: {
  groupId: string; date?: string; start?: string; as?: string; offline: boolean; state?: string;
}) {
  const { t } = usePrefs();
  const store = useMemo(() => attendanceStore(roleOf(as)), [as]);
  const meeting: MeetingRef = { groupId, date: date ?? store.today, startMin: Number(start ?? 1020) };
  const [roster, setRoster] = useState<SessionRoster | null>(() => store.peek(meeting));
  const actions = useMemo<SessionActions>(() => ({
    save: (marks) => store.save(meeting, marks),
    byCode: (code, opts) => store.byCode(meeting, code, opts),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [store, groupId, meeting.date, meeting.startMin]);

  return (
    <ScreenFrame mobileTitle={roster?.group.name ?? t.nav.attendance}>
      {state === 'loading' ? (
        <div aria-busy className="flex flex-col gap-6">
          <Skeleton className="h-40 rounded-2xl" />
          <div className="grid gap-6 lg:grid-cols-12"><Skeleton className="h-96 rounded-2xl lg:col-span-8" /><Skeleton className="h-96 rounded-2xl lg:col-span-4" /></div>
        </div>
      ) : roster ? (
        <SessionSheet roster={roster} actions={actions} routes={DEV_ATTENDANCE_ROUTES} offline={offline} onChange={setRoster} />
      ) : (
        <Card padded={false}>
          <EmptyState kind="search" title={t.attendance.notFoundTitle} body={t.attendance.notFoundBody}
            action={<Link href={DEV_ATTENDANCE_ROUTES.day(meeting.date)} className={buttonClass('secondary')}>{t.attendance.backToDay}</Link>} />
        </Card>
      )}
    </ScreenFrame>
  );
}
