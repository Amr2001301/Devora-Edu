import { ReceiptsScreen } from './receipts-screen';

/** W7: /dev/screens/receipts. ?from=&to= (YYYY-MM-DD), ?as=staff|accountant, ?state=loading|error|empty. */
export default async function Page({ searchParams }: { searchParams: Promise<{ as?: string; state?: string; from?: string; to?: string }> }) {
  const { as, state, from, to } = await searchParams;
  return <ReceiptsScreen key={`${as}-${state}-${from}-${to}`} as={as} state={state} from={from} to={to} />;
}
