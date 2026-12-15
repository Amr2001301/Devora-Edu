import type { CenterAccess } from './auth-context';

/**
 * Prisma `where` fragment limiting a query to the branches this member may see.
 * `null` branchIds means all branches of the center (the tenant extension already limits to the center).
 */
export function branchScope(access: CenterAccess, field = 'branchId'): Record<string, unknown> {
  return access.branchIds ? { [field]: { in: access.branchIds } } : {};
}

export function canSeeBranch(access: CenterAccess, branchId: string): boolean {
  return access.branchIds === null || access.branchIds.includes(branchId);
}
