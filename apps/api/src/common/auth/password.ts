import * as argon2 from 'argon2';
import { randomInt } from 'node:crypto';

const HASH_OPTIONS: argon2.Options = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };

export function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, HASH_OPTIONS);
}

export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plain);
  } catch {
    return false;
  }
}

/** Policy: >= 10 chars, at least one letter and one digit, <= 128 chars. */
export function isStrongPassword(plain: string): boolean {
  return plain.length >= 10 && plain.length <= 128 && /\p{L}/u.test(plain) && /\d/.test(plain);
}

// No look-alike characters (0/O, 1/l/I) so it can be read aloud or written down.
const LETTERS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ';
const DIGITS = '23456789';

/** Random first-time password (always paired with mustChangePassword=true). */
export function generateTemporaryPassword(length = 12): string {
  const all = LETTERS + DIGITS;
  const chars = [LETTERS[randomInt(LETTERS.length)]!, DIGITS[randomInt(DIGITS.length)]!];
  while (chars.length < length) chars.push(all[randomInt(all.length)]!);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join('');
}
