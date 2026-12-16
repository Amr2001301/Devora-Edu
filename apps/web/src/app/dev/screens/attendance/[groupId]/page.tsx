import { SessionScreen } from './session-screen';

/** W2: /dev/screens/attendance/g5?date=2026-12-21&start=1020. ?as=teacher|staff, ?offline=1, ?state=loading. */
export default async function Page({ params, searchParams }: {
  params: Promise<{ groupId: string }>; searchParams: Promise<{ date?: string; start?: string; as?: string; offline?: string; state?: string }>;
}) {
  const [{ groupId }, q] = await Promise.all([params, searchParams]);
  return <SessionScreen groupId={groupId} date={q.date} start={q.start} as={q.as} offline={q.offline === '1'} state={q.state} />;
}
