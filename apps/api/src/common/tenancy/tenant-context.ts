import { AsyncLocalStorage } from 'node:async_hooks';

/** Per-request context. Mutable so the auth guard can fill it after the middleware opens it. */
export interface RequestContextStore {
  centerId?: string;
  userId?: string;
  ip?: string;
  /** Set only inside `withoutTenant()`. */
  bypassTenant?: boolean;
}

const storage = new AsyncLocalStorage<RequestContextStore>();

export function runWithContext<T>(store: RequestContextStore, fn: () => T): T {
  return storage.run(store, fn);
}

export function getContext(): RequestContextStore | undefined {
  return storage.getStore();
}

export function currentCenterId(): string | undefined {
  return storage.getStore()?.centerId;
}

/**
 * Runs `fn` with tenant enforcement disabled.
 * ONLY for: auth, signup / platform admin, and seed scripts — and the caller must
 * filter explicitly (e.g. `where: { centerId, userId }`). Every call site is reviewed.
 */
export function withoutTenant<T>(fn: () => T | PromiseLike<T>): Promise<T> {
  const parent = storage.getStore();
  // Await inside the scope: Prisma queries are lazy and run when awaited.
  return storage.run({ ...parent, bypassTenant: true }, async () => await fn());
}

/** Runs `fn` scoped to one center (used by jobs and scripts that act for a specific center). */
export function withTenant<T>(centerId: string, fn: () => T | PromiseLike<T>): Promise<T> {
  const parent = storage.getStore();
  return storage.run({ ...parent, centerId, bypassTenant: false }, async () => await fn());
}
