import { DrawerScreen } from './drawer-screen';

/** W9: /dev/screens/drawer. ?branch=b1|b2, ?as=staff|accountant, ?state=loading|error|empty|stale. */
export default async function Page({ searchParams }: { searchParams: Promise<{ as?: string; state?: string; branch?: string }> }) {
  const { as, state, branch } = await searchParams;
  return <DrawerScreen key={`${as}-${state}-${branch}`} as={as} state={state} branch={branch} />;
}
