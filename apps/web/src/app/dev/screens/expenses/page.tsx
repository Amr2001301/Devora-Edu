import { ExpensesScreen } from './expenses-screen';

/** Expenses: /dev/screens/expenses. ?as=staff|accountant, ?state=loading|error|empty. */
export default async function Page({ searchParams }: { searchParams: Promise<{ as?: string; state?: string }> }) {
  const { as, state } = await searchParams;
  return <ExpensesScreen key={`${as}-${state}`} as={as} state={state} />;
}
