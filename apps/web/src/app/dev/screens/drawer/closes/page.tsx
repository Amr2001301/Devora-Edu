import { ClosesScreen } from './closes-screen';

/** W9 history: /dev/screens/drawer/closes. ?as=staff|accountant, ?state=loading|error|empty. */
export default async function Page({ searchParams }: { searchParams: Promise<{ as?: string; state?: string }> }) {
  const { as, state } = await searchParams;
  return <ClosesScreen key={`${as}-${state}`} as={as} state={state} />;
}
