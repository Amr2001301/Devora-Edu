import { SettingsScreen } from './settings-screen';

export default async function Page({ searchParams }: { searchParams: Promise<{ state?: string; tab?: string }> }) {
  const { state, tab } = await searchParams;
  return <SettingsScreen state={state} tab={tab} />;
}
