import { GroupClient } from './group-client';

export default async function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <GroupClient id={id} />;
}
