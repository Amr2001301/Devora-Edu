import { ReceiptScreen } from './receipt-screen';

/** W7 detail: /dev/screens/receipts/<id>. ?as=staff|accountant, ?print=1. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ as?: string; print?: string }> }) {
  const { id } = await params;
  const { as, print } = await searchParams;
  return <ReceiptScreen key={`${id}-${as}`} id={id} as={as} print={print === '1'} />;
}
