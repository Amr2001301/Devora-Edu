import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { CenterRole } from '@prisma/client';
import type { AuthContext } from './auth-context';

/**
 * Every route MUST carry exactly one access decorator. The global guard denies anything else.
 * - @Public()          no authentication (login, health).
 * - @Authenticated()   any signed-in user, no center (profile, password, 2FA).
 * - @Roles(...roles)   center-scoped: requires X-Center-Id + an active membership holding one of the roles.
 * - @PlatformAdmin()   Devora platform staff only.
 */
export const ACCESS_KEY = 'devora:access';
export type AccessRule =
  | { kind: 'public' }
  | { kind: 'authenticated' }
  | { kind: 'roles'; roles: CenterRole[] }
  | { kind: 'platform' };

export const Public = () => SetMetadata(ACCESS_KEY, { kind: 'public' } satisfies AccessRule);
export const Authenticated = () => SetMetadata(ACCESS_KEY, { kind: 'authenticated' } satisfies AccessRule);
export const Roles = (...roles: [CenterRole, ...CenterRole[]]) =>
  SetMetadata(ACCESS_KEY, { kind: 'roles', roles } satisfies AccessRule);
export const PlatformAdmin = () => SetMetadata(ACCESS_KEY, { kind: 'platform' } satisfies AccessRule);

/**
 * Allows the route while the account still has a pending step
 * (must change password / must set up 2FA). Only for the routes that complete those steps.
 */
export const ALLOW_INCOMPLETE_KEY = 'devora:allowIncomplete';
export const AllowIncomplete = () => SetMetadata(ALLOW_INCOMPLETE_KEY, true);

/** Injects the authenticated context set by the guard. */
export const CurrentAuth = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthContext => {
  return ctx.switchToHttp().getRequest().auth;
});
