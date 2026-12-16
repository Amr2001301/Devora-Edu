import { GroupFormScreen } from '../../group-form-screen';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <GroupFormScreen id={id} />;
}
