import { AttendanceScreen } from './attendance-screen';

export default async function Page({ searchParams }: { searchParams: Promise<{ offline?: string }> }) {
  const { offline } = await searchParams;
  return <AttendanceScreen offline={offline === '1'} />;
}
