import { ReceiptsClient } from './receipts-client';

export default async function ReceiptsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const { from, to } = await searchParams;
  return <ReceiptsClient key={`${from}-${to}`} from={from} to={to} />;
}
