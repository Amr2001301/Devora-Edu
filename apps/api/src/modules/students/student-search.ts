import type { Prisma } from '@prisma/client';
import { foldArabic, latinDigits } from '@devora/shared';

/**
 * Student search shared by the students list and the collect screen: Arabic-tolerant name, exact
 * code, or a student's / guardian's mobile (4+ digits, +20 / 0020 accepted).
 */
export function studentSearchWhere(raw: string | undefined): Prisma.StudentWhereInput {
  const q = raw?.trim();
  if (!q) return {};
  const digits = latinDigits(q).replace(/[\s\-+]/g, '');
  const or: Prisma.StudentWhereInput[] = [{ nameSearch: { contains: foldArabic(q) } }];
  if (/^\d+$/.test(digits)) {
    if (digits.length <= 9) or.push({ code: Number(digits) });
    if (digits.length >= 4) {
      const local = digits.replace(/^(20|0020)(?=1)/, '0');
      or.push({ phone: { contains: local } }, { guardians: { some: { guardian: { phone: { contains: local } } } } });
    }
  }
  return { OR: or };
}
