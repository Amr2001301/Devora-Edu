'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePrefs } from '@/components/providers';
import { ScreenFrame } from '@/components/dev/screen-frame';
import { StudentProfile } from '@/components/students/student-profile';
import type { ProfileActions, StudentDetail } from '@/components/students/types';
import { Card, EmptyState, Skeleton, buttonClass } from '@/components/ui';
import { STUDENT_BRANCHES, studentStore } from '@/mock/students';
import { groupStore } from '@/mock/groups';
import { attendanceStore } from '@/mock/attendance';
import { financeStore } from '@/mock/finance';
import { devFinanceRoutes } from '../../collect/routes';
import { DEV_STUDENT_ROUTES } from '../routes';
import { DEV_ATTENDANCE_ROUTES } from '../../attendance/routes';

/** W4 wireframe: /dev/screens/students/s1 (s7 is a dropped-out student). States: ?state=loading | notfound. */
export function StudentProfileScreen({ id, state }: { id: string; state?: string }) {
  const { t } = usePrefs();
  const store = useMemo(() => studentStore(), []);
  const groups = useMemo(() => groupStore(), []);
  const attendance = useMemo(() => attendanceStore(), []);
  const [student, setStudent] = useState<StudentDetail | null>(() => (state === 'notfound' ? null : store.get(id)));
  const actions = useMemo<ProfileActions>(() => ({
    update: (d) => store.update(id, d),
    setActive: (a) => store.setActive(id, a),
    linkGuardian: (g) => store.linkGuardian(id, g),
    setPrimary: (g) => store.setPrimary(id, g),
    unlinkGuardian: (g) => store.unlink(id, g),
    updateGuardian: (g, d) => store.updateGuardian(id, g, d),
    lookupGuardian: (p) => store.lookupGuardian(p),
    groups: {
      joinable: () => groups.joinable(),
      join: async (g) => { const r = await groups.enroll(g, id); return r.ok ? { ok: true, data: store.get(id)! } : r; },
      leave: async (g) => { const r = await groups.unenroll(g, id); return r.ok ? { ok: true, data: store.get(id)! } : r; },
    },
    dues: { load: () => financeStore().dues(id), routes: devFinanceRoutes('owner') },
    attendance: {
      month: (m) => new Promise((res) => setTimeout(() => res({ ok: true, data: attendance.month(id, m) }), 200)),
      thisMonth: attendance.today.slice(0, 7),
    },
  }), [store, groups, attendance, id]);

  return (
    <ScreenFrame mobileTitle={student?.name ?? t.students.title}>
      {state === 'loading' ? (
        <div aria-busy className="flex flex-col gap-6">
          <Skeleton className="h-28 rounded-2xl" />
          <div className="grid gap-6 lg:grid-cols-12"><Skeleton className="h-64 rounded-2xl lg:col-span-8" /><Skeleton className="h-64 rounded-2xl lg:col-span-4" /></div>
        </div>
      ) : student ? (
        <StudentProfile key={student.id} student={student} branches={STUDENT_BRANCHES} actions={actions} routes={{ ...DEV_STUDENT_ROUTES, session: DEV_ATTENDANCE_ROUTES.session }} onChange={setStudent} />
      ) : (
        <Card padded={false}>
          <EmptyState kind="search" title={t.student.notFoundTitle} body={t.student.notFoundBody}
            action={<Link href={DEV_STUDENT_ROUTES.list} className={buttonClass('secondary')}>{t.student.backToList}</Link>} />
        </Card>
      )}
    </ScreenFrame>
  );
}
