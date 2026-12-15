import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export const Checkbox = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { label: string; hideLabel?: boolean }>(
  function Checkbox({ label, hideLabel, className, ...rest }, ref) {
    return (
      <label className={cn('inline-flex cursor-pointer items-center gap-2 text-sm text-ink has-disabled:cursor-not-allowed has-disabled:opacity-50', className)}>
        <input ref={ref} type="checkbox" className="size-4.5 cursor-pointer rounded-xs accent-[var(--accent-strong)]" {...rest} />
        <span className={hideLabel ? 'sr-only' : undefined}>{label}</span>
      </label>
    );
  },
);
