import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { colors, type Theme } from './tokens';
import { contrast } from './contrast';
import { renderCss, renderDart } from '../scripts/render';

const AA = 4.5;
const AA_LARGE = 3;

describe('design tokens', () => {
  it('keeps the Devora brand values unchanged', () => {
    expect(colors.light).toMatchObject({ bg: '#f6f7fb', ink: '#0b1020', brand: '#3b5bfd', gold: '#b8641c', btn: '#0b1020', accent: '#0f9d6c' });
    expect(colors.dark).toMatchObject({ bg: '#05070c', ink: '#f1f3f8', brand: '#7d95ff', gold: '#f0a95b', btn: '#f1f3f8', accent: '#4fd1a1' });
  });

  describe.each(['light', 'dark'] as Theme[])('%s theme contrast (WCAG AA)', (theme) => {
    const c = colors[theme];
    it.each([
      ['ink on bg', c.ink, c.bg, AA],
      ['ink on card', c.ink, c.card, AA],
      ['ink2 on card', c.ink2, c.card, AA],
      ['ink2 on bg', c.ink2, c.bg, AA],
      ['btnInk on btn', c.btnInk, c.btn, AA],
      ['accentInk on accentStrong (primary button)', c.accentInk, c.accentStrong, AA],
      ['accentStrong text on card', c.accentStrong, c.card, AA],
      ['brand link on card', c.brand, c.card, AA],
      ['success on card', c.success, c.card, AA],
      ['warning on card', c.warning, c.card, AA],
      ['danger on card', c.danger, c.card, AA],
      ['info on card', c.info, c.card, AA],
      ['focus ring vs bg', c.focus, c.bg, AA_LARGE],
      ['accent (brand) for icons/large text', c.accent, c.card, AA_LARGE],
    ])('%s', (_name, fg, bg, min) => {
      expect(contrast(fg, bg)).toBeGreaterThanOrEqual(min);
    });
  });

  it('generated CSS and Dart files are up to date (run `pnpm --filter @devora/ui-tokens generate`)', () => {
    const root = join(__dirname, '..', 'generated');
    expect(readFileSync(join(root, 'tokens.css'), 'utf8')).toBe(renderCss());
    expect(readFileSync(join(root, 'edu_tokens.dart'), 'utf8')).toBe(renderDart());
  });
});
