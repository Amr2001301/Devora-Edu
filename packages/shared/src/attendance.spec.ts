import { addDays, attendanceRate, countStatuses, dayBounds, dayIn, daysBetween, editWindow, isDay, minuteIn, weekdayOf } from './attendance';

describe('attendance days', () => {
  it('validates calendar days', () => {
    expect(isDay('2026-12-16')).toBe(true);
    expect(isDay('2026-02-30')).toBe(false);
    expect(isDay('2026-1-5')).toBe(false);
  });

  it('reads the day and minute in the center time zone, not UTC', () => {
    const lateNightUtc = new Date('2026-12-16T23:30:00Z'); // 01:30 on the 17th in Cairo (UTC+2 in winter)
    expect(dayIn(lateNightUtc, 'Africa/Cairo')).toBe('2026-12-17');
    expect(minuteIn(lateNightUtc, 'Africa/Cairo')).toBe(90);
  });

  it('weekday follows JS getDay (Saturday = 6)', () => {
    expect(weekdayOf('2026-12-19')).toBe(6);
    expect(weekdayOf('2026-12-20')).toBe(0);
  });

  it('day bounds follow the zone, including Cairo summer time', () => {
    expect(dayBounds('2026-12-16', 'Africa/Cairo')).toEqual({ start: new Date('2026-12-15T22:00:00Z'), end: new Date('2026-12-16T22:00:00Z') });
    expect(dayBounds('2026-07-01', 'Africa/Cairo').start).toEqual(new Date('2026-06-30T21:00:00Z'));
  });

  it('adds and counts days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(daysBetween('2026-12-01', '2026-12-16')).toBe(15);
  });
});

describe('edit window', () => {
  it('today is open for everyone; the future never', () => {
    expect(editWindow('2026-12-16', '2026-12-16', false)).toBe('open');
    expect(editWindow('2026-12-17', '2026-12-16', true)).toBe('future');
  });

  it('past days: owner only, up to 30 days back', () => {
    expect(editWindow('2026-12-15', '2026-12-16', false)).toBe('closed');
    expect(editWindow('2026-11-16', '2026-12-16', true)).toBe('open');
    expect(editWindow('2026-11-15', '2026-12-16', true)).toBe('closed');
  });
});

describe('counts', () => {
  it('counts statuses and leaves excused out of the rate', () => {
    const c = countStatuses(['PRESENT', 'LATE', 'ABSENT', 'EXCUSED', null]);
    expect(c).toEqual({ present: 1, absent: 1, late: 1, excused: 1, unmarked: 1 });
    expect(attendanceRate(c)).toBeCloseTo(2 / 3);
    expect(attendanceRate(countStatuses([null, 'EXCUSED']))).toBeNull();
  });
});
