import { loadEnv } from '../config/env';

/** Stricter per-IP limit for sensitive auth endpoints (read lazily so tests can configure it). */
export const AUTH_THROTTLE = {
  default: { limit: () => loadEnv().AUTH_RATE_LIMIT_PER_MINUTE, ttl: 60_000 },
};
