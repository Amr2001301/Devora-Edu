'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePrefs } from '@/components/providers';
import { ScreenFrame } from '@/components/dev/screen-frame';
import { GroupDetailView } from '@/components/groups/group-detail';
import type { GroupDetail, GroupDetailActions } from '@/components/groups/types';
import { Card, EmptyState, Skeleton, buttonClass } from '@/components/ui';
import { groupStore } from '@/mock/groups';
import { DEV_GROUP_ROUTES } from '../routes';

/** W17 wireframe: /dev/screens/groups/g1 (g9 is paused). States: ?state=loading | notfound; ?as=teacher is read-only. */
export function GroupScreen({ id, state, teacherView }: { id: string; state?: string; teacherView?: boolean }) {
  const { t } = usePrefs();
  const store = useMemo(() => groupStore(), []);
  const [group, setGroup] = useState<GroupDetail | null>(() => (state === 'notfound' ? null : store.get(id)));
  const actions = useMemo<GroupDetailActions>(() => ({
    setActive: (a) => store.setActive(id, a),
    enroll: (s) => store.enroll(id, s),
    unenroll: (s) => store.unenroll(id, s),
    searchStudents: (q) => store.searchStudents(q),
  }), [store, id]);

  return (
    <ScreenFrame mobileTitle={group?.name ?? t.groups.title}>
      {state === 'loading' ? (
        <div aria-busy className="flex flex-col gap-6">
          <Skeleton className="h-36 rounded-2xl" />
          <div className="grid gap-6 lg:grid-cols-12"><Skeleton className="h-72 rounded-2xl lg:col-span-8" /><Skeleton className="h-72 rounded-2xl lg:col-span-4" /></div>
        </div>
      ) : group ? (
        <GroupDetailView key={group.id} group={group} actions={actions} routes={DEV_GROUP_ROUTES} canManage={!teacherView} onChange={setGroup} fees />
      ) : (
        <Card padded={false}>
          <EmptyState kind="search" title={t.group.notFoundTitle} body={t.group.notFoundBody}
            action={<Link href={DEV_GROUP_ROUTES.list} className={buttonClass('secondary')}>{t.group.backToList}</Link>} />
        </Card>
      )}
    </ScreenFrame>
  );
}
