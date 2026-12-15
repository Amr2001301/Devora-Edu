import type { AppPrismaClient } from '../prisma/prisma.service';

/**
 * Runs `fn` only if no other instance holds the lock `key` (Postgres transaction-scoped
 * advisory lock). Used by @nestjs/schedule jobs so they never run twice when the API is
 * scaled to several instances. Returns `{ ran: false }` if another instance has it.
 * Note: `fn` runs inside the lock's transaction lifetime but should use its own queries.
 */
export async function runExclusive<T>(
  prisma: AppPrismaClient,
  key: string,
  fn: () => Promise<T>,
): Promise<{ ran: true; result: T } | { ran: false }> {
  return prisma.$transaction(
    async (tx) => {
      // TENANT-SAFE: no tenant data is read; this only takes a global advisory lock by name.
      const rows = await tx.$queryRaw<{ locked: boolean }[]>`SELECT pg_try_advisory_xact_lock(hashtext(${key})) AS locked`;
      if (!rows[0]?.locked) return { ran: false as const };
      return { ran: true as const, result: await fn() };
    },
    { timeout: 10 * 60 * 1000, maxWait: 5000 },
  );
}
