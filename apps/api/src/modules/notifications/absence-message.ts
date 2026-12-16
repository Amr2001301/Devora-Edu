/** Text of an absence notice, in the center's language. Gender-neutral on purpose. */
export function absenceMessage(locale: string, v: { center: string; student: string; group: string; startMin: number }) {
  const h = Math.floor(v.startMin / 60), m = v.startMin % 60;
  const h12 = ((h + 11) % 12) + 1;
  const mm = String(m).padStart(2, '0');
  if (locale === 'en') {
    return { title: `${v.center}: absence`, body: `${v.student} was marked absent from ${v.group} today at ${h12}:${mm} ${h < 12 ? 'AM' : 'PM'}.` };
  }
  return { title: `${v.center}: غياب`, body: `تم تسجيل غياب ${v.student} عن حصة ${v.group} النهارده الساعة ${h12}:${mm} ${h < 12 ? 'ص' : 'م'}.` };
}
