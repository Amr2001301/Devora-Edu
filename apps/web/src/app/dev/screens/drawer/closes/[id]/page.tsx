import { CloseScreen } from './close-screen';

/** W9 report: /dev/screens/drawer/closes/<id>. ?as=staff|accountant. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ as?: string }> }) {
  const { id } = await params;
  const { as } = await searchParams;
  return <CloseScreen key={`${id}-${as}`} id={id} as={as} />;
}
