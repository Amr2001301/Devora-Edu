import type { StudentRoutes } from '@/components/students/types';

export const DEV_STUDENT_ROUTES: StudentRoutes = {
  list: '/dev/screens/students',
  create: '/dev/screens/students/new',
  profile: (id) => `/dev/screens/students/${id}`,
  group: (id) => `/dev/screens/groups/${id}`,
};
