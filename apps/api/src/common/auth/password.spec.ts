import { generateTemporaryPassword, hashPassword, isStrongPassword, verifyPassword } from './password';

describe('password', () => {
  it('generates random, strong temporary passwords', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const p = generateTemporaryPassword();
      expect(p).toHaveLength(12);
      expect(isStrongPassword(p)).toBe(true);
      expect(p).not.toMatch(/[0O1lI]/);
      seen.add(p);
    }
    expect(seen.size).toBe(200);
  });

  it('enforces the password policy', () => {
    expect(isStrongPassword('short1')).toBe(false);
    expect(isStrongPassword('onlyletterslong')).toBe(false);
    expect(isStrongPassword('1234567890')).toBe(false);
    expect(isStrongPassword('كلمةسرطويلة2024')).toBe(true);
    expect(isStrongPassword('goodpassword9')).toBe(true);
  });

  it('hashes with argon2 and verifies', async () => {
    const hash = await hashPassword('goodpassword9');
    expect(hash).toMatch(/^\$argon2id\$/);
    await expect(verifyPassword(hash, 'goodpassword9')).resolves.toBe(true);
    await expect(verifyPassword(hash, 'wrongpassword9')).resolves.toBe(false);
    await expect(verifyPassword('not-a-hash', 'x')).resolves.toBe(false);
  });
});
