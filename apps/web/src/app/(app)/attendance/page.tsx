import { AttendanceDayClient } from './attendance-day-client';

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const { date } = await searchParams;
  return <AttendanceDayClient key={date ?? 'today'} date={date} />;
}
