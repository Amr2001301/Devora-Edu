import { GroupScreen } from './group-screen';

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ state?: string; as?: string }> }) {
  const [{ id }, { state, as }] = await Promise.all([params, searchParams]);
  return <GroupScreen id={id} state={state} teacherView={as === 'teacher'} />;
}
