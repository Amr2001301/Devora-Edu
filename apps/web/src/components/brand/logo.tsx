'use client';

import { useEffect, useState } from 'react';

const CRYSTAL = '/brand/crystal.png';
let crystalAvailable: boolean | undefined;
import { cn } from '@/lib/cn';

/**
 * Devora crystal inside the navy tile (Devora site pattern): header size 30×30, radius 8,
 * bg --logo-tile (same navy in both themes), 1px --line2 border. The crystal file is
 * `assets/brand/crystal.png`, served from /brand/crystal.png. Never redraw the logo.
 */
export function LogoMark({ size = 30, className }: { size?: number; className?: string }) {
  // Probe once on the client; until the crystal file exists, show the empty tile (never a broken image).
  const [available, setAvailable] = useState(crystalAvailable === true);
  useEffect(() => {
    if (crystalAvailable !== undefined) return setAvailable(crystalAvailable);
    const img = new Image();
    img.onload = () => { crystalAvailable = true; setAvailable(true); };
    img.onerror = () => { crystalAvailable = false; };
    img.src = CRYSTAL;
  }, []);
  // Until the transparent crystal file is added, render nothing rather than an empty navy box
  // (an empty tile reads as a broken image). The wordmark carries the brand meanwhile.
  if (!available) return null;
  return (
    <span
      aria-hidden
      className={cn('inline-flex shrink-0 items-center justify-center overflow-hidden border border-line2 bg-logo-tile', className)}
      style={{ width: size, height: size, borderRadius: size <= 40 ? 8 : Math.round(size * 0.24) }}
    >
      {<img src={CRYSTAL} alt="" width={size * 0.7} height={size * 0.7} className="object-contain" />}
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
