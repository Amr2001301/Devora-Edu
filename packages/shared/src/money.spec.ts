import { assertPiasters, formatMoney, parseMoney } from './money';

describe('money', () => {
  it('formats piasters in Arabic with western digits by default', () => {
    expect(formatMoney(125000)).toBe('1,250 ج.م');
    expect(formatMoney(125050)).toBe('1,250.50 ج.م');
  });
  it('formats in English and negative amounts', () => {
    expect(formatMoney(-5, { locale: 'en' })).toBe('-0.05 EGP');
  });
  it('supports Arabic-Indic digits as a center setting', () => {
    expect(formatMoney(125000, { numerals: 'ARABIC_INDIC' })).toBe('١,٢٥٠ ج.م');
  });
  it('rejects non-integer amounts', () => {
    expect(() => assertPiasters(10.5)).toThrow(RangeError);
    expect(() => formatMoney(0.1)).toThrow(RangeError);
  });
  it('parses typed pounds into piasters', () => {
    expect(parseMoney('1,250')).toBe(125000);
    expect(parseMoney(' 1250.5 ')).toBe(125050);
    expect(parseMoney('١٢٥٠٫٧٥')).toBe(125075);
    expect(parseMoney('0')).toBe(0);
    for (const bad of ['', '-5', '1.234', 'abc', '1e3', '.5']) expect(parseMoney(bad)).toBeNull();
  });
});
