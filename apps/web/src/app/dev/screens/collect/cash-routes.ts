import type { CashRoutes } from '@/components/cash/types';
import type { FinanceRole } from '@/mock/finance';

/** Wireframe links for the drawer and expenses keep the mock role (?as=staff|accountant). */
export function devCashRoutes(role: FinanceRole): CashRoutes {
  const qs = (p: Record<string, string | undefined> = {}) => {
    const s = new URLSearchParams(Object.entries<string | undefined>({ ...p, ...(role !== 'owner' ? { as: role } : {}) }).filter((e): e is [string, string] => !!e[1])).toString();
    return s ? `?${s}` : '';
  };
  return {
    drawer: (branchId) => `/dev/screens/drawer${qs({ branch: branchId })}`,
    closes: `/dev/screens/drawer/closes${qs()}`,
    close: (id) => `/dev/screens/drawer/closes/${id}${qs()}`,
    expenses: `/dev/screens/expenses${qs()}`,
    receipt: (id) => `/dev/screens/receipts/${id}${qs()}`,
  };
}
