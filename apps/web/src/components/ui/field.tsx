import { useId, type ReactNode } from 'react';
import { CircleAlert } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface FieldProps {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  optionalLabel?: string;
  /** Keep the label for screen readers only (e.g. a search box with a placeholder and icon). */
  hideLabel?: boolean;
  className?: string;
  children: (ids: { inputId: string; describedBy?: string; invalid: boolean }) => ReactNode;
}

/** Label + control + hint/error, wired with aria-describedby / aria-invalid. */
export function Field({ label, hint, error, required, optionalLabel, hideLabel, className, children }: FieldProps) {
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={inputId} className={cn(hideLabel ? 'sr-only' : 'flex items-baseline gap-2 text-sm font-medium text-ink')}>
        {label}
        {required ? <span aria-hidden className="text-danger">*</span> : optionalLabel ? <span className="text-xs font-regular text-ink2">({optionalLabel})</span> : null}
      </label>
      {children({ inputId, describedBy, invalid: !!error })}
      {error ? (
        <p id={errorId} className="flex items-center gap-1.5 text-sm text-danger">
          <CircleAlert aria-hidden className="size-4 shrink-0" />
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-sm text-ink2">{hint}</p>
      ) : null}
    </div>
  );
}

/** Shared look for text-like controls (input, select, date trigger). */
export const controlClass =
  'h-[var(--control-md)] w-full rounded-sm border border-line2 bg-card px-3.5 text-md text-ink shadow-sm transition-base ' +
  'placeholder:text-ink2 hover:border-ink3 data-[force=hover]:border-ink3 ' +
  'focus:border-focus focus:outline-none focus:ring-3 focus:ring-focus/20 data-[force=focus]:border-focus data-[force=focus]:ring-3 data-[force=focus]:ring-focus/20 ' +
  'disabled:cursor-not-allowed disabled:bg-card2 disabled:text-ink2 disabled:opacity-70 ' +
  'aria-invalid:border-danger aria-invalid:focus:ring-danger/20';
