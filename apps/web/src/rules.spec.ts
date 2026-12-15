/**
 * Static UI rules from CLAUDE.md, enforced on every file under src/:
 * - logical CSS only (no physical left/right utilities or properties),
 * - no hard-coded colors in components/screens (use design tokens),
 * - Arabic and English messages have the same keys and the same {placeholders}.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ar } from './i18n/ar';
import { en } from './i18n/en';

const SRC = __dirname;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return files(full);
    return /\.(tsx?|css)$/.test(name) && !name.endsWith('.spec.ts') ? [full] : [];
  });
}

const sources = files(SRC).map((path) => ({ path: relative(SRC, path), text: readFileSync(path, 'utf8') }));

function offenders(pattern: RegExp, only: (path: string) => boolean = () => true): string[] {
  return sources
    .filter((s) => only(s.path))
    .flatMap((s) =>
      s.text.split('\n').flatMap((line, i) => (pattern.test(line) ? [`${s.path}:${i + 1}: ${line.trim().slice(0, 120)}`] : [])),
    );
}

describe('UI static rules', () => {
  it('uses logical Tailwind utilities only (ms/me/ps/pe/start/end)', () => {
    // Every whitespace-separated token inside a string literal is checked as a possible class name.
    const physical =
      /^(?:[\w-]+:)*!?-?(?:(?:ml|mr|pl|pr|left|right|border-l|border-r|rounded-l|rounded-r|rounded-tl|rounded-tr|rounded-bl|rounded-br|scroll-ml|scroll-mr|scroll-pl|scroll-pr)-[\w./[\]%()-]+|text-left|text-right|float-left|float-right|border-l|border-r|rounded-l|rounded-r)$/;
    const hits = sources
      .filter((s) => s.path.endsWith('.tsx') || s.path.endsWith('.ts'))
      .flatMap((s) =>
        (s.text.match(/(['"`])(?:(?!\1)[^\\\n]|\\.)*\1/g) ?? [])
          .flatMap((lit) => lit.slice(1, -1).split(/\s+/))
          .filter((token) => physical.test(token))
          .map((token) => `${s.path}: ${token}`),
      );
    expect(hits).toEqual([]);
  });

  it('uses no physical CSS properties', () => {
    expect(offenders(/\b(margin|padding|border)-(left|right)\b|(?<![\w-])(left|right)\s*:/, (p) => p.endsWith('.css'))).toEqual([]);
  });

  it('has no hard-coded colors outside the token layer', () => {
    // hex, rgb()/hsl() literals and Tailwind palette colors (bg-red-500, text-slate-400, ...).
    const color =
      /#[0-9a-fA-F]{3,8}\b(?![\w-])|\brgba?\(|\bhsla?\(|\b(?:bg|text|border|ring|fill|stroke|from|to|via|outline|decoration|shadow)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)(?:-\d{2,3})?\b/;
    expect(offenders(color, (p) => !p.endsWith('.css'))).toEqual([]);
  });

  it('has no arbitrary pixel sizes in components or screens', () => {
    expect(offenders(/\b[\w-]+-\[\d+(?:\.\d+)?px\]/, (p) => !p.endsWith('.css'))).toEqual([]);
  });
});

describe('messages', () => {
  type Tree = { [k: string]: string | Tree };
  const flatten = (tree: Tree, prefix = ''): Record<string, string> =>
    Object.entries(tree).reduce<Record<string, string>>((acc, [k, v]) => {
      const key = prefix ? `${prefix}.${k}` : k;
      return typeof v === 'string' ? { ...acc, [key]: v } : { ...acc, ...flatten(v, key) };
    }, {});
  const arFlat = flatten(ar as unknown as Tree);
  const enFlat = flatten(en as unknown as Tree);
  const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

  it('Arabic and English have exactly the same keys', () => {
    expect(Object.keys(enFlat).sort()).toEqual(Object.keys(arFlat).sort());
  });

  it('no message is empty', () => {
    expect(Object.entries({ ...arFlat }).filter(([, v]) => !v.trim())).toEqual([]);
    expect(Object.entries({ ...enFlat }).filter(([, v]) => !v.trim())).toEqual([]);
  });

  it.each(Object.keys(arFlat))('%s uses the same {placeholders} in both languages', (key) => {
    expect(placeholders(enFlat[key] ?? '')).toEqual(placeholders(arFlat[key]!));
  });
});
