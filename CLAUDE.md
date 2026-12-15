# CLAUDE.md — Devora Edu

SaaS platform for Egyptian tutoring centers ("سناتر") and independent teachers.
Company: Devora Software Solutions. Product plan (Arabic): `docs/PLAN.md`. Design system: `docs/DESIGN.md`. UX process: `docs/UX.md`.
Brand: full Devora identity (same logo, fonts, tokens, components as Devora Clinic/HR/Real Estate); only `--accent` is Edu-specific. Source of truth: `docs/brand/DEVORA_TOKENS.md`; logo: transparent `assets/brand/crystal.png` inside a navy rounded tile (header: 30×30, radius 8, bg `#0a0f1c`, 1px `--line2` border; same idea larger for app icon/splash). Never design a new logo.

## Working agreement

- Talk to the user in Egyptian Arabic. Code, comments, and commit messages in English.
- Work in small vertical slices (API + tests + UI per feature). After each slice: run typecheck + tests, then a small commit.
- Never open a PR, merge to `main`, or push to any branch other than the assigned dev branch unless the user asks.
- Do not continue while CI is red.
- Any new product decision is recorded in `docs/PLAN.md` (changelog at the bottom). Any design change is recorded in `docs/DESIGN.md`.
- Build only Phase 1 (MVP). Design schema for Phases 2/3 but do not implement them.
- No real external services (payment gateways, WhatsApp, real FCM) without keys from the user: build an interface + mock.
- Never write secrets in any file or commit. Every env var is documented in `.env.example`.

## Stack

| Layer | Tech |
|---|---|
| API | NestJS 10, TypeScript, Prisma, PostgreSQL 16 |
| Web | Next.js (App Router), React, Tailwind |
| Mobile | Flutter (Riverpod + GoRouter + Dio) |
| Monorepo | pnpm workspaces + Turbo |
| Tests | Jest (unit + e2e with Supertest on real Postgres), Playwright (web) |
| CI | GitHub Actions: typecheck + unit + e2e on real Postgres — must stay green |

Layout: `apps/api`, `apps/web`, `apps/mobile`, `packages/shared`, `packages/ui-tokens`, `docs/`.
Dev infra: `docker-compose.yml` (Postgres; MinIO later).
Periodic jobs: `@nestjs/schedule` + a lock (Postgres advisory lock) so they never run twice across instances. No BullMQ for now.

## Code conventions

- NestJS files: `*.controller.ts` (thin), `*.service.ts` (logic), `*.module.ts`, `*.dto.ts` (class-validator), `*.guard.ts`, `*.spec.ts`.
- Feature modules under `apps/api/src/modules/<feature>/`; shared infra under `apps/api/src/common/`.
- No Prisma queries in controllers.
- PascalCase classes, camelCase variables, CONSTANT_CASE for env-derived constants.
- Shared types/schemas live in `packages/shared`.

## Non-negotiable rules

### Tenant isolation (most important)
- Every center-owned model has `centerId` and is listed in `TENANT_MODELS`.
- A Prisma client extension injects `centerId` into **every** query on tenant models and throws if no center is in the request context. Never rely on callers remembering it.
- `withoutTenant()` is allowed only for auth, signup, platform admin, and seed — always with explicit filtering.
- Any raw SQL must filter by `centerId` manually and carry a `// TENANT-SAFE:` comment explaining it.
- E2E isolation test: center A can never read or mutate center B data through any endpoint. Extend it with every new endpoint.

### Authorization
- Global guard, default-deny. Every route declares `@Roles(...)` (or `@Public()` explicitly).
- Scope hierarchy: center → branch → teacher → parent (own children only).
- Role and status are loaded from the DB on every request, not trusted from the token.
- `active=false` users (or memberships) are rejected immediately by the guard → sessions die at once.
- 2FA (TOTP) for OWNER. First password is random with `mustChangePassword`; no fixed default passwords.
- Login attempt limiting + rate limiting on sensitive endpoints.

### Money
- All amounts are **integer piasters** (`Int`). Never Float, never ad-hoc Decimal.
- Never hard-delete financial data: void via reversing entry or soft fields (`voidedAt`, `voidedById`, `voidReason`).
- Regenerating statements/payouts never touches records that are approved or paid.
- Receipt and payout statuses are explicit state machines (no transition out of PAID).
- Plan limits are checked inside the same transaction as the write.
- Every financial mutation writes an `AuditLog` (who, what, before/after).
- Payment webhooks (Phase 2): signature verification, idempotency key, daily reconciliation.

### Time
- Store UTC. Weekly schedules are minutes-from-midnight in the center's timezone (default `Africa/Cairo`).

### Errors
- Throw via `Errors.*` with a stable `code`; the web translates codes.
- A test asserts every API error code has AR + EN translation keys.

