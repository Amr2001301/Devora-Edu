import { CollectScreen } from './collect-screen';

export default async function Page({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const { state } = await searchParams;
  return <CollectScreen state={state} />;
}
