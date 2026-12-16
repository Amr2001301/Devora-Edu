'use client';

import { useMemo } from 'react';
import { usePrefs } from '@/components/providers';
import { ScreenFrame } from '@/components/dev/screen-frame';
import { NewStudentForm } from '@/components/students/new-student-form';
import type { NewStudentActions } from '@/components/students/types';
import { STUDENT_BRANCHES, studentStore } from '@/mock/students';
import { DEV_STUDENT_ROUTES } from '../routes';

/** W5 wireframe. Try 01012345678-style numbers of existing parents (e.g. from W3) to see sibling linking. */
export function NewStudentScreen() {
  const { t } = usePrefs();
  const store = useMemo(() => studentStore(), []);
  const actions = useMemo<NewStudentActions>(() => ({ lookupGuardian: (p) => store.lookupGuardian(p), create: (d) => store.create(d) }), [store]);
  return (
    <ScreenFrame mobileTitle={t.student.newTitle}>
      <NewStudentForm branches={STUDENT_BRANCHES} defaultBranchId="b1" actions={actions} routes={DEV_STUDENT_ROUTES} />
    </ScreenFrame>
  );
}
