'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { GroupListItem } from '@/components/groups/types';
import { groupStore } from '@/mock/groups';

/** Loads the mock list once per screen (and again on `reload`). */
export function useGroupList(frozen?: 'loading' | 'error' | 'empty') {
  const store = useMemo(() => groupStore(), []);
  const [groups, setGroups] = useState<GroupListItem[] | 'loading' | 'error'>(frozen === 'error' ? 'error' : 'loading');
  const reload = useCallback(() => {
    if (frozen === 'loading' || frozen === 'error') return;
    if (frozen === 'empty') { setGroups([]); return; }
    setGroups('loading');
    void store.list().then((r) => setGroups(r.ok ? r.data : 'error'));
  }, [store, frozen]);
  useEffect(() => { reload(); }, [reload]);
  return { store, groups, reload };
}
