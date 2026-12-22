import { ReceiptClient } from './receipt-client';

export default async function ReceiptPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ print?: string }> }) {
  const { id } = await params;
  const { print } = await searchParams;
  return <ReceiptClient key={id} id={id} print={print === '1'} />;
}
