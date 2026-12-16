/**
 * Folds Arabic text for forgiving search: people type "احمد" for "أحمد" and "مريم" without tashkeel.
 * Removes diacritics and tatweel, unifies alef/yeh/teh-marbuta forms, lower-cases Latin, collapses spaces.
 */
export function foldArabic(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Converts Arabic-Indic (٠-٩) and Eastern Arabic-Indic (۰-۹) digits to ASCII digits. */
export function latinDigits(text: string): string {
  return text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/** Normalizes an Egyptian mobile number to 01XXXXXXXXX (accepts +20/0020, spaces, dashes, Arabic digits), or null. */
export function normalizeEgMobile(raw: string): string | null {
  const digits = latinDigits(raw).replace(/[\s\-()]/g, '');
  const local = digits.replace(/^(\+20|0020|20)(?=1)/, '0');
  return /^01[0125]\d{8}$/.test(local) ? local : null;
}
