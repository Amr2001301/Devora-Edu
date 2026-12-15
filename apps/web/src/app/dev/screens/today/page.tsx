import { TodayScreen } from './today-screen';

export default async function Page({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const { state } = await searchParams;
  return <TodayScreen state={state} />;
}
