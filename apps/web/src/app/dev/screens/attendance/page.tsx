import { AttendanceDayScreen } from './attendance-day-screen';

/** W18: /dev/screens/attendance (mock today = Mon 21 Dec 2026, 17:40). ?date=YYYY-MM-DD, ?as=teacher|staff, ?state=loading|error|empty. */
export default async function Page({ searchParams }: { searchParams: Promise<{ date?: string; as?: string; state?: string }> }) {
  const { date, as, state } = await searchParams;
  return <AttendanceDayScreen key={`${date}-${as}-${state}`} date={date} as={as} state={state} />;
}
