import type { FinanceRoutes, ReceiptQuery } from '@/components/finance/types';
import { GROUP_BRANCHES } from '@/mock/groups';
import type { FinanceRole } from '@/mock/finance';

/** Wireframe links keep the mock role (?as=staff|accountant) so a desk flow stays a desk flow. */
export function devFinanceRoutes(role: FinanceRole): FinanceRoutes {
  const as = role === 'owner' ? '' : `as=${role}`;
  const qs = (p: Record<string, string | undefined>) => {
    const all: Record<string, string | undefined> = { ...p, ...(as ? { as: role } : {}) };
    const s = new URLSearchParams(Object.entries(all).filter((e): e is [string, string] => !!e[1])).toString();
    return s ? `?${s}` : '';
  };
  return {
    collect: (studentId) => `/dev/screens/collect${qs({ student: studentId })}`,
    receipts: (q: ReceiptQuery = {}) => `/dev/screens/receipts${qs({ from: q.from, to: q.to })}`,
    receipt: (id) => `/dev/screens/receipts/${id}${qs({})}`,
    overdue: `/dev/screens/overdue${qs({})}`,
    student: (id) => `/dev/screens/students/${id}`,
  };
}

/** Branches the mock role may see (the desk works in فرع مدينة نصر only). */
export const devFinanceBranches = (role: FinanceRole) => (role === 'staff' ? GROUP_BRANCHES.filter((b) => b.id === 'b1') : GROUP_BRANCHES);
