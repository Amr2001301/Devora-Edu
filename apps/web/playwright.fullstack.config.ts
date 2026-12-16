import { randomBytes } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';
import { FULLSTACK } from './e2e-fullstack/env';

/**
 * Full-stack browser tests: real API (built) + real PostgreSQL + production web build.
 * Run: pnpm --filter @devora/web test:e2e:fullstack   (needs Postgres; see CLAUDE.md)
 */
// Throwaway keys made fresh for every run: nothing secret is stored in the repo or CI config.
// (Only the main process starts the servers, so per-process values are fine.)
const apiEnv = {
  DATABASE_URL: FULLSTACK.databaseUrl,
  PORT: String(FULLSTACK.apiPort),
  CORS_ORIGINS: FULLSTACK.web,
  JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
  TOTP_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
  // Every test signs in from the same address; the limiter itself is covered by the API's rate-limit e2e test.
  AUTH_RATE_LIMIT_PER_MINUTE: '60',
};

const skipBuild = process.env.FULLSTACK_SKIP_BUILD === '1';

export default defineConfig({
  testDir: './e2e-fullstack',
  timeout: 90_000,
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: FULLSTACK.web, trace: 'off' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // Applies migrations (creates the database if needed), then serves the built API.
      command: `${skipBuild ? '' : 'pnpm build && '}pnpm exec prisma migrate deploy && node dist/main.js`,
      cwd: '../api',
      url: `${FULLSTACK.api}/health`,
      reuseExistingServer: false,
      timeout: 180_000,
      env: apiEnv,
    },
    {
      // Same build as the UI suite (dev routes on), so the two can share one `next build`.
      command: `${skipBuild ? '' : 'pnpm build && '}pnpm exec next start -p ${FULLSTACK.webPort}`,
      url: `${FULLSTACK.web}/login`,
      reuseExistingServer: false,
      timeout: 240_000,
      env: { API_URL: FULLSTACK.api, COOKIE_SECURE: 'false', NEXT_PUBLIC_ENABLE_DEV_ROUTES: '1' },
    },
  ],
});
