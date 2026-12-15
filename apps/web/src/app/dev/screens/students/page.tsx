import { StudentsScreen } from './students-screen';

export default async function Page({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const { state } = await searchParams;
  return <StudentsScreen state={state} />;
}
