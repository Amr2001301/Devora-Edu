/** WCAG 2.x relative luminance / contrast ratio for opaque hex colors. */
export function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const f = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!);
}

export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

/** Flattens an `rgba(r,g,b,a)` color over an opaque hex background; hex input is returned as-is. */
export function flatten(color: string, over: string): string {
  const m = color.replace(/\s/g, '').match(/^rgba\((\d+),(\d+),(\d+),([.\d]+)\)$/);
  if (!m) return color;
  const alpha = Number(m[4]);
  const base = [1, 3, 5].map((i) => parseInt(over.replace('#', '').slice(i - 1, i + 1), 16));
  return (
    '#' +
    [1, 2, 3]
      .map((k, i) => Math.round(Number(m[k]) * alpha + base[i]! * (1 - alpha)).toString(16).padStart(2, '0'))
      .join('')
  );
}
