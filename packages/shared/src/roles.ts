/** Center-scoped roles. A membership can hold several roles at once. */
export const CENTER_ROLES = ['OWNER', 'TEACHER', 'STAFF', 'ACCOUNTANT', 'STUDENT', 'PARENT'] as const;
export type CenterRole = (typeof CENTER_ROLES)[number];

/** Roles that may sign in to the web admin panel. */
export const STAFF_SIDE_ROLES: readonly CenterRole[] = ['OWNER', 'TEACHER', 'STAFF', 'ACCOUNTANT'];
