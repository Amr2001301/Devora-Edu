import { egMobileE164, telHref, whatsappHref } from './contact';

describe('contact links', () => {
  it.each([
    ['01012345678', '201012345678'],
    ['010 1234 5678', '201012345678'],
    ['+201112345678', '201112345678'],
    ['00201212345678', '201212345678'],
    ['01512345678', '201512345678'],
  ])('normalizes %s', (raw, out) => expect(egMobileE164(raw)).toBe(out));

  it.each(['', '0101234567', '01312345678', '0223456789', 'abc'])('rejects %s', (raw) => {
    expect(egMobileE164(raw)).toBeNull();
    expect(telHref(raw)).toBeNull();
    expect(whatsappHref(raw)).toBeNull();
  });

  it('builds tel and wa.me links with an encoded message', () => {
    expect(telHref('01012345678')).toBe('tel:+201012345678');
    expect(whatsappHref('01012345678', 'أهلًا 100 ج.م')).toBe(`https://wa.me/201012345678?text=${encodeURIComponent('أهلًا 100 ج.م')}`);
  });
});
