'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { usePrefs } from '../providers';
import { IconButton } from './button';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  /** 'dialog' centered; 'sheet' slides from the bottom (mobile) — same accessibility. */
  variant?: 'dialog' | 'sheet';
  size?: 'sm' | 'md' | 'lg';
}

/**
 * Native <dialog> modal: focus is trapped and restored by the browser, Esc closes,
 * background is inert. Destructive/financial confirmations use this with an explicit button.
 */
export function Modal({ open, onClose, title, description, children, footer, variant = 'dialog', size = 'md' }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();
  const { t } = usePrefs();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className={cn(
        'm-auto max-h-[calc(100dvh-var(--space-8))] w-[calc(100%-var(--space-8))] overflow-hidden border border-line bg-card p-0 text-ink shadow-lg backdrop:bg-overlay backdrop:backdrop-blur-xs',
        'open:animate-enter',
        variant === 'sheet'
          ? 'mb-0 w-full max-w-none rounded-t-3xl sm:mb-auto sm:w-[calc(100%-var(--space-8))] sm:max-w-lg sm:rounded-2xl'
          : cn('rounded-2xl', size === 'sm' ? 'max-w-sm' : size === 'lg' ? 'max-w-3xl' : 'max-w-lg'),
      )}
    >
      {variant === 'sheet' && <div aria-hidden className="mx-auto mt-3 h-1 w-10 rounded-full bg-line2 sm:hidden" />}
      <div className="flex items-start justify-between gap-4 px-6 pb-2 pt-5">
        <div>
          <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
          {description && <p id={descId} className="mt-1 text-sm text-ink2">{description}</p>}
        </div>
        <IconButton label={t.common.close} icon={<X className="size-4" />} size="sm" onClick={onClose} className="-me-2" />
      </div>
      {children && <div className="max-h-[60dvh] overflow-y-auto px-6 py-3">{children}</div>}
      {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-card2 px-6 py-4">{footer}</div>}
    </dialog>
  );
}
