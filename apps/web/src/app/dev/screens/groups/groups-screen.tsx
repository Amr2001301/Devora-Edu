'use client';

import { usePrefs } from '@/components/providers';
import { ScreenFrame, parseState } from '@/components/dev/screen-frame';
import { GroupsList } from '@/components/groups/groups-list';
import { GROUP_BRANCHES, GROUP_TEACHERS } from '@/mock/groups';
import { DEV_GROUP_ROUTES } from './routes';
import { useGroupList } from './use-group-store';

/** W10 wireframe: the real GroupsList on the in-memory store (same rules as the slice 5 API). */
export function GroupsScreen({ state }: { state?: string }) {
  const { t } = usePrefs();
  const view = parseState(state);
  const { groups, reload } = useGroupList(view === 'normal' ? undefined : view);
  return (
    <ScreenFrame mobileTitle={t.groups.title}>
      <GroupsList groups={groups} teachers={GROUP_TEACHERS} branches={GROUP_BRANCHES} routes={DEV_GROUP_ROUTES} onRetry={reload} />
    </ScreenFrame>
  );
}
