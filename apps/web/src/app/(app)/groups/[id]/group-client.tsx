'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePrefs } from '@/components/providers';
import { GroupDetailView } from '@/components/groups/group-detail';
import type { GroupDetail } from '@/components/groups/types';
import { Card, EmptyState, buttonClass } from '@/components/ui';
import { GroupsGate, LoadError, PageSkeleton, useCanManageGroups } from '../groups-access';
import { GROUP_ROUTES, fetchGroup, groupDetailActions } from '../groups-api';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** W17 bound to the API. Groups outside the member's scope (other branch, another teacher's) answer 404. */
export function GroupClient({ id }: { id: string }) {
  return <GroupsGate><Group id={id} /></GroupsGate>;
}

function Group({ id }: { id: string }) {
  const { t } = usePrefs();
  const canManage = useCanManageGroups();
  const valid = UUID.test(id);
  const [state, setState] = useState<'loading' | 'notfound' | 'error' | GroupDetail>(valid ? 'loading' : 'notfound');
  const actions = useMemo(() => groupDetailActions(id), [id]);

  const load = useCallback(async () => {
    if (!valid) return;
    setState('loading');
    const r = await fetchGroup(id);
    setState(r.ok ? r.data : r.code === 'NOT_FOUND' ? 'notfound' : 'error');
  }, [id, valid]);
  useEffect(() => { void load(); }, [load]);

  if (state === 'loading') return <PageSkeleton />;
  if (state === 'error') return <LoadError onRetry={() => void load()} />;
  if (state === 'notfound') {
    return (
      <Card padded={false}>
        <EmptyState kind="search" title={t.group.notFoundTitle} body={t.group.notFoundBody}
          action={<Link href={GROUP_ROUTES.list} className={buttonClass('secondary')}>{t.group.backToList}</Link>} />
      </Card>
    );
  }
  return <GroupDetailView key={state.id} group={state} actions={actions} routes={GROUP_ROUTES} canManage={canManage} fees onChange={setState} />;
}
