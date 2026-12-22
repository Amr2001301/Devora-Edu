import { CollectScreen } from './collect-screen';

/** W6: /dev/screens/collect. ?student=<id>, ?as=staff|accountant, ?state=empty (a student who owes nothing). */
export default async function Page({ searchParams }: { searchParams: Promise<{ student?: string; as?: string; state?: string }> }) {
  const { student, as, state } = await searchParams;
  return <CollectScreen key={`${student}-${as}-${state}`} student={student} as={as} state={state} />;
}
