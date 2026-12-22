import { CollectClient } from './collect-client';

export default async function CollectPage({ searchParams }: { searchParams: Promise<{ student?: string }> }) {
  const { student } = await searchParams;
  return <CollectClient key={student ?? 'none'} student={student} />;
}
