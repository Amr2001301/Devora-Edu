import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type IllustrationKind = 'students' | 'calendar' | 'money' | 'search' | 'error';

/** Calm, flat illustrations drawn only with theme tokens (works in light and dark). */
function Illustration({ kind }: { kind: IllustrationKind }) {
  const soft = { fill: 'var(--card2)', stroke: 'var(--line2)' };
  const accent = kind === 'error' ? 'var(--danger)' : 'var(--accent)';
  return (
    <svg viewBox="0 0 160 120" className="h-28 w-auto" aria-hidden>
      <ellipse cx="80" cy="108" rx="56" ry="6" fill="var(--line)" />
      <rect x="28" y="20" width="104" height="76" rx="16" {...soft} strokeWidth="1.5" />
      {kind === 'students' && (
        <>
          <circle cx="64" cy="50" r="11" fill="none" stroke={accent} strokeWidth="3" />
          <path d="M46 80c2-10 9-15 18-15s16 5 18 15" fill="none" stroke={accent} strokeWidth="3" strokeLinecap="round" />
          <circle cx="98" cy="54" r="8" fill="none" stroke="var(--ink3)" strokeWidth="2.5" />
          <path d="M86 80c1.5-7 6-11 12-11s10.5 4 12 11" fill="none" stroke="var(--ink3)" strokeWidth="2.5" strokeLinecap="round" />
        </>
      )}
      {kind === 'calendar' && (
        <>
          <path d="M28 40h104" stroke="var(--line2)" strokeWidth="1.5" />
          {[0, 1, 2, 3].map((c) => [0, 1].map((r) => (
            <rect key={`${c}${r}`} x={46 + c * 19} y={52 + r * 18} width="12" height="10" rx="3" fill={c === 2 && r === 0 ? accent : 'var(--line2)'} />
          )))}
        </>
      )}
      {kind === 'money' && (
        <>
          <rect x="48" y="44" width="64" height="36" rx="8" fill="none" stroke={accent} strokeWidth="3" />
          <circle cx="80" cy="62" r="8" fill="none" stroke={accent} strokeWidth="3" />
        </>
      )}
      {kind === 'search' && (
        <>
          <circle cx="74" cy="56" r="16" fill="none" stroke={accent} strokeWidth="3" />
          <path d="M86 68l14 14" stroke={accent} strokeWidth="4" strokeLinecap="round" />
        </>
      )}
      {kind === 'error' && (
        <>
          <path d="M80 40l22 38H58z" fill="none" stroke={accent} strokeWidth="3" strokeLinejoin="round" />
          <path d="M80 54v10M80 70v1" stroke={accent} strokeWidth="3" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

/** Empty / error states always point to the next step (never just "no data"). */
export function EmptyState({ kind = 'students', title, body, action, className }: { kind?: IllustrationKind; title: string; body?: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      <Illustration kind={kind} />
      <h3 className="mt-4 text-lg font-semibold text-ink">{title}</h3>
      {body && <p className="mt-1.5 max-w-sm text-sm text-ink2">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
