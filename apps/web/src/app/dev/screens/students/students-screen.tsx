'use client';

import { useCallback, useMemo } from 'react';
import { usePrefs } from '@/components/providers';
import { ScreenFrame, parseState } from '@/components/dev/screen-frame';
import { StudentsList } from '@/components/students/students-list';
import type { StudentQuery } from '@/components/students/types';
import { STUDENT_BRANCHES, studentStore } from '@/mock/students';
import { DEV_STUDENT_ROUTES } from './routes';

/** W3 wireframe: the real StudentsList on the in-memory store (same rules as the slice 4 API). */
export function StudentsScreen({ state }: { state?: string }) {
  const { t } = usePrefs();
  const view = parseState(state);
  const store = useMemo(() => studentStore(), []);
  const fetchPage = useCallback(
    (q: StudentQuery) =>
      view === 'empty'
        ? Promise.resolve({ ok: true as const, data: { items: [], total: 0, page: 1, pageSize: q.pageSize, counts: { all: 0, active: 0, inactive: 0, newThisMonth: 0 } } })
        : store.list(q),
    [store, view],
  );
  return (
    <ScreenFrame mobileTitle={t.students.title}>
      <StudentsList
        branches={STUDENT_BRANCHES}
        fetchPage={fetchPage}
        routes={DEV_STUDENT_ROUTES}
        initialPage={view === 'loading' ? 'loading' : view === 'error' ? 'error' : undefined}
      />
    </ScreenFrame>
  );
}
