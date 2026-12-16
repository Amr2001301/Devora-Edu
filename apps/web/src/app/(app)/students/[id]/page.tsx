import { StudentProfileClient } from './student-profile-client';

export default async function StudentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StudentProfileClient id={id} />;
}
