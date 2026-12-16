import { Injectable } from '@nestjs/common';
import type { User } from '@prisma/client';
import { loadEnv } from '../../config/env';
import { Errors } from '../../common/errors/errors';
import { PrismaService } from '../../common/prisma/prisma.service';
import { withoutTenant } from '../../common/tenancy/tenant-context';
import { TokenService } from '../../common/auth/token.service';
import { hashPassword, isStrongPassword, verifyPassword } from '../../common/auth/password';
import { decryptSecret, encryptSecret, generateTotpSecret, totpUri, verifyTotp } from '../../common/auth/totp';
import { normalizeIdentifier } from '../../common/auth/identifier';
import { requiresTwoFactor } from '../../common/auth/two-factor-policy';
import { deviceLimit } from '@devora/shared';
import { DEVICE_LIMIT } from '../../common/auth/session-reasons';

export interface ClientMeta {
  ip?: string;
  userAgent?: string;
}

export interface SessionTokens {
  status: 'OK';
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export type LoginResult = SessionTokens | { status: 'TWO_FACTOR_REQUIRED'; challengeToken: string };

let dummyHash: Promise<string> | undefined;
/** Used to keep response time similar when the account does not exist. */
const getDummyHash = () => (dummyHash ??= hashPassword('dummy-password-for-timing-1'));

/**
 * Authentication flows. All queries here run in withoutTenant() because users and sessions
 * are global; every query filters explicitly by user/session id.
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
  ) {}

  async login(identifier: string, password: string, meta: ClientMeta): Promise<LoginResult> {
    return withoutTenant(async () => {
      const id = normalizeIdentifier(identifier);
      const user = id ? await this.prisma.db.user.findUnique({ where: id }) : null;
      if (!user) {
        await verifyPassword(await getDummyHash(), password);
        throw Errors.invalidCredentials();
      }
      this.assertNotLocked(user);
      if (!(await verifyPassword(user.passwordHash, password))) {
        await this.registerFailure(user);
        throw Errors.invalidCredentials();
      }
      if (!user.active) throw Errors.accountDisabled();
      await this.resetFailures(user.id);

      if (user.totpEnabledAt) {
        return { status: 'TWO_FACTOR_REQUIRED', challengeToken: this.tokens.signChallenge(user.id) };
      }
      return this.createSession(user.id, false, meta);
    });
  }

  async verifyTwoFactor(challengeToken: string, code: string, meta: ClientMeta): Promise<SessionTokens> {
    return withoutTenant(async () => {
      const payload = this.tokens.verifyChallenge(challengeToken);
      if (!payload) throw Errors.sessionExpired();
      const user = await this.prisma.db.user.findUnique({ where: { id: payload.sub } });
      if (!user || !user.totpEnabledAt || !user.totpSecretEnc) throw Errors.sessionExpired();
      this.assertNotLocked(user);
      if (!user.active) throw Errors.accountDisabled();
      if (!verifyTotp(decryptSecret(user.totpSecretEnc), code)) {
        await this.registerFailure(user);
        throw Errors.twoFactorInvalidCode();
      }
      await this.resetFailures(user.id);
      return this.createSession(user.id, true, meta);
    });
  }

  async refresh(refreshToken: string): Promise<SessionTokens> {
    return withoutTenant(async () => {
      const session = await this.prisma.db.session.findUnique({
        where: { refreshTokenHash: TokenService.hash(refreshToken) },
        include: { user: { select: { active: true } } },
      });
      if (session?.revokedReason === DEVICE_LIMIT) throw Errors.sessionReplaced();
      if (!session || session.revokedAt || session.expiresAt <= new Date()) throw Errors.sessionExpired();
      if (!session.user.active) throw Errors.accountDisabled();
      const next = this.tokens.newRefreshToken();
      // Rotation: the old refresh token stops working immediately.
      const updated = await this.prisma.db.session.updateMany({
        where: { id: session.id, refreshTokenHash: session.refreshTokenHash, revokedAt: null },
        data: { refreshTokenHash: next.hash, lastUsedAt: new Date() },
      });
      if (updated.count !== 1) throw Errors.sessionExpired();
      return this.tokensFor(session.userId, session.id, next.token);
    });
  }

  async logout(sessionId: string): Promise<void> {
    await withoutTenant(() =>
      this.prisma.db.session.updateMany({ where: { id: sessionId, revokedAt: null }, data: { revokedAt: new Date() } }),
    );
  }

  async changePassword(userId: string, sessionId: string, current: string, next: string): Promise<void> {
    await withoutTenant(async () => {
      const user = await this.prisma.db.user.findUniqueOrThrow({ where: { id: userId } });
      if (!(await verifyPassword(user.passwordHash, current))) throw Errors.invalidCredentials();
      if (!isStrongPassword(next)) throw Errors.passwordTooWeak();
      if (await verifyPassword(user.passwordHash, next)) throw Errors.passwordReused();
      const passwordHash = await hashPassword(next);
      await this.prisma.db.$transaction([
        this.prisma.db.user.update({ where: { id: userId }, data: { passwordHash, mustChangePassword: false } }),
        // Any other device signed in with the old password is signed out.
        this.prisma.db.session.updateMany({
          where: { userId, id: { not: sessionId }, revokedAt: null },
          data: { revokedAt: new Date() },
        }),
      ]);
    });
  }

  async setupTwoFactor(userId: string): Promise<{ secret: string; otpauthUrl: string }> {
    return withoutTenant(async () => {
      const user = await this.prisma.db.user.findUniqueOrThrow({ where: { id: userId } });
      if (user.totpEnabledAt) throw Errors.twoFactorAlreadyEnabled();
      const secret = generateTotpSecret();
      await this.prisma.db.user.update({ where: { id: userId }, data: { totpSecretEnc: encryptSecret(secret) } });
      return { secret, otpauthUrl: totpUri(user.email ?? user.phone ?? user.id, secret) };
    });
  }

  async enableTwoFactor(userId: string, sessionId: string, code: string): Promise<void> {
    await withoutTenant(async () => {
      const user = await this.prisma.db.user.findUniqueOrThrow({ where: { id: userId } });
      if (user.totpEnabledAt) throw Errors.twoFactorAlreadyEnabled();
      if (!user.totpSecretEnc || !verifyTotp(decryptSecret(user.totpSecretEnc), code)) {
        throw Errors.twoFactorInvalidCode();
      }
      const now = new Date();
      await this.prisma.db.$transaction([
        this.prisma.db.user.update({ where: { id: userId }, data: { totpEnabledAt: now } }),
        this.prisma.db.session.update({ where: { id: sessionId }, data: { twoFactorVerifiedAt: now } }),
      ]);
    });
  }

  async me(userId: string) {
    return withoutTenant(async () => {
      const user = await this.prisma.db.user.findUniqueOrThrow({
        where: { id: userId },
        include: {
          memberships: {
            where: { userId },
            select: {
              id: true,
              active: true,
              roles: true,
              center: { select: { id: true, name: true, slug: true, active: true, defaultLocale: true, numeralSystem: true } },
            },
          },
        },
      });
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        isPlatformAdmin: user.isPlatformAdmin,
        mustChangePassword: user.mustChangePassword,
        twoFactorEnabled: !!user.totpEnabledAt,
        twoFactorRequired: requiresTwoFactor(user),
        centers: user.memberships
          .filter((m) => m.active && m.center.active)
          .map((m) => ({ membershipId: m.id, roles: m.roles, ...m.center })),
      };
    });
  }

  private assertNotLocked(user: User): void {
    if (user.lockedUntil && user.lockedUntil > new Date()) throw Errors.accountLocked();
  }

  private async registerFailure(user: User): Promise<void> {
    const { LOGIN_MAX_ATTEMPTS, LOGIN_LOCK_MINUTES } = loadEnv();
    const count = user.failedLoginCount + 1;
    if (count >= LOGIN_MAX_ATTEMPTS) {
      await this.prisma.db.user.update({
        where: { id: user.id },
        data: { failedLoginCount: 0, lockedUntil: new Date(Date.now() + LOGIN_LOCK_MINUTES * 60_000) },
      });
      throw Errors.accountLocked();
    }
    await this.prisma.db.user.update({ where: { id: user.id }, data: { failedLoginCount: count } });
  }

  private async resetFailures(userId: string): Promise<void> {
    await this.prisma.db.user.update({
      where: { id: userId },
      data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
    });
  }

  private async createSession(userId: string, twoFactorVerified: boolean, meta: ClientMeta): Promise<SessionTokens> {
    const { REFRESH_TTL_DAYS } = loadEnv();
    const refresh = this.tokens.newRefreshToken();
    const session = await this.prisma.db.$transaction(async (tx) => {
      const now = new Date();
      // Row lock on the user: concurrent sign-ins of one account are serialized, so the device cap holds.
      await tx.user.update({ where: { id: userId }, data: { lastLoginAt: now } });
      // Auth context (no tenant): the user's own active memberships, filtered explicitly by userId.
      const memberships = await tx.membership.findMany({
        where: { userId, active: true, center: { active: true } },
        select: { center: { select: { plan: true } } },
      });
      const limit = deviceLimit(memberships.map((m) => m.center.plan));
      if (limit !== null) {
        const open = await tx.session.findMany({
          where: { userId, revokedAt: null, expiresAt: { gt: now } },
          orderBy: [{ lastUsedAt: 'desc' }, { createdAt: 'desc' }],
          select: { id: true },
        });
        // Keep the most recently used (limit - 1); the new sign-in takes the last slot.
        const closing = open.slice(Math.max(0, limit - 1)).map((s) => s.id);
        if (closing.length) {
          await tx.session.updateMany({ where: { id: { in: closing } }, data: { revokedAt: now, revokedReason: DEVICE_LIMIT } });
        }
      }
      return tx.session.create({
        data: {
          userId,
          refreshTokenHash: refresh.hash,
          twoFactorVerifiedAt: twoFactorVerified ? now : null,
          ip: meta.ip?.slice(0, 64),
          userAgent: meta.userAgent?.slice(0, 256),
          expiresAt: new Date(now.getTime() + REFRESH_TTL_DAYS * 86_400_000),
        },
      });
    });
    return this.tokensFor(userId, session.id, refresh.token);
  }

  private tokensFor(userId: string, sessionId: string, refreshToken: string): SessionTokens {
    return {
      status: 'OK',
      accessToken: this.tokens.signAccess(userId, sessionId),
      refreshToken,
      expiresIn: loadEnv().JWT_ACCESS_TTL_SECONDS,
    };
  }
}
