'use client';

import type {
  AttendanceDay, AttendanceRoutes, CodePick, MeetingRef, Result, SessionActions, SessionRoster, StudentMonth,
} from '@/components/attendance/types';
import { api } from '@/lib/api-client';
import { toResult } from '../students/students-api';

export const ATTENDANCE_ROUTES: AttendanceRoutes = {
  day: (date) => (date ? `/attendance?date=${date}` : '/attendance'),
  session: (m) => `/attendance/${m.groupId}?date=${m.date}&start=${m.startMin}`,
  group: (id) => `/groups/${id}`,
};

const meetingQuery = (m: MeetingRef) => new URLSearchParams({ groupId: m.groupId, date: m.date, startMin: String(m.startMin) });

export const fetchDay = async (date?: string): Promise<Result<AttendanceDay>> =>
  toResult(await api<AttendanceDay>(`attendance/day${date ? `?${new URLSearchParams({ date })}` : ''}`));

export const fetchSession = async (m: MeetingRef): Promise<Result<SessionRoster>> =>
  toResult(await api<SessionRoster>(`attendance/session?${meetingQuery(m)}`));

export const fetchStudentMonth = async (studentId: string, month: string): Promise<Result<StudentMonth>> =>
  toResult(await api<StudentMonth>(`attendance/students/${studentId}?${new URLSearchParams({ month })}`));

/** Save and mark-by-code for one meeting; both answer with the fresh roster. */
export function sessionActions(m: MeetingRef): SessionActions {
  const ref = { groupId: m.groupId, date: m.date, startMin: m.startMin };
  return {
    save: async (marks) => toResult(await api<SessionRoster>('attendance/session', 'PUT', { ...ref, marks })),
    byCode: async (code, opts) => toResult(await api<{ student: CodePick; roster: SessionRoster }>('attendance/session/code', 'POST', { ...ref, code, ...(opts?.guest ? { guest: true } : {}) })),
  };
}
