/**
 * Subscription plan limits. Checked by the API inside the same transaction as the write
 * (with the center row locked), so two concurrent requests cannot both pass the limit.
 * Values are provisional until the owner sets pricing (see docs/PLAN.md).
 * `null` = unlimited.
 */
export interface PlanLimits {
  /** Active branches. */
  maxBranches: number | null;
  /** Active rooms in one branch. */
  maxRoomsPerBranch: number | null;
  /**
   * Active memberships with the TEACHER role. The solo plan is one teacher in one room, so a group
   * of teachers cannot share a cheap solo account (one room or one teacher account each).
   */
  maxTeachers: number | null;
  /**
   * Devices (active sessions) one user may keep signed in at once. A new sign-in past the limit
   * closes the least recently used session, so one login cannot be shared by several teachers.
   */
  maxDevices: number | null;
}

export const PLANS = {
  trial: { maxBranches: 2, maxRoomsPerBranch: 10, maxTeachers: null, maxDevices: null },
  solo: { maxBranches: 1, maxRoomsPerBranch: 1, maxTeachers: 1, maxDevices: 2 },
  center: { maxBranches: 3, maxRoomsPerBranch: 20, maxTeachers: null, maxDevices: null },
  network: { maxBranches: null, maxRoomsPerBranch: null, maxTeachers: null, maxDevices: null },
} as const satisfies Record<string, PlanLimits>;

export type PlanKey = keyof typeof PLANS;

/** Limits for a stored plan key. An unknown key falls back to the most restrictive plan. */
export function planLimits(plan: string): PlanLimits {
  return (PLANS as Record<string, PlanLimits>)[plan] ?? PLANS.solo;
}

/** true when one more item would still be within `limit` given `current` active items. */
export function withinLimit(current: number, limit: number | null): boolean {
  return limit === null || current < limit;
}

/**
 * Device limit for a user who belongs to centers on these plans: the strictest one wins
 * (a user in any solo center is held to the solo limit). `null` = unlimited.
 */
export function deviceLimit(plans: string[]): number | null {
  let limit: number | null = null;
  for (const p of plans) {
    const l = planLimits(p).maxDevices;
    if (l !== null && (limit === null || l < limit)) limit = l;
  }
  return limit;
}
