import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info';

const tones: Record<Tone, string> = {
  neutral: 'bg-card2 text-ink2 border-line',
  accent: 'bg-accent-soft text-accent-strong border-transparent',
  success: 'bg-success-soft text-success border-transparent',
  warning: 'bg-warning-soft text-warning border-transparent',
  danger: 'bg-danger-soft text-danger border-transparent',
  info: 'bg-info-soft text-info border-transparent',
};

/** Static text-color classes per tone (Tailwind needs literal class names). */
export const TONE_TEXT: Record<Tone, string> = {
  neutral: 'text-ink2', accent: 'text-accent-strong', success: 'text-success', warning: 'text-warning', danger: 'text-danger', info: 'text-info',
};

/** Status label. Always text (+ optional icon) — never color alone. */
export function Badge({ tone = 'neutral', icon, children, className, size = 'md' }: { tone?: Tone; icon?: ReactNode; children: ReactNode; className?: string; size?: 'sm' | 'md' }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full border font-medium ring-1 ring-current/10 ring-inset [&>svg]:shrink-0',
        size === 'sm' ? 'h-6 px-2 text-xs [&>svg]:size-3' : 'h-7 px-2.5 text-sm [&>svg]:size-3.5',
        tones[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}
