import { execSync } from 'node:child_process';

/** Applies migrations to the e2e database (DATABASE_URL, defaulting to the local test DB). */
export default function globalSetup(): void {
  require('./setup-env');
  execSync('pnpm exec prisma migrate deploy', { stdio: 'inherit', env: process.env, cwd: `${__dirname}/..` });
}
