import { startOfMonthUtc, tzOffsetMinutes } from './zoned';

describe('zoned time', () => {
  it('reads the Cairo offset', () => {
    expect(tzOffsetMinutes(new Date('2026-01-15T12:00:00Z'), 'Africa/Cairo')).toBe(120);
    expect(tzOffsetMinutes(new Date('2026-01-15T12:00:00Z'), 'UTC')).toBe(0);
  });

  it('start of month is local midnight on the 1st, in UTC', () => {
    expect(startOfMonthUtc(new Date('2026-01-15T12:00:00Z'), 'Africa/Cairo').toISOString()).toBe('2025-12-31T22:00:00.000Z');
    // 23:30 UTC on Jan 31 is already Feb 1 in Cairo.
    expect(startOfMonthUtc(new Date('2026-01-31T23:30:00Z'), 'Africa/Cairo').toISOString()).toBe('2026-01-31T22:00:00.000Z');
    expect(startOfMonthUtc(new Date('2026-03-10T05:00:00Z'), 'UTC').toISOString()).toBe('2026-03-01T00:00:00.000Z');
  });
});
