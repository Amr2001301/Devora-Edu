# Devora Edu

SaaS for Egyptian tutoring centers and independent teachers — by Devora Software Solutions.

- Product plan (Arabic): [`docs/PLAN.md`](docs/PLAN.md)
- Engineering rules: [`CLAUDE.md`](CLAUDE.md)

## Quick start

```bash
pnpm install
docker compose up -d postgres          # PostgreSQL 16 (creates devora_edu + devora_edu_test)
cp apps/api/.env.example apps/api/.env # then fill JWT_ACCESS_SECRET and TOTP_ENCRYPTION_KEY
pnpm --filter @devora/api exec prisma migrate dev
pnpm --filter @devora/api seed:admin -- --email you@example.com --name "Your Name"
pnpm --filter @devora/api dev           # http://localhost:4000
```

## Checks (same as CI)

```bash
pnpm typecheck
pnpm test        # unit
pnpm test:e2e    # e2e on real PostgreSQL (DATABASE_URL, default: local devora_edu_test)
```
