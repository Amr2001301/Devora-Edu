import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { getContext, withoutTenant } from '../tenancy/tenant-context';
import { Errors } from '../errors/errors';
import { ACCESS_KEY, ALLOW_INCOMPLETE_KEY, type AccessRule } from './decorators';
import { CENTER_HEADER, type AuthContext } from './auth-context';
import { TokenService } from './token.service';
import { DEVICE_LIMIT } from './session-reasons';
import { requiresTwoFactor } from './two-factor-policy';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Global, default-deny guard. On every request it re-reads the session, user, center and
 * membership from the DB — never trusting roles or status inside the token — so disabling
 * a user/membership/center or revoking a session takes effect on the very next request.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rule = this.reflector.getAllAndOverride<AccessRule | undefined>(ACCESS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    // Default deny: a route without an access decorator is never reachable.
    if (!rule) throw Errors.forbidden();
    if (rule.kind === 'public') return true;

    const req = context.switchToHttp().getRequest<Request & { auth?: AuthContext }>();
    const payload = this.tokens.verifyAccess(this.bearer(req));
    if (!payload) throw Errors.unauthenticated();

    const session = await withoutTenant(() =>
      this.prisma.db.session.findUnique({
        where: { id: payload.sid },
        include: {
          user: {
            include: {
              memberships: { select: { active: true, roles: true, center: { select: { active: true } } } },
            },
          },
        },
      }),
    );
    if (session && session.userId === payload.sub && session.revokedReason === DEVICE_LIMIT) throw Errors.sessionReplaced();
    if (!session || session.userId !== payload.sub || session.revokedAt || session.expiresAt <= new Date()) {
      throw Errors.sessionExpired();
    }
    const user = session.user;
    if (!user.active) throw Errors.accountDisabled();

    const allowIncomplete = this.reflector.getAllAndOverride<boolean>(ALLOW_INCOMPLETE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!allowIncomplete) {
      if (user.mustChangePassword) throw Errors.passwordChangeRequired();
      if (requiresTwoFactor(user)) {
        if (!user.totpEnabledAt) throw Errors.twoFactorSetupRequired();
        if (!session.twoFactorVerifiedAt) throw Errors.twoFactorRequired();
      }
    }

    const auth: AuthContext = { userId: user.id, sessionId: session.id, isPlatformAdmin: user.isPlatformAdmin };
    const store = getContext();
    if (store) store.userId = user.id;

    if (rule.kind === 'platform' && !user.isPlatformAdmin) throw Errors.forbidden();

    if (rule.kind === 'roles') {
      const centerId = req.header(CENTER_HEADER);
      if (!centerId) throw Errors.centerRequired();
      if (!UUID_RE.test(centerId)) throw Errors.centerAccessDenied();
      const membership = await withoutTenant(() =>
        this.prisma.db.membership.findUnique({
          where: { centerId_userId: { centerId, userId: user.id } },
          include: { center: { select: { active: true } }, branches: { select: { branchId: true } } },
        }),
      );
      if (!membership) throw Errors.centerAccessDenied();
      if (!membership.center.active) throw Errors.centerDisabled();
      if (!membership.active) throw Errors.membershipDisabled();
      if (!membership.roles.some((r) => rule.roles.includes(r))) throw Errors.forbidden();

      auth.center = {
        centerId,
        membershipId: membership.id,
        roles: membership.roles,
        branchIds: membership.allBranches ? null : membership.branches.map((b) => b.branchId),
      };
      // From here on every Prisma query on tenant models is scoped to this center.
      if (!store) throw Errors.internal();
      store.centerId = centerId;
    }

    req.auth = auth;
    return true;
  }

  private bearer(req: Request): string {
    const header = req.headers.authorization ?? '';
    const [scheme, token] = header.split(' ');
    return scheme === 'Bearer' && token ? token : '';
  }
}
