'use client';

import { useMemo } from 'react';
import { usePrefs } from '@/components/providers';
import { ScreenFrame } from '@/components/dev/screen-frame';
import { GroupForm } from '@/components/groups/group-form';
import type { GroupFormActions } from '@/components/groups/types';
import { GROUP_BRANCHES, GROUP_ROOMS, GROUP_TEACHERS, groupStore } from '@/mock/groups';
import { DEV_GROUP_ROUTES } from './routes';

/** W12 wireframe (new group, or edit with an id). Try Saturday 16:00 in "قاعة 2" to see a room clash. */
export function GroupFormScreen({ id }: { id?: string }) {
  const { t } = usePrefs();
  const store = useMemo(() => groupStore(), []);
  const group = id ? store.get(id) ?? undefined : undefined;
  const actions = useMemo<GroupFormActions>(() => ({ create: (d) => store.create(d), update: (gid, d) => store.update(gid, d) }), [store]);
  return (
    <ScreenFrame mobileTitle={group?.name ?? t.group.newTitle}>
      <GroupForm group={group} branches={GROUP_BRANCHES} rooms={GROUP_ROOMS} teachers={GROUP_TEACHERS} booked={store.booked()} defaultBranchId="b1" actions={actions} routes={DEV_GROUP_ROUTES} fees />
    </ScreenFrame>
  );
}
