import type { ExpenseCategory, PaymentMethod } from '@devora/shared';
import type { Result } from '@/components/students/types';

export type { ExpenseCategory, PaymentMethod, Result };

/** Who is looking: the desk records drawer cash only and voids its own before the close. */
export interface CashViewer { userId: string; privileged: boolean }

/** A receipt as the drawer lists it. */
export interface DrawerReceipt {
  id: string; code: string; student: { id: string; code: number; name: string }; amount: number; method: PaymentMethod;
  createdAt: string; createdBy: string | null; voided: boolean; voidReason: string | null;
}

/** A void of an earlier close's item: minus a cash receipt, plus a drawer expense. */
export interface ReversalItem { kind: 'RECEIPT' | 'EXPENSE'; id: string; label: string; amount: number; reason: string | null }

export interface Expense {
  id: string; branchId: string; branchName: string; category: ExpenseCategory; amount: number; method: PaymentMethod; reference: string | null;
  description: string; spentOn: string; fromDrawer: boolean; closed: boolean; createdAt: string; createdById: string; createdBy: string | null;
  voided: boolean; voidedAt: string | null; voidedBy: string | null; voidReason: string | null;
}

export interface DrawerCloseSummary {
  id: string; branchId: string; branchName: string; number: number; openedAt: string | null; closedAt: string; closedById: string; closedBy: string | null;
  opening: number; cashIn: number; cashOut: number; reversals: number; expected: number; counted: number; difference: number; differenceReason: string | null;
  handedOver: number; carried: number; digitalIn: number; receiptCount: number; expenseCount: number; note: string | null;
}

export interface DrawerCloseDetail extends DrawerCloseSummary {
  receipts: DrawerReceipt[]; expenses: Expense[]; reversalItems: ReversalItem[];
}

/** `GET /finance/drawer?branchId=`: what is in the branch drawer now. */
export interface OpenDrawer {
  branch: { id: string; name: string };
  since: string | null;
  opening: number; cashIn: number; cashOut: number; reversals: number; expected: number; digitalIn: number;
  receipts: DrawerReceipt[]; expenses: Expense[]; reversalItems: ReversalItem[];
  lastClose: DrawerCloseSummary | null;
}

export interface CloseInput { branchId: string; lastCloseId: string | null; expected: number; counted: number; handedOver: number; differenceReason?: string; note?: string }

export interface ClosesQuery { from?: string; to?: string; branchId?: string }
export interface ClosesList { from: string; to: string; items: DrawerCloseSummary[]; totals: { count: number; handedOver: number; shortage: number; excess: number } }

export interface ExpenseInput {
  branchId: string; category: ExpenseCategory; amount: number; method: PaymentMethod; reference?: string; description: string; spentOn?: string; fromDrawer: boolean;
}
export interface ExpensesQuery { from?: string; to?: string; branchId?: string; category?: ExpenseCategory; status?: 'all' | 'valid' | 'void' }
export interface ExpensesList {
  from: string; to: string; today: string; items: Expense[];
  totals: { count: number; amount: number; fromDrawer: number; byCategory: Partial<Record<ExpenseCategory, number>>; voided: number };
  truncated: boolean;
}

export interface DrawerActions {
  load: (branchId: string) => Promise<Result<OpenDrawer>>;
  close: (d: CloseInput) => Promise<Result<DrawerCloseDetail>>;
  addExpense: (d: ExpenseInput) => Promise<Result<Expense>>;
  voidExpense: (id: string, reason: string) => Promise<Result<Expense>>;
}

export interface ExpenseActions {
  add: (d: ExpenseInput) => Promise<Result<Expense>>;
  void: (id: string, reason: string) => Promise<Result<Expense>>;
}

export interface CashRoutes {
  drawer: (branchId?: string) => string;
  closes: string;
  close: (id: string) => string;
  expenses: string;
  receipt: (id: string) => string;
}
