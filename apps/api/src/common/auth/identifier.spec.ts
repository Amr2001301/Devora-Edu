import { normalizeIdentifier, normalizePhone } from './identifier';

describe('identifier', () => {
  it('normalizes Egyptian mobiles', () => {
    expect(normalizePhone('01012345678')).toBe('01012345678');
    expect(normalizePhone('+20 101 234 5678')).toBe('01012345678');
    expect(normalizePhone('00201512345678')).toBe('01512345678');
    expect(normalizePhone('٠١٠١٢٣٤٥٦٧٨')).toBe('01012345678');
    expect(normalizePhone('01312345678')).toBeNull();
    expect(normalizePhone('0101234567')).toBeNull();
  });
  it('normalizes emails and rejects junk', () => {
    expect(normalizeIdentifier('  Owner@Center.EG ')).toEqual({ email: 'owner@center.eg' });
    expect(normalizeIdentifier('01012345678')).toEqual({ phone: '01012345678' });
    expect(normalizeIdentifier('not an id')).toBeNull();
  });
});
