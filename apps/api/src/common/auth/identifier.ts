/**
 * Normalizes a login identifier to either an email (lower-cased) or an Egyptian mobile
 * number in local format `01XXXXXXXXX` (accepts +20 / 0020 prefixes and Arabic-Indic digits).
 */
export type Identifier = { email: string } | { phone: string };

const ARABIC_INDIC = /[٠-٩]/g;

export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(ARABIC_INDIC, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[\s\-()]/g, '');
  const local = digits.replace(/^(\+20|0020|20)(?=1)/, '0');
  return /^01[0125]\d{8}$/.test(local) ? local : null;
}

export function normalizeIdentifier(raw: string): Identifier | null {
  const value = raw.trim();
  if (value.includes('@')) {
    const email = value.toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? { email } : null;
  }
  const phone = normalizePhone(value);
  return phone ? { phone } : null;
}
