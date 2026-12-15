import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Spinner } from './spinner';

export type ButtonVariant = 'primary' | 'neutral' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';
/** Lets the style guide render hover/focus/active states statically. */
export type ForcedState = 'hover' | 'focus' | 'active';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  iconStart?: ReactNode;
  iconEnd?: ReactNode;
  block?: boolean;
  forceState?: ForcedState;
}

const base =
  'relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap font-medium transition-base ' +
  'disabled:cursor-not-allowed disabled:opacity-45 aria-busy:cursor-progress ' +
  'focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-focus ' +
  'data-[force=focus]:outline-2 data-[force=focus]:outline-offset-3 data-[force=focus]:outline-focus';

const variants: Record<ButtonVariant, string> = {
  // The single main action on a screen (Edu accent).
  primary:
    'btn-sheen bg-accent-strong text-accent-ink hover:-translate-y-px data-[force=hover]:-translate-y-px data-[force=hover]:shadow-md active:translate-y-0 data-[force=active]:translate-y-0 disabled:hover:translate-y-0',
  // Devora's inverted main button, for strong secondary actions.
  neutral:
    'bg-btn text-btn-ink shadow-sm hover:-translate-y-px data-[force=hover]:-translate-y-px active:translate-y-0 disabled:hover:translate-y-0',
  secondary:
    'border border-line2 bg-card text-ink shadow-sm hover:bg-card2 data-[force=hover]:bg-card2 active:bg-line data-[force=active]:bg-line',
  ghost: 'text-ink2 hover:bg-card2 hover:text-ink data-[force=hover]:bg-card2 data-[force=hover]:text-ink',
  danger:
    'bg-danger-soft text-danger hover:bg-danger hover:text-card data-[force=hover]:bg-danger data-[force=hover]:text-card',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'h-9 rounded-sm px-3 text-sm',
  md: 'h-[var(--control-md)] rounded-sm px-5 text-sm',
  lg: 'h-[var(--control-lg)] rounded-md px-6 text-md',
};

/** Button look for non-button elements (e.g. `<a href="tel:...">`). */
export function buttonClass(variant: ButtonVariant = 'secondary', size: ButtonSize = 'md', className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', loading, iconStart, iconEnd, block, forceState, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      data-force={forceState}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      className={cn(base, variants[variant], sizes[size], block && 'w-full', className)}
      {...rest}
    >
      {loading ? <Spinner /> : iconStart}
      <span>{children}</span>
      {!loading && iconEnd}
    </button>
  );
});

export interface IconButtonProps extends Omit<ButtonProps, 'iconStart' | 'iconEnd' | 'children'> {
  /** Required: icon-only buttons need an accessible name (Arabic by default). */
  label: string;
  icon: ReactNode;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, icon, size = 'md', variant = 'ghost', className, forceState, loading, ...rest },
  ref,
) {
  const dim = size === 'sm' ? 'size-9' : size === 'lg' ? 'size-[var(--control-lg)]' : 'size-[var(--control-md)]';
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      data-force={forceState}
      aria-busy={loading || undefined}
      disabled={rest.disabled || loading}
      className={cn(base, variants[variant], dim, 'rounded-sm', className)}
      {...rest}
    >
      {loading ? <Spinner /> : icon}
    </button>
  );
});
