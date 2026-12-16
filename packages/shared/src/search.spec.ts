import { foldArabic, latinDigits, normalizeEgMobile } from './search';

describe('search helpers', () => {
  it('folds common Arabic spelling variants to the same key', () => {
    expect(foldArabic('أحمد')).toBe(foldArabic('احمد'));
    expect(foldArabic('إسراء')).toBe(foldArabic('اسراء'));
    expect(foldArabic('مُصْطَفَى')).toBe(foldArabic('مصطفي'));
    expect(foldArabic('فاطمة  ')).toBe('فاطمه');
    expect(foldArabic('Omar  SAMIR')).toBe('omar samir');
  });

  it('converts Arabic-Indic digits', () => {
    expect(latinDigits('٠١٠٢٣')).toBe('01023');
    expect(latinDigits('۱۲۳')).toBe('123');
  });

  it('normalizes Egyptian mobiles', () => {
    expect(normalizeEgMobile('+20 100 123 4567')).toBe('01001234567');
    expect(normalizeEgMobile('٠١١٢٢٣٣٤٤٥٥')).toBe('01122334455');
    expect(normalizeEgMobile('0020-1512345678')).toBe('01512345678');
    expect(normalizeEgMobile('0131234567')).toBeNull();
    expect(normalizeEgMobile('0225250000')).toBeNull();
  });
});
