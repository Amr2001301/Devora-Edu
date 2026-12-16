'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { usePrefs } from '@/components/providers';
import type { GroupBranch, GroupListItem, RoomOption, TeacherOption } from '@/components/groups/types';
import { Button, Card, EmptyState, Skeleton } from '@/components/ui';
import { useSession } from '../app-session';
import { fetchGroups, fetchRooms, fetchTeachers, teachersOf } from './groups-api';

/** Owners and the front desk manage groups; a teacher reads their own (the API scopes it). */
export function useCanManageGroups(): boolean {
  const { roles } = useSession().center;
  return roles.includes('OWNER') || roles.includes('STAFF');
}

function Forbidden() {
  const { t } = usePrefs();
  return (
    <div className="surface rounded-2xl p-6">
      <EmptyState kind="error" title={t.states.forbiddenTitle} body={t.states.forbiddenBody} />
    </div>
  );
}

/** Groups pages: owner, front desk and teachers. `manage` limits a page to those who can change groups. */
export function GroupsGate({ manage = false, children }: { manage?: boolean; children: ReactNode }) {
  const { roles } = useSession().center;
  const canManage = useCanManageGroups();
  if (manage ? canManage : canManage || roles.includes('TEACHER')) return <>{children}</>;
  return <Forbidden />;
}

/** Branches the member may use: the API returns only active ones in their scope. */
export function useGroupBranches(): GroupBranch[] {
  return useSession().center.branches;
}

/** Weekday (0 = Sunday) now, in the center's time zone. */
export function useCenterToday(): number {
  const { timezone } = useSession().center;
  const day = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: timezone }).format(new Date());
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(day);
}

export interface GroupsData { groups: GroupListItem[]; teachers: TeacherOption[]; rooms: RoomOption[] }

/**
 * Loads the groups the member can see, plus teachers (from the members list for managers, from the
 * groups themselves for a teacher) and, when asked, rooms.
 */
export function useGroupsData({ rooms: withRooms = false } = {}) {
  const canManage = useCanManageGroups();
  const [state, setState] = useState<'loading' | 'error' | GroupsData>('loading');

  const load = useCallback(async () => {
    setState('loading');
    const [groups, teachers, rooms] = await Promise.all([
      fetchGroups(),
      canManage ? fetchTeachers() : Promise.resolve(null),
      withRooms ? fetchRooms() : Promise.resolve(null),
    ]);
    if (!groups.ok || (teachers && !teachers.ok) || (rooms && !rooms.ok)) return setState('error');
    setState({
      groups: groups.data,
      teachers: teachers?.ok ? teachers.data : teachersOf(groups.data),
      rooms: rooms?.ok ? rooms.data : [],
    });
  }, [canManage, withRooms]);

  useEffect(() => { void load(); }, [load]);
  return { state, reload: load };
}

export function PageSkeleton() {
  return (
    <div aria-busy className="flex flex-col gap-6">
      <Skeleton className="h-32 rounded-2xl" />
      <div className="grid gap-6 lg:grid-cols-12"><Skeleton className="h-72 rounded-2xl lg:col-span-8" /><Skeleton className="h-72 rounded-2xl lg:col-span-4" /></div>
    </div>
  );
}

export function LoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = usePrefs();
  return (
    <Card padded={false}>
      <EmptyState kind="error" title={t.states.errorTitle} body={t.states.errorBody} action={<Button onClick={onRetry}>{t.common.retry}</Button>} />
    </Card>
  );
}
