import { GroupFormClient } from '../../group-form-client';

export default async function EditGroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <GroupFormClient id={id} />;
}
