// E2E defaults. CI and local runs point DATABASE_URL at a disposable test database.
// These values are test-only fixtures, not secrets.
process.env.DATABASE_URL ??= 'postgresql://devora:devora@localhost:5432/devora_edu_test';
process.env.JWT_ACCESS_SECRET ??= 'e2e-only-secret-e2e-only-secret-e2e-only-secret';
process.env.TOTP_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64');
// High limits so the suite itself is not throttled; rate limiting has its own test file.
process.env.RATE_LIMIT_PER_MINUTE ??= '100000';
process.env.AUTH_RATE_LIMIT_PER_MINUTE ??= '100000';
// Jobs never tick on their own in tests: the suite calls the work directly at a chosen time.
process.env.JOBS_ENABLED ??= 'false';
