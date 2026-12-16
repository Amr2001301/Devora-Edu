import type { AttendanceRoutes } from '@/components/attendance/types';

export const DEV_ATTENDANCE_ROUTES: AttendanceRoutes = {
  day: (date) => (date ? `/dev/screens/attendance?date=${date}` : '/dev/screens/attendance'),
  session: (m) => `/dev/screens/attendance/${m.groupId}?date=${m.date}&start=${m.startMin}`,
  group: (id) => `/dev/screens/groups/${id}`,
};

export type MockRole = 'owner' | 'staff' | 'teacher';
export const roleOf = (as?: string): MockRole => (as === 'teacher' || as === 'staff' ? as : 'owner');
