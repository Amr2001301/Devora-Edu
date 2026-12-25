import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { ModulesContainer, Reflector } from '@nestjs/core';
import { RequestMethod } from '@nestjs/common';
import { authenticator } from 'otplib';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { withoutTenant } from '../src/common/tenancy/tenant-context';
import { hashPassword, generateTemporaryPassword } from '../src/common/auth/password';
import { encryptSecret, generateTotpSecret } from '../src/common/auth/totp';
import { ACCESS_KEY, type AccessRule } from '../src/common/auth/decorators';

export const NEW_PASSWORD = 'ChangedPass2026';

export async function createApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  return app;
}

export function prismaOf(app: INestApplication) {
  return app.get(PrismaService).db;
}

/** Empties every table (test database only). */
export async function resetDb(app: INestApplication): Promise<void> {
  const db = prismaOf(app);
  // TENANT-SAFE: test-only truncate of the disposable e2e database.
  await db.$executeRawUnsafe(
    'TRUNCATE "AuditLog","Expense","DrawerClose","ReceiptLine","Receipt","Charge","Notification","Attendance","ClassSession","Enrollment","GroupSlot","Group","StudentGuardian","Student","Guardian","Room","MembershipBranch","Membership","Branch","Session","Center","User" RESTART IDENTITY CASCADE',
  );
}

export const api = (app: INestApplication) => request(app.getHttpServer());

export interface Actor {
  userId: string;
  token: string;
  refreshToken: string;
  password: string;
  totpSecret?: string;
  identifier: string;
}

export const bearer = (a: { token: string }) => ({ Authorization: `Bearer ${a.token}` });
export const inCenter = (a: { token: string }, centerId: string) => ({ ...bearer(a), 'X-Center-Id': centerId });

/** Creates a platform admin directly in the DB (as the seed script does) with 2FA already on. */
export async function createPlatformAdmin(app: INestApplication): Promise<Actor> {
  const password = generateTemporaryPassword() + '9a';
  const totpSecret = generateTotpSecret();
  const identifier = `admin-${Date.now()}@devora.test`;
  const user = await withoutTenant(async () =>
    prismaOf(app).user.create({
      data: {
        name: 'Devora Admin',
        email: identifier,
        passwordHash: await hashPassword(password),
        mustChangePassword: false,
        isPlatformAdmin: true,
        totpSecretEnc: encryptSecret(totpSecret),
        totpEnabledAt: new Date(),
      },
    }),
  );
  const login = await api(app).post('/auth/login').send({ identifier, password }).expect(200);
  const verified = await api(app)
    .post('/auth/2fa/verify')
    .send({ challengeToken: login.body.challengeToken, code: authenticator.generate(totpSecret) })
    .expect(200);
  return { userId: user.id, token: verified.body.accessToken, refreshToken: verified.body.refreshToken, password, totpSecret, identifier };
}

/**
 * Logs in with a temporary password and completes the mandatory steps:
 * change password, then (if required) set up and enable 2FA.
 */
export async function loginAndComplete(app: INestApplication, identifier: string, temporaryPassword: string): Promise<Actor> {
  const login = await api(app).post('/auth/login').send({ identifier, password: temporaryPassword }).expect(200);
  const actor: Actor = { userId: '', token: login.body.accessToken, refreshToken: login.body.refreshToken, password: NEW_PASSWORD, identifier };
  await api(app).post('/auth/change-password').set(bearer(actor)).send({ currentPassword: temporaryPassword, newPassword: NEW_PASSWORD }).expect(204);
  const me = await api(app).get('/auth/me').set(bearer(actor)).expect(200);
  actor.userId = me.body.id;
  if (me.body.twoFactorRequired && !me.body.twoFactorEnabled) {
    const setup = await api(app).post('/auth/2fa/setup').set(bearer(actor)).expect(200);
    actor.totpSecret = setup.body.secret;
    await api(app).post('/auth/2fa/enable').set(bearer(actor)).send({ code: authenticator.generate(setup.body.secret) }).expect(204);
  }
  return actor;
}

export interface CenterFixture {
  centerId: string;
  branchId: string;
  owner: Actor;
}

let seq = 0;
export async function createCenter(app: INestApplication, admin: Actor, label: string): Promise<CenterFixture> {
  seq += 1;
  const ownerEmail = `owner-${label}-${seq}@center.test`;
  const res = await api(app)
    .post('/platform/centers')
    .set(bearer(admin))
    .send({ name: `سنتر ${label}`, slug: `center-${label}-${seq}`.toLowerCase(), ownerName: `صاحب ${label}`, ownerEmail })
    .expect(201);
  const owner = await loginAndComplete(app, ownerEmail, res.body.temporaryPassword);
  return { centerId: res.body.center.id, branchId: res.body.branch.id, owner };
}

export async function addMember(
  app: INestApplication,
  center: CenterFixture,
  roles: string[],
  extra: Record<string, unknown> = {},
): Promise<Actor & { membershipId: string }> {
  seq += 1;
  const email = `${roles.join('-').toLowerCase()}-${seq}@center.test`;
  const res = await api(app)
    .post('/members')
    .set(inCenter(center.owner, center.centerId))
    .send({ name: `عضو ${seq}`, email, roles, ...extra })
    .expect(201);
  const actor = await loginAndComplete(app, email, res.body.temporaryPassword);
  return { ...actor, membershipId: res.body.member.id };
}

export interface RouteInfo {
  method: string;
  path: string;
  rule: AccessRule | undefined;
}

/** Every HTTP route registered in the app, with its access rule. */
export function collectRoutes(app: INestApplication): RouteInfo[] {
  const reflector = app.get(Reflector);
  const routes: RouteInfo[] = [];
  for (const mod of app.get(ModulesContainer).values()) {
    for (const wrapper of mod.controllers.values()) {
      const cls = wrapper.metatype as any;
      if (!cls) continue;
      const base = (Reflect.getMetadata(PATH_METADATA, cls) as string) ?? '';
      for (const name of Object.getOwnPropertyNames(cls.prototype)) {
        const handler = cls.prototype[name];
        if (name === 'constructor' || typeof handler !== 'function') continue;
        const sub = Reflect.getMetadata(PATH_METADATA, handler) as string | undefined;
        if (sub === undefined) continue;
        const method = RequestMethod[Reflect.getMetadata(METHOD_METADATA, handler) as number];
        const path = ('/' + [base, sub].filter((p) => p && p !== '/').join('/')).replace(/\/+/g, '/');
        routes.push({ method, path, rule: reflector.getAllAndOverride<AccessRule>(ACCESS_KEY, [handler, cls]) });
      }
    }
  }
  return routes;
}

/** Calls a route by method with path params filled by `param`. */
export function call(app: INestApplication, route: RouteInfo, param: string) {
  const path = route.path.replace(/:[a-zA-Z]+/g, param);
  const agent = api(app) as any;
  return agent[route.method.toLowerCase()](path) as request.Test;
}
