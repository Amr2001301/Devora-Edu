/**
 * Typed, validated environment. Fails fast at boot when something required is missing.
 * Every variable here is documented in apps/api/.env.example.
 */
function required(name: string): string {
  const value = process.env[name];
  if (!value || !value.trim()) throw new Error(`Missing required env var ${name} (see .env.example)`);
  return value;
}

function int(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) throw new Error(`Env var ${name} must be a non-negative integer`);
  return n;
}

export interface AppEnv {
  PORT: number;
  CORS_ORIGINS: string[];
  JWT_ACCESS_SECRET: string;
  JWT_ACCESS_TTL_SECONDS: number;
  REFRESH_TTL_DAYS: number;
  TOTP_ENCRYPTION_KEY: Buffer;
  TOTP_ISSUER: string;
  LOGIN_MAX_ATTEMPTS: number;
  LOGIN_LOCK_MINUTES: number;
  RATE_LIMIT_PER_MINUTE: number;
  AUTH_RATE_LIMIT_PER_MINUTE: number;
  /** Periodic jobs (absence notices). Off in tests, which run the work directly. */
  JOBS_ENABLED: boolean;
  /** Delivery channel for guardian notifications. Only `mock` exists until real push keys are provided. */
  NOTIFICATION_CHANNEL: 'mock';
}

let cached: AppEnv | undefined;

function channel(v: string | undefined): 'mock' {
  if (!v || v === 'mock') return 'mock';
  throw new Error(`NOTIFICATION_CHANNEL=${v} is not available (only "mock" until real push credentials are configured)`);
}

export function loadEnv(): AppEnv {
  if (cached) return cached;
  const jwtSecret = required('JWT_ACCESS_SECRET');
  if (jwtSecret.length < 32) throw new Error('JWT_ACCESS_SECRET must be at least 32 characters');
  const totpKey = Buffer.from(required('TOTP_ENCRYPTION_KEY'), 'base64');
  if (totpKey.length !== 32) throw new Error('TOTP_ENCRYPTION_KEY must be 32 bytes, base64-encoded');
  required('DATABASE_URL');
  cached = {
    PORT: int('PORT', 4000),
    CORS_ORIGINS: (process.env.CORS_ORIGINS ?? 'http://localhost:3000').split(',').map((s) => s.trim()).filter(Boolean),
    JWT_ACCESS_SECRET: jwtSecret,
    JWT_ACCESS_TTL_SECONDS: int('JWT_ACCESS_TTL_SECONDS', 900),
    REFRESH_TTL_DAYS: int('REFRESH_TTL_DAYS', 30),
    TOTP_ENCRYPTION_KEY: totpKey,
    TOTP_ISSUER: process.env.TOTP_ISSUER || 'Devora Edu',
    LOGIN_MAX_ATTEMPTS: int('LOGIN_MAX_ATTEMPTS', 5),
    LOGIN_LOCK_MINUTES: int('LOGIN_LOCK_MINUTES', 15),
    RATE_LIMIT_PER_MINUTE: int('RATE_LIMIT_PER_MINUTE', 120),
    AUTH_RATE_LIMIT_PER_MINUTE: int('AUTH_RATE_LIMIT_PER_MINUTE', 10),
    JOBS_ENABLED: (process.env.JOBS_ENABLED ?? 'true') !== 'false',
    NOTIFICATION_CHANNEL: channel(process.env.NOTIFICATION_CHANNEL),
  };
  return cached;
}

/** Test helper: forget the cached env so a test can change process.env. */
export function resetEnvCache(): void {
  cached = undefined;
}
