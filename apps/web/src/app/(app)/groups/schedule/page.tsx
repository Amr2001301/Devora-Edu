'use client';

import { WeeklySchedule } from '@/components/groups/weekly-schedule';
import { GroupsGate, LoadError, PageSkeleton, useCanManageGroups, useCenterToday, useGroupBranches, useGroupsData } from '../groups-access';
import { GROUP_ROUTES } from '../groups-api';

/** W11 bound to the API; "today" is the center's day, not the browser's. */
export default function SchedulePage() {
  return <GroupsGate><Schedule /></GroupsGate>;
}

function Schedule() {
  const branches = useGroupBranches();
  const canManage = useCanManageGroups();
  const today = useCenterToday();
  const { state, reload } = useGroupsData({ rooms: true });
  if (state === 'loading') return <PageSkeleton />;
  if (state === 'error') return <LoadError onRetry={() => void reload()} />;
  return <WeeklySchedule groups={state.groups} branches={branches} rooms={state.rooms} teachers={state.teachers} routes={GROUP_ROUTES} canManage={canManage} today={today} />;
}
