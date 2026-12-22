'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePrefs } from '@/components/providers';
import { StudentProfile } from '@/components/students/student-profile';
import type { StudentDetail } from '@/components/students/types';
import { Button, Card, EmptyState, Skeleton, buttonClass } from '@/components/ui';
import { StudentsGate, useStudentBranches } from '../students-access';
import { STUDENT_ROUTES, fetchStudent, profileActions } from '../students-api';
import { GROUP_ROUTES, studentGroupActions } from '../../groups/groups-api';
import { ATTENDANCE_ROUTES, fetchStudentMonth } from '../../attendance/attendance-api';
import { useCenterClock } from '../../attendance/use-center-clock';
import { useCanCollect } from '../../finance/finance-access';
import { FINANCE_ROUTES, fetchDues } from '../../finance/finance-api';

const ROUTES = { ...STUDENT_ROUTES, group: GROUP_ROUTES.detail, session: ATTENDANCE_ROUTES.session };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** W4 bound to the API. Students outside the member's branches answer 404, like unknown ones. */
export function StudentProfileClient({ id }: { id: string }) {
  const { t } = usePrefs();
  const branches = useStudentBranches();
  const valid = UUID.test(id);
  const [state, setState] = useState<{ kind: 'loading' } | { kind: 'notfound' } | { kind: 'error' } | { kind: 'ready'; student: StudentDetail }>(
    valid ? { kind: 'loading' } : { kind: 'notfound' },
  );
  const canCollect = useCanCollect();
  const thisMonth = useCenterClock().today.slice(0, 7);
  const actions = useMemo(() => ({
    ...profileActions(id),
    groups: studentGroupActions(id),
    attendance: { month: (m: string) => fetchStudentMonth(id, m), thisMonth },
    ...(canCollect ? { dues: { load: () => fetchDues(id), routes: FINANCE_ROUTES } } : {}),
  }), [id, thisMonth, canCollect]);

  const load = useCallback(async () => {
    if (!valid) return;
    setState({ kind: 'loading' });
    const r = await fetchStudent(id);
    if (r.ok) setState({ kind: 'ready', student: r.data });
    else setState(r.code === 'NOT_FOUND' ? { kind: 'notfound' } : { kind: 'error' });
  }, [id, valid]);

  useEffect(() => { void load(); }, [load]);

  return (
    <StudentsGate>
      {state.kind === 'loading' ? (
        <div aria-busy className="flex flex-col gap-6">
          <Skeleton className="h-28 rounded-2xl" />
          <div className="grid gap-6 lg:grid-cols-12"><Skeleton className="h-64 rounded-2xl lg:col-span-8" /><Skeleton className="h-64 rounded-2xl lg:col-span-4" /></div>
        </div>
      ) : state.kind === 'ready' ? (
        <StudentProfile key={state.student.id} student={state.student} branches={branches} actions={actions} routes={ROUTES}
          onChange={(student) => setState({ kind: 'ready', student })} />
      ) : (
        <Card padded={false}>
          <EmptyState
            kind={state.kind === 'notfound' ? 'search' : 'error'}
            title={state.kind === 'notfound' ? t.student.notFoundTitle : t.states.errorTitle}
            body={state.kind === 'notfound' ? t.student.notFoundBody : t.states.errorBody}
            action={state.kind === 'notfound'
              ? <Link href={STUDENT_ROUTES.list} className={buttonClass('secondary')}>{t.student.backToList}</Link>
              : <Button onClick={() => void load()}>{t.common.retry}</Button>}
          />
        </Card>
      )}
    </StudentsGate>
  );
}
