/**
 * Who must use 2FA: platform admins, and anyone holding an active OWNER membership
 * in an active center. Evaluated from the DB on every request.
 */
export function requiresTwoFactor(user: {
  isPlatformAdmin: boolean;
  memberships: { active: boolean; roles: string[]; center: { active: boolean } }[];
}): boolean {
  if (user.isPlatformAdmin) return true;
  return user.memberships.some((m) => m.active && m.center.active && m.roles.includes('OWNER'));
}
