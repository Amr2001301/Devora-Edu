'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePrefs } from '@/components/providers';
import { GroupForm } from '@/components/groups/group-form';
import type { GroupDetail } from '@/components/groups/types';
import { Card, EmptyState, buttonClass } from '@/components/ui';
import { GroupsGate, LoadError, PageSkeleton, useGroupBranches, useGroupsData } from './groups-access';
import { GROUP_ROUTES, bookedOf, fetchGroup, groupFormActions } from './groups-api';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** W12 bound to the API: a new group, or an edit when `id` is given. */
export function GroupFormClient({ id }: { id?: string }) {
  return <GroupsGate manage><FormLoader id={id} /></GroupsGate>;
}

function FormLoader({ id }: { id?: string }) {
  const { t } = usePrefs();
  const branches = useGroupBranches();
  const { state, reload } = useGroupsData({ rooms: true });
  const [group, setGroup] = useState<'loading' | 'notfound' | 'error' | GroupDetail | null>(id ? (UUID.test(id) ? 'loading' : 'notfound') : null);

  const loadGroup = useCallback(async () => {
    if (!id || !UUID.test(id)) return;
    setGroup('loading');
    const r = await fetchGroup(id);
    setGroup(r.ok ? r.data : r.code === 'NOT_FOUND' ? 'notfound' : 'error');
  }, [id]);
  useEffect(() => { void loadGroup(); }, [loadGroup]);

  if (group === 'notfound') {
    return (
      <Card padded={false}>
        <EmptyState kind="search" title={t.group.notFoundTitle} body={t.group.notFoundBody}
          action={<Link href={GROUP_ROUTES.list} className={buttonClass('secondary')}>{t.group.backToList}</Link>} />
      </Card>
    );
  }
  if (state === 'error' || group === 'error') return <LoadError onRetry={() => { void reload(); void loadGroup(); }} />;
  if (state === 'loading' || group === 'loading') return <PageSkeleton />;
  return (
    <GroupForm fees group={group ?? undefined} branches={branches} rooms={state.rooms} teachers={state.teachers} booked={bookedOf(state.groups)}
      defaultBranchId={branches[0]?.id} actions={groupFormActions} routes={GROUP_ROUTES} />
  );
}
