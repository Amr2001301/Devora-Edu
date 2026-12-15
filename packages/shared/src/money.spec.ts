import { assertPiasters, formatMoney } from './money';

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
});
