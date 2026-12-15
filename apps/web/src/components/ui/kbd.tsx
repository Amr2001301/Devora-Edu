import type { ReactNode } from 'react';

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-xs border border-line2 bg-card2 px-1 font-sans text-xs text-ink2">{children}</kbd>;
}
