import type { FinanceRoutes, StudentDues } from '@/components/finance/types';
import type { MeetingRef, StudentMonth } from '@/components/attendance/types';
import type { ErrorCode, Grade, GuardianRelation } from '@devora/shared';

/** Shapes returned by the students API (slice 4). Same for the mock wireframes and the real screens. */
export interface StudentGuardian {
  id: string;
  name: string;
  phone: string;
  relation: GuardianRelation;
  primary: boolean;
}

export interface StudentListItem {
  id: string;
  code: number;
  name: string;
  grade: Grade;
  active: boolean;
  branchId: string;
  branchName: string;
  createdAt: string;
  primaryGuardian: StudentGuardian | null;
}

export interface StudentPage {
  items: StudentListItem[];
  total: number;
  page: number;
  pageSize: number;
  /** Under the current search/filters, ignoring the status tab. `newThisMonth` uses the center's time zone. */
  counts: { all: number; active: number; inactive: number; newThisMonth: number };
}

export type StudentStatus = 'all' | 'active' | 'inactive';
export type StudentSort = 'name' | 'code' | 'createdAt';

export interface StudentQuery {
  q: string;
  grade: Grade | '';
  branchId: string;
  status: StudentStatus;
  sort: StudentSort;
  dir: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface StudentSibling { id: string; name: string; code: number; active: boolean }

/** A group the student attends now (slice 5), with its weekly times. */
export interface StudentGroup {
  id: string;
  name: string;
  subject: string;
  active: boolean;
  branchName: string;
  teacherName: string;
  joinedAt: string;
  slots: { weekday: number; startMin: number; endMin: number }[];
}

export interface StudentDetail extends Omit<StudentListItem, 'primaryGuardian'> {
  phone: string | null;
  school: string | null;
  notes: string | null;
  consentAt: string;
  consentBy: string | null;
  createdBy: string | null;
  updatedAt: string;
  guardians: StudentGuardian[];
  siblings: StudentSibling[];
  groups: StudentGroup[];
}

export interface GuardianMatch {
  id: string;
  name: string;
  phone: string;
  students: { id: string; name: string; code: number; grade: Grade; active: boolean; relation: GuardianRelation }[];
}

/** A branch the user may pick (only active ones are offered for new students). */
export interface StudentBranch { id: string; name: string; active: boolean }

/** Outcome of a call: data, or the API error code (translated by the screen) with field errors and details. */
export type Result<T> =
  | { ok: true; data: T }
  | { ok: false; code: ErrorCode; fields?: Record<string, string[]>; details?: Record<string, unknown> };

export interface GuardianInput { name: string; phone: string; relation: GuardianRelation; primary?: boolean }

export interface NewStudentInput {
  name: string;
  grade: Grade;
  branchId: string;
  phone?: string;
  school?: string;
  notes?: string;
  guardians: GuardianInput[];
  consent: boolean;
  allowDuplicate?: boolean;
}

/** Profile edit: '' clears an optional field. */
export interface ProfileInput { name: string; grade: Grade; branchId: string; phone: string; school: string; notes: string }

export interface NewStudentActions {
  lookupGuardian: (phone: string) => Promise<Result<GuardianMatch | null>>;
  create: (d: NewStudentInput) => Promise<Result<StudentDetail>>;
}

/** Profile mutations. Each returns the fresh student so the screen can re-render. */
export interface ProfileActions {
  update: (d: ProfileInput) => Promise<Result<StudentDetail>>;
  setActive: (active: boolean) => Promise<Result<StudentDetail>>;
  linkGuardian: (g: GuardianInput) => Promise<Result<StudentDetail>>;
  setPrimary: (guardianId: string) => Promise<Result<StudentDetail>>;
  unlinkGuardian: (guardianId: string) => Promise<Result<StudentDetail>>;
  /** Edits the guardian record (name/phone, shared with siblings) and the relation to this student. */
  updateGuardian: (guardianId: string, d: GuardianInput) => Promise<Result<StudentDetail>>;
  lookupGuardian: (phone: string) => Promise<Result<GuardianMatch | null>>;
  /** Group membership (slice 5). The profile shows its groups section only when this is given. */
  groups?: StudentGroupActions;
  /** The month's attendance (slice 6). `thisMonth` is the center's current YYYY-MM. */
  attendance?: { month: (month: string) => Promise<Result<StudentMonth>>; thisMonth: string };
  /** Fees (slice 7). The profile shows its fees card only when this is given. */
  dues?: { load: () => Promise<Result<StudentDues>>; routes: FinanceRoutes };
}

export interface StudentGroupActions {
  /** Active groups the student could join. */
  joinable: () => Promise<Result<JoinableGroup[]>>;
  join: (groupId: string) => Promise<Result<StudentDetail>>;
  leave: (groupId: string) => Promise<Result<StudentDetail>>;
}

/** A group offered in "add to group" (slice 5). */
export interface JoinableGroup {
  id: string; name: string; subject: string; grade: Grade; teacherName: string; branchName: string;
  capacity: number; enrolled: number; slots: { weekday: number; startMin: number; endMin: number }[];
}

/** Where links go: the wireframes live under /dev/screens, the real screens under /students. */
export interface StudentRoutes {
  list: string;
  create: string;
  profile: (id: string) => string;
  /** Group page (slice 5). */
  group?: (id: string) => string;
  /** Attendance sheet of one meeting (slice 6). */
  session?: (m: MeetingRef) => string;
}
