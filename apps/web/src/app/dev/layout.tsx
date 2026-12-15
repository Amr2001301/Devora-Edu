import { notFound } from 'next/navigation';

/** /dev/* (style guide + wireframes) is for review only: hidden in production unless explicitly enabled. */
export default function DevLayout({ children }: { children: React.ReactNode }) {
  const enabled = process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_ENABLE_DEV_ROUTES === '1';
  if (!enabled) notFound();
  return children;
}
