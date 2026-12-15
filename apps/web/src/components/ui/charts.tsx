'use client';

import { useId } from 'react';
import { cn } from '@/lib/cn';

/**
 * Area sparkline. Colors come from `currentColor` (set a text-* token class), so it follows the theme.
 * Time runs in reading direction: mirrored in RTL (newest value at the reading end).
 */
export function Sparkline({ values, className, label, height = 96 }: { values: number[]; className?: string; label: string; height?: number }) {
  const id = useId();
  const w = 320;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, height - 8 - ((v - min) / span) * (height - 24)] as const);
  // Smooth path (Catmull-Rom → cubic Bézier).
  const d = pts.reduce((acc, [x, y], i) => {
    if (i === 0) return `M${x},${y}`;
    const [x0, y0] = pts[i - 1]!;
    const [xp, yp] = pts[i - 2] ?? pts[i - 1]!;
    const [xn, yn] = pts[i + 1] ?? [x, y];
    const c1 = [x0 + (x - xp) / 6, y0 + (y - yp) / 6];
    const c2 = [x - (xn - x0) / 6, y - (yn - y0) / 6];
    return `${acc} C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${x},${y}`;
  }, '');
  const [lx, ly] = pts[pts.length - 1]!;
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className={cn('flip-rtl block w-full overflow-visible', className)} style={{ height }}>
      <defs>
        <linearGradient id={`${id}-fill`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.28" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L${w},${height} L0,${height} Z`} fill={`url(#${id}-fill)`} />
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      {/* Zero-length round-capped strokes stay circular even though the chart stretches. */}
      <path d={`M${lx},${ly} l0,0`} stroke="currentColor" strokeOpacity="0.2" strokeWidth="18" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <path d={`M${lx},${ly} l0,0`} stroke="currentColor" strokeWidth="8" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Circular progress (0–1). The value is also given as text for screen readers and sighted users. */
export function ProgressRing({ value, size = 56, stroke = 6, className, children, label }: { value: number; size?: number; stroke?: number; className?: string; children?: React.ReactNode; label: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div role="img" aria-label={label} className={cn('relative inline-flex shrink-0 items-center justify-center', className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)} />
      </svg>
      {children && <span className="absolute inset-0 flex items-center justify-center">{children}</span>}
    </div>
  );
}

/** Horizontal stacked meter (e.g. present / late / absent). Each part carries its own label. */
export function Meter({ parts, label, className }: { parts: { value: number; className: string; label: string }[]; label: string; className?: string }) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  return (
    <div role="img" aria-label={`${label}: ${parts.map((p) => p.label).join('، ')}`} className={cn('flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-line', className)}>
      {parts.filter((p) => p.value > 0).map((p) => (
        <span key={p.label} className={cn('h-full first:rounded-s-full last:rounded-e-full', p.className)} style={{ width: `${(p.value / total) * 100}%` }} />
      ))}
    </div>
  );
}
