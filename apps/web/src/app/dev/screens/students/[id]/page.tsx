import { StudentProfileScreen } from './student-profile-screen';

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ state?: string }> }) {
  const [{ id }, { state }] = await Promise.all([params, searchParams]);
  return <StudentProfileScreen id={id} state={state} />;
}
