import { cn } from '@/lib/cn';

const TONES = ['bg-accent-soft text-accent-strong', 'bg-info-soft text-info', 'bg-warning-soft text-warning', 'bg-card2 text-ink2'];

/** First letters of the first two name parts (works for Arabic and Latin). */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((p) => [...p][0]).join('');
}

function toneOf(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return TONES[h % TONES.length]!;
}

export function Avatar({ name, src, size = 'md', className }: { name: string; src?: string; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const dim = size === 'sm' ? 'size-8 text-xs' : size === 'lg' ? 'size-14 text-lg' : 'size-10 text-sm';
  return (
    <span className={cn('inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold', dim, !src && toneOf(name), className)} aria-hidden>
      {src ? <img src={src} alt="" className="size-full object-cover" /> : initials(name)}
    </span>
  );
}
