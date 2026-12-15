'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { CircleCheck, CircleX, Info, TriangleAlert, X } from 'lucide-react';
import { cn } from '@/lib/cn';

type ToastTone = 'success' | 'error' | 'info' | 'warning';
interface ToastInput {
  tone?: ToastTone;
  title: string;
  body?: string;
  /** e.g. Undo — preferred over "are you sure?" for reversible actions. */
  action?: { label: string; onAction: () => void };
  duration?: number;
}
interface ToastItem extends ToastInput { id: number }

const ToastContext = createContext<{ show: (t: ToastInput) => void } | null>(null);

const ICONS = { success: CircleCheck, error: CircleX, info: Info, warning: TriangleAlert };
const TONES = { success: 'text-success', error: 'text-danger', info: 'text-info', warning: 'text-warning' };

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const dismiss = useCallback((id: number) => setItems((all) => all.filter((t) => t.id !== id)), []);
  const show = useCallback((t: ToastInput) => {
    seq.current += 1;
    setItems((all) => [...all.slice(-2), { ...t, id: seq.current }]);
  }, []);
  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      {/* Polite live region: announced by screen readers without stealing focus. */}
      <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4 sm:bottom-6 sm:end-6 sm:start-auto sm:items-end">
        {items.map((t) => <ToastView key={t.id} toast={t} onDismiss={() => dismiss(t.id)} />)}
      </div>
    </ToastContext.Provider>
  );
}

function ToastView({ toast, onDismiss }: { toast: ToastItem; onDismiss: () => void }) {
  const tone = toast.tone ?? 'success';
  const Icon = ICONS[tone];
  useEffect(() => {
    const id = setTimeout(onDismiss, toast.duration ?? (toast.action ? 8000 : 4000));
    return () => clearTimeout(id);
  }, [onDismiss, toast]);
  return (
    <div className="pointer-events-auto flex w-full max-w-sm animate-enter items-start gap-3 rounded-lg border border-line bg-card p-4 text-ink shadow-md">
      <Icon aria-hidden className={cn('mt-0.5 size-5 shrink-0', TONES[tone])} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{toast.title}</p>
        {toast.body && <p className="mt-0.5 text-sm text-ink2">{toast.body}</p>}
      </div>
      {toast.action && (
        <button type="button" onClick={() => { toast.action!.onAction(); onDismiss(); }} className="shrink-0 rounded-xs px-2 text-sm font-medium text-brand hover:underline">
          {toast.action.label}
        </button>
      )}
      <button type="button" onClick={onDismiss} aria-label="إغلاق" className="shrink-0 rounded-xs text-ink2 hover:text-ink">
        <X aria-hidden className="size-4" />
      </button>
    </div>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
