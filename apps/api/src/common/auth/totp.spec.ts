import { randomBytes } from 'node:crypto';
import { authenticator } from 'otplib';
import { decryptSecret, encryptSecret, generateTotpSecret, verifyTotp } from './totp';

describe('totp', () => {
  const key = randomBytes(32);

  it('round-trips encrypted secrets and rejects tampering', () => {
    const secret = generateTotpSecret();
    const enc = encryptSecret(secret, key);
    expect(enc).not.toContain(secret);
    expect(decryptSecret(enc, key)).toBe(secret);
    const [iv, tag, data] = enc.split('.');
    const tampered = [iv, tag, Buffer.from('x' + data).toString('base64')].join('.');
    expect(() => decryptSecret(tampered, key)).toThrow();
    expect(() => decryptSecret(enc, randomBytes(32))).toThrow();
  });

  it('verifies current codes only', () => {
    const secret = generateTotpSecret();
    expect(verifyTotp(secret, authenticator.generate(secret))).toBe(true);
    expect(verifyTotp(secret, '000000')).toBe(false);
    expect(verifyTotp(secret, 'abc')).toBe(false);
  });
});
