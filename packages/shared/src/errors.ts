/**
 * Stable API error codes. The API only ever throws one of these (via `Errors.*`),
 * and every code must have an Arabic and English translation in `./i18n`.
 * Never rename a code once shipped: clients depend on it.
 */
export const ERROR_CODES = [
  // generic
  'INTERNAL_ERROR',
  'VALIDATION_FAILED',
  'NOT_FOUND',
  'RATE_LIMITED',
  'CONFLICT',
  // auth
  'UNAUTHENTICATED',
  'INVALID_CREDENTIALS',
  'ACCOUNT_LOCKED',
  'ACCOUNT_DISABLED',
  'SESSION_EXPIRED',
  'SESSION_REPLACED',
  'PASSWORD_CHANGE_REQUIRED',
  'PASSWORD_TOO_WEAK',
  'PASSWORD_REUSED',
  'TWO_FACTOR_REQUIRED',
  'TWO_FACTOR_SETUP_REQUIRED',
  'TWO_FACTOR_INVALID_CODE',
  'TWO_FACTOR_ALREADY_ENABLED',
  // authorization / tenancy
  'FORBIDDEN',
  'CENTER_REQUIRED',
  'CENTER_ACCESS_DENIED',
  'CENTER_DISABLED',
  'MEMBERSHIP_DISABLED',
  // members
  'MEMBER_ALREADY_EXISTS',
  'CANNOT_DISABLE_SELF',
  'LAST_OWNER',
  'CANNOT_CHANGE_OWN_ROLES',
  'MEMBER_IN_OTHER_CENTER',
  // center / branches / rooms
  'PLAN_LIMIT_REACHED',
  'NAME_TAKEN',
  'LAST_ACTIVE_BRANCH',
  'BRANCH_INACTIVE',
  // students / guardians
  'POSSIBLE_DUPLICATE_STUDENT',
  'GUARDIAN_REQUIRED',
  'GUARDIAN_LIMIT',
  'GUARDIAN_PHONE_TAKEN',
  'CONSENT_REQUIRED',
  'SCHEDULE_CONFLICT',
  'GROUP_FULL',
  'GROUP_INACTIVE',
  'STUDENT_INACTIVE',
  'ALREADY_ENROLLED',
  // attendance
  'NOT_IN_GROUP',
  'ATTENDANCE_LOCKED',
  // money
  'AMOUNT_EXCEEDS_DUE',
  'CHARGE_NOT_OPEN',
  'RECEIPT_ALREADY_VOIDED',
  'VOID_NOT_ALLOWED',
  'REMINDER_TOO_SOON',
  'DRAWER_CHANGED',
  'DRAWER_INSUFFICIENT',
  'EXPENSE_ALREADY_VOIDED',
  'EXPENSE_NOT_ALLOWED',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** Shape of every error response body from the API. */
export interface ApiErrorBody {
  code: ErrorCode;
  message: string;
  details?: unknown;
}
