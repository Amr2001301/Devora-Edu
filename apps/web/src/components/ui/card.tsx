import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function Card({ className, padded = true, ...rest }: HTMLAttributes<HTMLDivElement> & { padded?: boolean }) {
  return <div className={cn('surface min-w-0 rounded-2xl', padded && 'p-5 sm:p-6', className)} {...rest} />;
}

export function CardHeader({ title, description, action, icon, className }: { title: ReactNode; description?: ReactNode; action?: ReactNode; icon?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-5 flex items-start justify-between gap-4', className)}>
      <div className="flex min-w-0 items-start gap-3">
        {icon && <IconTile>{icon}</IconTile>}
        <div className="min-w-0">
        <h2 className="text-md font-semibold text-ink">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-ink2">{description}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/** Icon inside a soft rounded square (Devora: 38px, radius 10). */
export function IconTile({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'accent' | 'brand' | 'warning' | 'danger'; className?: string }) {
  const tones = {
    neutral: 'bg-card2 text-ink2 border-line',
    accent: 'bg-accent-soft text-accent-strong border-transparent',
    brand: 'bg-info-soft text-info border-transparent',
    warning: 'bg-warning-soft text-warning border-transparent',
    danger: 'bg-danger-soft text-danger border-transparent',
  } as const;
  return (
    <span aria-hidden className={cn('inline-flex size-9.5 shrink-0 items-center justify-center rounded-sm border [&>svg]:size-4.5', tones[tone], className)}>
      {children}
    </span>
  );
}
