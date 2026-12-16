/** UTC offset of `tz` at `at`, in minutes (e.g. Africa/Cairo → 120 or 180 with DST). */
export function tzOffsetMinutes(at: Date, tz: string): number {
  const name = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(at).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
  const m = /GMT([+-])(\d{2}):?(\d{2})?/.exec(name);
  if (!m) return 0;
  return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0));
}

/** The UTC instant of local midnight on the first day of `at`'s month in time zone `tz`. */
export function startOfMonthUtc(at: Date, tz: string): Date {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit' }).formatToParts(at);
  const y = Number(parts.find((p) => p.type === 'year')!.value);
  const mo = Number(parts.find((p) => p.type === 'month')!.value);
  const guess = new Date(Date.UTC(y, mo - 1, 1));
  // Offset at local midnight (use the offset just after it; DST never switches at midnight on the 1st in Cairo).
  const offset = tzOffsetMinutes(new Date(guess.getTime() - tzOffsetMinutes(guess, tz) * 60000), tz);
  return new Date(guess.getTime() - offset * 60000);
}
