'use client';

import { usePrefs } from '@/components/providers';
import { ScreenFrame } from '@/components/dev/screen-frame';
import { WeeklySchedule } from '@/components/groups/weekly-schedule';
import { GROUP_BRANCHES, GROUP_ROOMS, GROUP_TEACHERS } from '@/mock/groups';
import { DEV_GROUP_ROUTES } from '../routes';
import { useGroupList } from '../use-group-store';

/** W11 wireframe. Saturday is "today" so review screenshots are stable. */
export default function Page() {
  const { t } = usePrefs();
  const { groups } = useGroupList();
  return (
    <ScreenFrame mobileTitle={t.schedule.title}>
      <WeeklySchedule groups={groups} branches={GROUP_BRANCHES} rooms={GROUP_ROOMS} teachers={GROUP_TEACHERS} routes={DEV_GROUP_ROUTES} today={6} />
    </ScreenFrame>
  );
}
