import { formatMoney } from '@devora/shared';

/** Text of a fee reminder, in the center's language. Polite and gender-neutral; no amounts per group. */
export function feeReminderMessage(locale: string, v: { center: string; student: string; amount: number }) {
  if (locale === 'en') {
    return { title: `${v.center}: fees due`, body: `A friendly reminder: ${formatMoney(v.amount, { locale: 'en' })} in fees for ${v.student} is past due. Thank you.` };
  }
  return { title: `${v.center}: مصروفات مستحقة`, body: `تذكير ودي: فيه ${formatMoney(v.amount)} مصروفات متأخرة على ${v.student}. شكرًا لحضرتك.` };
}
