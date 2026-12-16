'use client';

import { GroupsList } from '@/components/groups/groups-list';
import { GroupsGate, useCanManageGroups, useGroupBranches, useGroupsData } from './groups-access';
import { GROUP_ROUTES } from './groups-api';

/** W10 bound to the API. */
export default function GroupsPage() {
  return <GroupsGate><Groups /></GroupsGate>;
}

function Groups() {
  const branches = useGroupBranches();
  const canManage = useCanManageGroups();
  const { state, reload } = useGroupsData();
  const groups = typeof state === 'string' ? state : state.groups;
  const teachers = typeof state === 'string' ? [] : state.teachers;
  return <GroupsList groups={groups} teachers={teachers} branches={branches} routes={GROUP_ROUTES} canManage={canManage} onRetry={() => void reload()} />;
}
