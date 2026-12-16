'use client';

import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Field, controlClass } from './field';
import type { ForcedState } from './button';

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> {
  label: string;
  hint?: string;
  error?: string;
  optionalLabel?: string;
  iconStart?: ReactNode;
  end?: ReactNode;
  forceState?: ForcedState;
  /**
   * For numbers, codes, phones, emails: the value keeps its own (LTR) order via unicode-bidi: plaintext,
   * while padding/icons still follow the page direction (so an icon never overlaps the text).
   */
  ltr?: boolean;
  hideLabel?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, optionalLabel, iconStart, end, forceState, ltr, hideLabel, className, required, ...rest },
  ref,
) {
  return (
    <Field label={label} hint={hint} error={error} required={required} optionalLabel={optionalLabel} hideLabel={hideLabel} className={className}>
      {({ inputId, describedBy, invalid }) => (
        <div className="relative">
          {iconStart && (
            <span aria-hidden className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-ink2 [&>svg]:size-4">
              {iconStart}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            required={required}
            data-force={forceState}
            className={cn(controlClass, iconStart && 'ps-9', end && 'pe-10', ltr && 'tabular [unicode-bidi:plaintext]')}
            {...rest}
          />
          {end && <span className="absolute inset-y-0 end-1 flex items-center">{end}</span>}
        </div>
      )}
    </Field>
  );
});