### UI
- Arabic RTL is the default, English second; light + dark from day one.
- Logical CSS only (`ms-`/`me-`/`ps-`/`pe-`, `start`/`end`). No `left`/`right`.
- No hard-coded colors or sizes in screens: use design tokens from `packages/ui-tokens`.
- Token names and values come from `DEVORA_TOKENS.md` unchanged (`--bg --bg2 --card --card2 --line --line2 --ink --ink2 --ink3 --brand --gold --btn --btn-ink --glass --shadow`) + Edu `--accent` (light `#0f9d6c`, dark `#4fd1a1`). Light theme is the default; dark via settings.
- `--brand` (blue) for links, focus, structure; `--accent` (emerald) for the primary action, success, attendance.
- Fonts: IBM Plex Sans Arabic (ar), Inter (en). Arabic headings: `letter-spacing: 0`.

### UX process
- Follow spec §8.1: personas → tasks with time targets → IA → user flows → screen inventory → layout system, all in `docs/UX.md`, each approved by the owner.
- Clickable wireframes with realistic Arabic mock data (`/dev/screens`) before any real screen. **No real API-bound screens before the owner approves the wireframes.**
- 5 page templates only: List, Detail, Form, Dashboard, Wizard. 12-col grid, 4-pt spacing, breakpoints 640/768/1024/1280.
- Self-review before showing any screen: Playwright screenshots in 8 combos (ar/en × light/dark × desktop/mobile), long/empty/error data, 1.6x text — and actually look at them.
- Status is never conveyed by color alone (icon + text + color).

### Privacy
- Most students are minors: store minimal data (no national ID unless required), record parental consent, log every data export.

### Tests
- Unit tests for rules (installments, teacher shares, schedule conflicts).
- E2E for tenant isolation, per-role permissions, and money invariants (sum of receipts == ledgers).
- Every new flag / security rule gets a test before it is closed.
- Never weaken a security assertion to make a test pass.

## Commands

```bash
pnpm install
docker compose up -d postgres                       # local Postgres 16 (dev + test DBs)
pnpm typecheck                                      # all packages
pnpm test                                           # unit tests (no DB)
pnpm test:e2e                                       # e2e on real Postgres; DATABASE_URL defaults to local devora_edu_test
pnpm --filter @devora/api exec prisma migrate dev --name <change>   # new migration
pnpm --filter @devora/api dev                       # API on :4000
pnpm --filter @devora/api seed:admin -- --email <e> --name <n>      # platform admin (random one-time password)
pnpm --filter @devora/web dev                       # web on :3000 (/dev/styleguide, /dev/screens)
pnpm --filter @devora/web test:e2e:web              # Playwright UI tests (prod build on :3100, axe AA, RTL, overflow)
pnpm --filter @devora/web test:e2e:fullstack        # browser tests on real API (:4100) + Postgres (devora_edu_fullstack) + web (:3200)
pnpm --filter @devora/web screens                   # screenshots → docs/wireframes/screenshots (review them!)
pnpm --filter @devora/ui-tokens generate            # regenerate CSS + Dart after editing tokens.ts
```

## How the API enforces the rules (where to look)

- Access decorators (`@Public`, `@Authenticated`, `@Roles`, `@PlatformAdmin`, `@AllowIncomplete`): `apps/api/src/common/auth/decorators.ts`.
- Global guard (session/user/membership/center re-read every request, 2FA + password-change gates): `common/auth/auth.guard.ts`.
- Center selection: `X-Center-Id` header on `@Roles` routes.
- Tenant context (AsyncLocalStorage) + `withoutTenant()` / `withTenant()`: `common/tenancy/tenant-context.ts`. They await inside the scope because Prisma queries are lazy.
- Tenant Prisma extension + `TENANT_MODELS` / `APPEND_ONLY_MODELS` / `NO_HARD_DELETE_MODELS`: `common/tenancy/`.
- Cross-tenant references use composite FKs `(centerId, id)` in `schema.prisma`.
- Static rule tests (model classification, no Prisma in controllers, TENANT-SAFE raw SQL, `withoutTenant` allow-list, Errors only, no Float/Decimal): `apps/api/src/architecture.spec.ts`.
- New center-scoped routes are automatically covered by the isolation and anonymous-access e2e sweeps (`test/tenant-isolation.e2e-spec.ts`, `test/access-control.e2e-spec.ts`).
- Error codes + AR/EN messages: `packages/shared/src/errors.ts`, `packages/shared/src/i18n/`.
- Scheduled jobs: wrap in `runExclusive()` (`common/jobs/advisory-lock.ts`).
- Web ↔ API: BFF in `apps/web/src/server/` (httpOnly cookie session, allow-listed proxy `/api/v1/*`, CSRF header + Origin check). A new API route the browser needs must be added to `isProxyAllowed` (`bff-rules.ts`) with a test.
