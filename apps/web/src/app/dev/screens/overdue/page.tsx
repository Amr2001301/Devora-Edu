import { OverdueScreen } from './overdue-screen';

/** W8: /dev/screens/overdue. ?as=staff|accountant, ?state=loading|error|empty. */
export default async function Page({ searchParams }: { searchParams: Promise<{ as?: string; state?: string }> }) {
  const { as, state } = await searchParams;
  return <OverdueScreen key={`${as}-${state}`} as={as} state={state} />;
}
