import type { ErrorCode } from '@devora/shared';

/** Data the settings screen renders. Same shape for the mock wireframe and the real API. */
export interface SettingsCenter {
  id: string;
  name: string;
  defaultLocale: 'ar' | 'en';
  numeralSystem: 'LATIN' | 'ARABIC_INDIC';
  timezone: string;
  plan: string;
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

export interface CenterInput { name: string; defaultLocale: 'ar' | 'en'; numeralSystem: 'LATIN' | 'ARABIC_INDIC' }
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

export type SettingsTab = 'general' | 'branches' | 'plan';
