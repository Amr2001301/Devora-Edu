import type { ErrorCode } from '@devora/shared';

/** Data the settings screen renders. Same shape for the mock wireframe and the real API. */
export interface SettingsCenter {
  id: string;
  name: string;
  defaultLocale: 'ar' | 'en';
  numeralSystem: 'LATIN' | 'ARABIC_INDIC';
  timezone: string;
  plan: string;
  /** Minutes between marking a student absent and alerting the guardian (slice 6). Hidden when not given. */
  absenceNoticeDelayMin?: number;
}

export interface SettingsRoom {
  id: string;
  branchId: string;
  name: string;
  capacity: number;
  active: boolean;
}

export interface SettingsBranch {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  active: boolean;
  rooms: SettingsRoom[];
}

/** Outcome of a mutation: the API error code (translated by the screen) or success. */
export type ActionResult = { ok: true } | { ok: false; code: ErrorCode; fields?: Record<string, string[]> };

export interface CenterInput { name: string; defaultLocale: 'ar' | 'en'; numeralSystem: 'LATIN' | 'ARABIC_INDIC'; absenceNoticeDelayMin?: number }
export interface BranchInput { name: string; address: string; phone: string }
export interface RoomInput { name: string; capacity: number }

/** Mutations. The container refreshes `branches`/`center` after a successful call. */
export interface SettingsActions {
  saveCenter: (d: CenterInput) => Promise<ActionResult>;
  createBranch: (d: BranchInput) => Promise<ActionResult>;
  updateBranch: (id: string, d: BranchInput) => Promise<ActionResult>;
  setBranchActive: (id: string, active: boolean) => Promise<ActionResult>;
  createRoom: (branchId: string, d: RoomInput) => Promise<ActionResult>;
  updateRoom: (id: string, d: RoomInput) => Promise<ActionResult>;
  setRoomActive: (id: string, active: boolean) => Promise<ActionResult>;
}

export type SettingsTab = 'general' | 'branches' | 'team' | 'plan';

/** Staff-side roles managed from the Team tab. */
export type TeamRole = 'OWNER' | 'TEACHER' | 'STAFF' | 'ACCOUNTANT';
export const TEAM_ROLES: TeamRole[] = ['OWNER', 'TEACHER', 'STAFF', 'ACCOUNTANT'];

export interface SettingsMember {
  id: string;
  userId: string;
  name: string;
  email: string | null;
  phone: string | null;
  roles: TeamRole[];
  active: boolean;
  allBranches: boolean;
  branchIds: string[];
}

export interface AccessInput { roles: TeamRole[]; allBranches: boolean; branchIds: string[] }
export interface MemberInput extends AccessInput { name: string; email?: string; phone?: string }

/** A one-time password the owner must hand over (null when an existing account was added). */
export type PasswordResult = { ok: true; temporaryPassword: string | null } | { ok: false; code: ErrorCode; fields?: Record<string, string[]> };

export interface TeamActions {
  invite: (d: MemberInput) => Promise<PasswordResult>;
  update: (id: string, d: AccessInput) => Promise<ActionResult>;
  setActive: (id: string, active: boolean) => Promise<ActionResult>;
  resetPassword: (id: string) => Promise<PasswordResult>;
}

/** Everything the Team tab needs. The tab is shown only when this is passed. */
export interface TeamData {
  members: SettingsMember[];
  selfUserId: string;
  actions: TeamActions;
}
