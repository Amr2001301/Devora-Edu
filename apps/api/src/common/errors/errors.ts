import { HttpStatus } from '@nestjs/common';
import type { ErrorCode } from '@devora/shared';

/**
 * The only exception type the API throws on purpose. It carries a stable `code`
 * that clients translate (see packages/shared/src/i18n).
 */
export class AppException extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly status: HttpStatus,
    readonly details?: unknown,
  ) {
    super(code);
    this.name = 'AppException';
  }
}

const make = (code: ErrorCode, status: HttpStatus) => (details?: unknown) => new AppException(code, status, details);

/** Factory for every error the API can throw. Usage: `throw Errors.notFound()`. */
export const Errors = {
  internal: make('INTERNAL_ERROR', HttpStatus.INTERNAL_SERVER_ERROR),
  validation: make('VALIDATION_FAILED', HttpStatus.BAD_REQUEST),
  notFound: make('NOT_FOUND', HttpStatus.NOT_FOUND),
  rateLimited: make('RATE_LIMITED', HttpStatus.TOO_MANY_REQUESTS),
  conflict: make('CONFLICT', HttpStatus.CONFLICT),

  unauthenticated: make('UNAUTHENTICATED', HttpStatus.UNAUTHORIZED),
  invalidCredentials: make('INVALID_CREDENTIALS', HttpStatus.UNAUTHORIZED),
  accountLocked: make('ACCOUNT_LOCKED', HttpStatus.TOO_MANY_REQUESTS),
  accountDisabled: make('ACCOUNT_DISABLED', HttpStatus.UNAUTHORIZED),
  sessionExpired: make('SESSION_EXPIRED', HttpStatus.UNAUTHORIZED),
  passwordChangeRequired: make('PASSWORD_CHANGE_REQUIRED', HttpStatus.FORBIDDEN),
  passwordTooWeak: make('PASSWORD_TOO_WEAK', HttpStatus.BAD_REQUEST),
  passwordReused: make('PASSWORD_REUSED', HttpStatus.BAD_REQUEST),
  twoFactorRequired: make('TWO_FACTOR_REQUIRED', HttpStatus.FORBIDDEN),
  twoFactorSetupRequired: make('TWO_FACTOR_SETUP_REQUIRED', HttpStatus.FORBIDDEN),
  twoFactorInvalidCode: make('TWO_FACTOR_INVALID_CODE', HttpStatus.UNAUTHORIZED),
  twoFactorAlreadyEnabled: make('TWO_FACTOR_ALREADY_ENABLED', HttpStatus.CONFLICT),

  forbidden: make('FORBIDDEN', HttpStatus.FORBIDDEN),
  centerRequired: make('CENTER_REQUIRED', HttpStatus.BAD_REQUEST),
  centerAccessDenied: make('CENTER_ACCESS_DENIED', HttpStatus.FORBIDDEN),
  centerDisabled: make('CENTER_DISABLED', HttpStatus.FORBIDDEN),
  membershipDisabled: make('MEMBERSHIP_DISABLED', HttpStatus.FORBIDDEN),

  memberAlreadyExists: make('MEMBER_ALREADY_EXISTS', HttpStatus.CONFLICT),
  cannotDisableSelf: make('CANNOT_DISABLE_SELF', HttpStatus.BAD_REQUEST),
  lastOwner: make('LAST_OWNER', HttpStatus.BAD_REQUEST),
} as const;
