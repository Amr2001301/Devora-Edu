import { cn } from '@/lib/cn';

/** Loading placeholder. Decorative; the loading state is announced by the container (aria-busy). */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-skeleton rounded-sm bg-line', className)} />;
}
