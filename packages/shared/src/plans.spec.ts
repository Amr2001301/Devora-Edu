import { PLANS, deviceLimit, planLimits, withinLimit } from './plans';

describe('plans', () => {
  it('returns the limits of a known plan', () => {
    expect(planLimits('center')).toEqual(PLANS.center);
  });

  it('falls back to the most restrictive plan for an unknown key', () => {
    expect(planLimits('does-not-exist')).toEqual(PLANS.solo);
    for (const p of Object.values(PLANS)) {
      if (p.maxBranches !== null) expect(PLANS.solo.maxBranches).toBeLessThanOrEqual(p.maxBranches);
      if (p.maxRoomsPerBranch !== null) expect(PLANS.solo.maxRoomsPerBranch).toBeLessThanOrEqual(p.maxRoomsPerBranch);
      if (p.maxTeachers !== null) expect(PLANS.solo.maxTeachers).toBeLessThanOrEqual(p.maxTeachers);
      if (p.maxDevices !== null) expect(PLANS.solo.maxDevices).toBeLessThanOrEqual(p.maxDevices);
    }
  });

  it('allows adding while under the limit, never at or over it', () => {
    expect(withinLimit(0, 1)).toBe(true);
    expect(withinLimit(1, 1)).toBe(false);
    expect(withinLimit(5, 1)).toBe(false);
    expect(withinLimit(10_000, null)).toBe(true);
  });

  it('device limit: the strictest plan of the user\'s centers wins', () => {
    expect(deviceLimit([])).toBeNull();
    expect(deviceLimit(['center', 'network'])).toBeNull();
    expect(deviceLimit(['solo'])).toBe(2);
    expect(deviceLimit(['network', 'solo'])).toBe(2);
    expect(deviceLimit(['mystery-plan'])).toBe(PLANS.solo.maxDevices);
  });
});
