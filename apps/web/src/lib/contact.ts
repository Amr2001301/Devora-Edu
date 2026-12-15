/**
 * Contact deep links (tel:, WhatsApp click-to-chat). These only open the user's own phone/WhatsApp app;
 * no external API or key is involved. Automated WhatsApp sending stays behind a mock interface (Phase 2).
 */

/** Normalizes an Egyptian mobile number to E.164 digits without "+" (e.g. "201012345678"), or null if invalid. */
export function egMobileE164(raw: string): string | null {
  let d = raw.replace(/[\s\-().]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  else if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0')) d = `20${d.slice(1)}`;
  return /^201[0125]\d{8}$/.test(d) ? d : null;
}

export function telHref(raw: string): string | null {
  const e164 = egMobileE164(raw);
  return e164 ? `tel:+${e164}` : null;
}

export function whatsappHref(raw: string, text?: string): string | null {
  const e164 = egMobileE164(raw);
  if (!e164) return null;
  return `https://wa.me/${e164}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}
