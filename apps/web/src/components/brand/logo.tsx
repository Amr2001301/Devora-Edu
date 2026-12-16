import { cn } from '@/lib/cn';

/**
 * Devora crystal inside the navy tile (Devora site pattern): header size 30×30, radius 8,
 * bg --logo-tile (same navy in both themes), 1px --line2 border. Master file:
 * `assets/brand/crystal.png` (transparent, 512px); the web serves a 128px copy from
 * /brand/crystal.png. Never redraw the logo.
 */
export function LogoMark({ size = 30, className }: { size?: number; className?: string }) {
  const img = Math.round(size * 0.74);
  return (
    <span
      aria-hidden
      className={cn('inline-flex shrink-0 items-center justify-center overflow-hidden border border-line2 bg-logo-tile', className)}
      style={{ width: size, height: size, borderRadius: size <= 40 ? 8 : Math.round(size * 0.24) }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny static brand asset */}
      <img src="/brand/crystal.png" alt="" width={img} height={img} className="object-contain" />
    </span>
  );
}

export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)} dir="ltr">
      <LogoMark />
      {!compact && (
        <span className="text-md font-semibold tracking-tight text-ink">
          Devora <span className="text-accent-strong">Edu</span>
        </span>
      )}
      <span className="sr-only">Devora Edu</span>
    </span>
  );
}
