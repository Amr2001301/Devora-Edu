import type { FeeType, Grade } from '@devora/shared';
import type { Result } from '@/components/students/types';

export type { Result };

/** Shapes returned by the groups API (slice 5). Same for the mock wireframes and the real screens. */
export interface GroupSlot {
  id?: string;
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number;
  /** Minutes from midnight, center time. */
  startMin: number;
  endMin: number;
  roomId: string;
  roomName: string;
}

export interface GroupListItem {
  id: string;
  name: string;
  subject: string;
  grade: Grade;
  capacity: number;
  active: boolean;
  branchId: string;
  branchName: string;
  teacherId: string;
  teacherName: string;
  createdAt: string;
  slots: GroupSlot[];
  enrolled: number;
  /** Price (slice 7): null = not billed. Piasters. */
  feeType: FeeType | null;
  feeAmount: number;
  installments: number;
}

export interface GroupStudent { id: string; code: number; name: string; grade: Grade; active: boolean; joinedAt: string }

export interface GroupDetail extends GroupListItem { students: GroupStudent[] }

export interface SlotInput { weekday: number; startMin: number; endMin: number; roomId: string }

export interface GroupInput {
  name: string;
  subject: string;
  grade: Grade;
  branchId: string;
  teacherId: string;
  capacity: number;
  slots: SlotInput[];
  /** Price (slice 7). Left out = unchanged. */
  feeType?: FeeType | null;
  feeAmount?: number;
  installments?: number;
}

/** A teacher that can be picked (active members with the TEACHER role). */
export interface TeacherOption { id: string; name: string; allBranches: boolean; branchIds: string[] }
export interface RoomOption { id: string; name: string; branchId: string; capacity: number; active: boolean }
export interface GroupBranch { id: string; name: string }

/** Details of a SCHEDULE_CONFLICT error (`groupName` is null for a group in a branch the user cannot see). */
export interface ConflictInfo {
  kind: 'room' | 'teacher';
  slot: number;
  groupId: string | null;
  groupName: string | null;
  weekday: number;
  startMin: number;
  endMin: number;
}

/** A student that can be added to a group (search result). */
export interface StudentPick { id: string; code: number; name: string; grade: Grade; active: boolean }

export interface GroupFormActions {
  create: (d: GroupInput) => Promise<Result<GroupDetail>>;
  update: (id: string, d: GroupInput) => Promise<Result<GroupDetail>>;
}

export interface GroupDetailActions {
  setActive: (active: boolean) => Promise<Result<GroupDetail>>;
  enroll: (studentId: string) => Promise<Result<GroupDetail>>;
  unenroll: (studentId: string) => Promise<Result<GroupDetail>>;
  searchStudents: (q: string) => Promise<Result<StudentPick[]>>;
}

export interface GroupRoutes {
  list: string;
  schedule: string;
  create: string;
  detail: (id: string) => string;
  edit: (id: string) => string;
  student: (id: string) => string;
}
