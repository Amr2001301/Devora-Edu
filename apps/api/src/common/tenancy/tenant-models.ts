/**
 * Every model that belongs to a center. Each has a required `centerId` column.
 * The tenant extension refuses to run any query on these models without a center in context.
 * Adding a model with `centerId` to schema.prisma without listing it here fails a unit test.
 */
export const TENANT_MODELS = new Set<string>(['Branch', 'Room', 'Membership', 'MembershipBranch', 'AuditLog', 'Student', 'Guardian', 'StudentGuardian', 'Group', 'GroupSlot', 'Enrollment', 'ClassSession', 'Attendance', 'Notification', 'Charge', 'Receipt', 'ReceiptLine', 'Expense', 'DrawerClose']);

/** Append-only models: no update, upsert or delete of any kind. */
export const APPEND_ONLY_MODELS = new Set<string>(['AuditLog', 'ReceiptLine', 'DrawerClose']);

/**
 * Financial models: hard delete is forbidden (void with voidedAt/voidedById/voidReason instead).
 * Populated as financial models are added (receipts, payments, payouts, cash closings...).
 */
export const NO_HARD_DELETE_MODELS = new Set<string>([...APPEND_ONLY_MODELS, 'Charge', 'Receipt', 'Expense']);

/** Models that are global by design (no centerId). Must be explicitly listed too. */
export const GLOBAL_MODELS = new Set<string>(['User', 'Session', 'Center']);
