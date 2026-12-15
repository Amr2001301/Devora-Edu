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
}

export const PLANS = {
  trial: { maxBranches: 2, maxRoomsPerBranch: 10 },
  solo: { maxBranches: 1, maxRoomsPerBranch: 3 },
  center: { maxBranches: 3, maxRoomsPerBranch: 20 },
  network: { maxBranches: null, maxRoomsPerBranch: null },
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
