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
  sessionReplaced: make('SESSION_REPLACED', HttpStatus.UNAUTHORIZED),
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
  cannotChangeOwnRoles: make('CANNOT_CHANGE_OWN_ROLES', HttpStatus.BAD_REQUEST),
  memberInOtherCenter: make('MEMBER_IN_OTHER_CENTER', HttpStatus.CONFLICT),

  planLimitReached: make('PLAN_LIMIT_REACHED', HttpStatus.FORBIDDEN),
  nameTaken: make('NAME_TAKEN', HttpStatus.CONFLICT),
  lastActiveBranch: make('LAST_ACTIVE_BRANCH', HttpStatus.BAD_REQUEST),
  branchInactive: make('BRANCH_INACTIVE', HttpStatus.BAD_REQUEST),

  possibleDuplicateStudent: make('POSSIBLE_DUPLICATE_STUDENT', HttpStatus.CONFLICT),
  guardianRequired: make('GUARDIAN_REQUIRED', HttpStatus.BAD_REQUEST),
  guardianLimit: make('GUARDIAN_LIMIT', HttpStatus.BAD_REQUEST),
  guardianPhoneTaken: make('GUARDIAN_PHONE_TAKEN', HttpStatus.CONFLICT),
  consentRequired: make('CONSENT_REQUIRED', HttpStatus.BAD_REQUEST),
  scheduleConflict: make('SCHEDULE_CONFLICT', HttpStatus.CONFLICT),
  groupFull: make('GROUP_FULL', HttpStatus.CONFLICT),
  groupInactive: make('GROUP_INACTIVE', HttpStatus.BAD_REQUEST),
  studentInactive: make('STUDENT_INACTIVE', HttpStatus.BAD_REQUEST),
  alreadyEnrolled: make('ALREADY_ENROLLED', HttpStatus.CONFLICT),
  notInGroup: make('NOT_IN_GROUP', HttpStatus.CONFLICT),
  attendanceLocked: make('ATTENDANCE_LOCKED', HttpStatus.CONFLICT),

  amountExceedsDue: make('AMOUNT_EXCEEDS_DUE', HttpStatus.CONFLICT),
  chargeNotOpen: make('CHARGE_NOT_OPEN', HttpStatus.CONFLICT),
  receiptAlreadyVoided: make('RECEIPT_ALREADY_VOIDED', HttpStatus.CONFLICT),
  voidNotAllowed: make('VOID_NOT_ALLOWED', HttpStatus.FORBIDDEN),
  reminderTooSoon: make('REMINDER_TOO_SOON', HttpStatus.TOO_MANY_REQUESTS),
  drawerChanged: make('DRAWER_CHANGED', HttpStatus.CONFLICT),
  drawerInsufficient: make('DRAWER_INSUFFICIENT', HttpStatus.UNPROCESSABLE_ENTITY),
  expenseAlreadyVoided: make('EXPENSE_ALREADY_VOIDED', HttpStatus.CONFLICT),
  expenseNotAllowed: make('EXPENSE_NOT_ALLOWED', HttpStatus.FORBIDDEN),
} as const;

/** true for a Prisma unique-constraint violation (P2002), e.g. a concurrent duplicate name. */
export function isUniqueViolation(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'P2002';
}

/** Trims and collapses inner whitespace so "قاعة  1" and "قاعة 1" are the same name. */
export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}
