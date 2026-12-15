import type { CenterRole } from '@prisma/client';

export interface CenterAccess {
  centerId: string;
  membershipId: string;
  roles: CenterRole[];
  /** null => all branches of the center. */
  branchIds: string[] | null;
}

export interface AuthContext {
  userId: string;
  sessionId: string;
  isPlatformAdmin: boolean;
  /** Present only on center-scoped (@Roles) routes. */
  center?: CenterAccess;
}

export const CENTER_HEADER = 'x-center-id';
