import { planLimits, withinLimit, type PlanLimits } from '@devora/shared';
import { Errors } from '../errors/errors';
import type { TxClient } from '../prisma/prisma.service';

/**
 * Locks the center row for the rest of the transaction and returns its plan limits.
 * Every write that is bounded by a plan limit calls this first, so concurrent requests for the
 * same center are serialized and the count-then-insert cannot overshoot the limit.
 */
export async function lockCenterPlan(tx: TxClient, centerId: string): Promise<PlanLimits> {
  // TENANT-SAFE: locks exactly the caller's own center row (centerId comes from the verified membership).
  const rows = await tx.$queryRaw<{ plan: string }[]>`SELECT "plan" FROM "Center" WHERE "id" = ${centerId}::uuid FOR UPDATE`;
  if (rows.length === 0) throw Errors.notFound();
  return planLimits(rows[0]!.plan);
}

export function assertWithinLimit(current: number, limit: number | null): void {
  if (!withinLimit(current, limit)) throw Errors.planLimitReached({ limit });
}
