/**
 * Devora Edu design tokens — the single source of truth for web (CSS variables) and
 * mobile (Flutter theme). Values come from docs/brand/DEVORA_TOKENS.md unchanged; only
 * `accent*` and the status palette are Edu-specific. Run `pnpm --filter @devora/ui-tokens generate`
 * after editing, and record the change in docs/DESIGN.md.
 */

export type Theme = 'light' | 'dark';

export interface ColorTokens {
  bg: string; bg2: string; card: string; card2: string;
  line: string; line2: string;
  ink: string; ink2: string; ink3: string;
  brand: string; gold: string;
  /** Edu accent (brand value). Large text / icons / fills with dark text. */
  accent: string;
  /** AA-safe accent for filled buttons with `accentInk` text and for accent-colored body text. */
  accentStrong: string;
  accentInk: string;
  accentSoft: string;
  btn: string; btnInk: string;
  glass: string;
  /** Always-navy tile behind the crystal logo (same in both themes). */
  logoTile: string;
  success: string; successSoft: string;
  warning: string; warningSoft: string;
  danger: string; dangerSoft: string;
  info: string; infoSoft: string;
  focus: string;
  overlay: string;
  /** Soft radial glows for hero/brand surfaces (Devora "calm gradients"). Decorative only. */
  glowAccent: string;
  glowBrand: string;
  /** 1px top highlight on raised surfaces (inner sheen). Decorative only. */
  sheen: string;
  /** Devora navy band (same as Devora Real Estate figure cards): KPI cards, navy in both themes. */
  panelFrom: string;
  panelTo: string;
}

export const colors: Record<Theme, ColorTokens> = {
  light: {
    bg: '#f6f7fb', bg2: '#ffffff', card: '#ffffff', card2: '#f3f5fa',
    line: 'rgba(10,16,32,.08)', line2: 'rgba(10,16,32,.14)',
    ink: '#0b1020', ink2: '#4a5469', ink3: '#7f879b',
    brand: '#3b5bfd', gold: '#b8641c',
    accent: '#0f9d6c', accentStrong: '#0a7550', accentInk: '#ffffff', accentSoft: 'rgba(15,157,108,.10)',
    btn: '#0b1020', btnInk: '#ffffff',
    glass: 'rgba(246,247,251,.8)',
    logoTile: '#0a0f1c',
    success: '#0a7550', successSoft: '#e6f5ee',
    warning: '#a15c00', warningSoft: '#fdf2e1',
    danger: '#c4302b', dangerSoft: '#fdecea',
    info: '#2f4de6', infoSoft: '#ebefff',
    focus: '#3b5bfd',
    overlay: 'rgba(11,16,32,.45)',
    glowAccent: 'rgba(15,157,108,.14)', glowBrand: 'rgba(59,91,253,.12)', sheen: 'rgba(255,255,255,.7)',
    panelFrom: '#13233d', panelTo: '#0b1220',
  },
  dark: {
    bg: '#05070c', bg2: '#080b13', card: '#0a0e18', card2: '#070a12',
    line: 'rgba(255,255,255,.08)', line2: 'rgba(255,255,255,.14)',
    ink: '#f1f3f8', ink2: '#9aa3b8', ink3: '#5f6880',
    brand: '#7d95ff', gold: '#f0a95b',
    accent: '#4fd1a1', accentStrong: '#4fd1a1', accentInk: '#05070c', accentSoft: 'rgba(79,209,161,.12)',
    btn: '#f1f3f8', btnInk: '#05070c',
    glass: 'rgba(5,7,12,.72)',
    logoTile: '#0a0f1c',
    success: '#4fd1a1', successSoft: 'rgba(79,209,161,.12)',
    warning: '#f0b45b', warningSoft: 'rgba(240,180,91,.12)',
    danger: '#ff7a72', dangerSoft: 'rgba(255,122,114,.12)',
    info: '#8ea2ff', infoSoft: 'rgba(142,162,255,.12)',
    focus: '#7d95ff',
    overlay: 'rgba(0,0,0,.6)',
    glowAccent: 'rgba(79,209,161,.18)', glowBrand: 'rgba(125,149,255,.20)', sheen: 'rgba(255,255,255,.06)',
    panelFrom: '#13233d', panelTo: '#0b1220',
  },
};

export const shadows: Record<Theme, { sm: string; md: string; lg: string; card: string }> = {
  light: {
    card: '0 1px 2px rgba(15,23,42,.04), 0 12px 32px -18px rgba(15,23,42,.14)',
    sm: '0 1px 2px rgba(15,23,42,.06)',
    md: '0 8px 24px -12px rgba(15,23,42,.18)',
    lg: '0 40px 80px -40px rgba(15,23,42,.35)',
  },
  dark: {
    card: '0 1px 2px rgba(0,0,0,.5), 0 16px 40px -20px rgba(0,0,0,.8)',
    sm: '0 1px 2px rgba(0,0,0,.4)',
    md: '0 12px 32px -12px rgba(0,0,0,.6)',
    lg: '0 50px 100px -50px rgba(0,0,0,.9)',
  },
};

/** 4-pt spacing scale (px). */
export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 14: 56 } as const;

/** Radii used across Devora (px). `pill` for tabs/badges. */
export const radius = { xs: 8, sm: 10, md: 12, lg: 14, xl: 18, '2xl': 22, '3xl': 28, pill: 99 } as const;

/** Type scale (px) and line heights. Arabic needs taller lines than Latin. */
/** `3xl`/`4xl` are display sizes for hero numbers and page greetings. */
export const fontSize = { xs: 12, sm: 14, md: 16, lg: 20, xl: 24, '2xl': 32, '3xl': 40, '4xl': 52 } as const;
export const lineHeight = { tight: 1.25, normal: 1.6, relaxed: 1.75 } as const;
export const fontWeight = { regular: 400, medium: 500, semibold: 600 } as const;
export const fonts = {
  ar: "'IBM Plex Sans Arabic','Inter Variable',system-ui,sans-serif",
  en: "'Inter Variable','IBM Plex Sans Arabic',system-ui,sans-serif",
} as const;

/** Motion: short and calm (ms). Disabled under prefers-reduced-motion. */
export const duration = { fast: 150, base: 200, slow: 250 } as const;
export const easing = { standard: 'cubic-bezier(.2,0,0,1)', emphasized: 'cubic-bezier(.3,0,0,1)' } as const;

/** Component sizes (px), from the Devora site. */
export const control = { sm: 36, md: 42, lg: 52, touch: 44 } as const;

export const breakpoints = { sm: 640, md: 768, lg: 1024, xl: 1280 } as const;
