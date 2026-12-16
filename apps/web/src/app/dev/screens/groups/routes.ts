import type { GroupRoutes } from '@/components/groups/types';

export const DEV_GROUP_ROUTES: GroupRoutes = {
  list: '/dev/screens/groups',
  schedule: '/dev/screens/groups/schedule',
  create: '/dev/screens/groups/new',
  detail: (id) => `/dev/screens/groups/${id}`,
  edit: (id) => `/dev/screens/groups/${id}/edit`,
  student: (id) => `/dev/screens/students/${id}`,
};
