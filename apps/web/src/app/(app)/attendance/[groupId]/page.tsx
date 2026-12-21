import { SessionClient } from './session-client';

export default async function SessionPage({ params, searchParams }: {
  params: Promise<{ groupId: string }>; searchParams: Promise<{ date?: string; start?: string }>;
}) {
  const [{ groupId }, { date, start }] = await Promise.all([params, searchParams]);
  return <SessionClient key={`${groupId}-${date}-${start}`} groupId={groupId} date={date} start={start} />;
}
