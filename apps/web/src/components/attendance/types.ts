import type { AttendanceCounts, AttendanceStatus, Grade } from '@devora/shared';
import type { Result } from '@/components/students/types';

export type { AttendanceCounts, AttendanceStatus, Result };

/** Shapes returned by the attendance API (slice 6). Same for the wireframes and the real screens. */
export interface DaySession {
  groupId: string; groupName: string; subject: string; grade: Grade; active: boolean;
  branchId: string; branchName: string; teacherName: string; enrolled: number;
  startMin: number; endMin: number; roomName: string;
  /** null until attendance is first saved. */
  sessionId: string | null;
  counts: AttendanceCounts | null;
}

export interface AttendanceDay {
  date: string; weekday: number; isToday: boolean; editable: boolean; timezone: string;
  sessions: DaySession[];
}

export type NoticeStatus = 'PENDING' | 'SENT' | 'FAILED' | 'CANCELLED';

export interface RosterStudent {
  id: string; code: number; name: string; grade: Grade; active: boolean;
  /** false => a guest (attended without being in the group). */
  enrolled: boolean; guest: boolean;
  status: AttendanceStatus | null; markedAt: string | null;
  notice: { status: NoticeStatus; sendAfter: string; sentAt: string | null } | null;
}

export interface SessionRoster {
  group: { id: string; name: string; subject: string; grade: Grade; active: boolean; branchName: string; teacherName: string };
  date: string; weekday: number; startMin: number; endMin: number; roomName: string;
  sessionId: string | null; takenAt: string | null;
  isToday: boolean; editable: boolean; lockReason: 'future' | 'closed' | null; timezone: string;
  counts: AttendanceCounts; rate: number | null;
  students: RosterStudent[];
}

export interface MeetingRef { groupId: string; date: string; startMin: number }
export interface Mark { studentId: string; status: AttendanceStatus; guest?: boolean }
export interface CodePick { id: string; code: number; name: string; grade: Grade; active: boolean }

export interface SessionActions {
  save: (marks: Mark[]) => Promise<Result<SessionRoster>>;
  byCode: (code: number, opts?: { guest?: boolean }) => Promise<Result<{ student: CodePick; roster: SessionRoster }>>;
}

export interface MonthRecord { date: string; startMin: number; endMin: number; groupId: string; groupName: string; subject: string; status: AttendanceStatus; guest: boolean }
export interface StudentMonth { month: string; counts: AttendanceCounts; rate: number | null; records: MonthRecord[] }

export interface AttendanceRoutes {
  day: (date?: string) => string;
  session: (m: MeetingRef) => string;
  group: (id: string) => string;
}
