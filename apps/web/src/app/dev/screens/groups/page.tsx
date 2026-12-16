import { GroupsScreen } from './groups-screen';

export default async function Page({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const { state } = await searchParams;
  return <GroupsScreen state={state} />;
}
