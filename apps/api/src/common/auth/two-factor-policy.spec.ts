import { requiresTwoFactor } from './two-factor-policy';

const m = (roles: string[], active = true, centerActive = true) => ({ roles, active, center: { active: centerActive } });

describe('requiresTwoFactor', () => {
  it('is required for platform admins and active owners', () => {
    expect(requiresTwoFactor({ isPlatformAdmin: true, memberships: [] })).toBe(true);
    expect(requiresTwoFactor({ isPlatformAdmin: false, memberships: [m(['TEACHER']), m(['OWNER'])] })).toBe(true);
  });
  it('is not required for non-owners or disabled owner memberships', () => {
    expect(requiresTwoFactor({ isPlatformAdmin: false, memberships: [m(['STAFF', 'TEACHER'])] })).toBe(false);
    expect(requiresTwoFactor({ isPlatformAdmin: false, memberships: [m(['OWNER'], false)] })).toBe(false);
    expect(requiresTwoFactor({ isPlatformAdmin: false, memberships: [m(['OWNER'], true, false)] })).toBe(false);
  });
});
