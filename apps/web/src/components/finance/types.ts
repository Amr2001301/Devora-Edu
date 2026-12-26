import type { ChargeKind, FeeType, Grade, PaymentMethod } from '@devora/shared';
import type { Result } from '@/components/students/types';

export type { ChargeKind, FeeType, PaymentMethod, Result };

/** Who is looking: decides voids (desk: own receipts, same day) and discounts (owner/accountant). */
export interface FinanceViewer { userId: string; canDiscount: boolean; canVoidAny: boolean }

/** One open item a student owes (`GET /finance/students/:id/dues`). Amounts in piasters. */
export interface DueCharge {
  id: string;
  kind: ChargeKind;
  groupId: string;
  groupName: string;
  subject: string;
  branchId: string;
  branchName: string;
  /** MONTHLY: 'YYYY-MM'. */
  period: string | null;
  installmentNo: number | null;
  installmentOf: number | null;
  sessionDate: string | null;
  sessionStartMin: number | null;
  dueDate: string;
  amount: number;
  discount: number;
  discountReason: string | null;
  paid: number;
  remaining: number;
  overdue: boolean;
}

export interface FinanceStudent { id: string; code: number; name: string; grade: Grade; active: boolean; branchId: string; branchName: string }

export interface ReceiptSummary {
  id: string;
  number: number;
  /** As printed: "<prefix>-<n>" or "<n>". */
  code: string;
  branchId: string;
  branchName: string;
  student: { id: string; code: number; name: string };
  amount: number;
  method: PaymentMethod;
  reference: string | null;
  createdAt: string;
  createdById: string;
  createdBy: string | null;
  voided: boolean;
  voidedAt: string | null;
  voidedBy: string | null;
  voidReason: string | null;
  /** Taken in by a branch drawer close: the desk can no longer void it. */
  closed: boolean;
}

export interface ReceiptLineView {
  amount: number;
  chargeId: string;
  kind: ChargeKind;
  groupName: string;
  subject: string;
  period: string | null;
  installmentNo: number | null;
  installmentOf: number | null;
  sessionDate: string | null;
  dueDate: string;
}

export interface ReceiptDetail extends ReceiptSummary { centerName: string; lines: ReceiptLineView[] }

export interface StudentDues {
  student: FinanceStudent;
  today: string;
  charges: DueCharge[];
  totals: { open: number; due: number; overdue: number; upcoming: number };
  receipts: ReceiptSummary[];
}

export interface ReceiptQuery { from?: string; to?: string; branchId?: string; method?: PaymentMethod; status?: 'all' | 'valid' | 'void' }

export interface ReceiptList {
  from: string;
  to: string;
  today: string;
  items: ReceiptSummary[];
  totals: { count: number; amount: number; byMethod: Record<PaymentMethod, number>; voided: number };
  truncated: boolean;
}

export interface OverdueRow {
  student: FinanceStudent;
  guardian: { name: string; phone: string } | null;
  amount: number;
  charges: number;
  oldestDue: string;
  daysLate: number;
  groups: { id: string; name: string }[];
  lastReminder: { createdAt: string; status: 'PENDING' | 'SENT' } | null;
}

export interface OverdueList { today: string; items: OverdueRow[]; totals: { students: number; amount: number } }

/** A student found by name, code or mobile in the collect search. */
export interface PayerPick { id: string; code: number; name: string; grade: Grade; active: boolean; branchName: string }

export interface CollectInput { studentId: string; method: PaymentMethod; reference?: string; lines: { chargeId: string; amount: number }[] }

export interface FinanceActions {
  search: (q: string) => Promise<Result<PayerPick[]>>;
  dues: (studentId: string) => Promise<Result<StudentDues>>;
  collect: (d: CollectInput) => Promise<Result<ReceiptDetail>>;
  discount: (chargeId: string, discount: number, reason: string) => Promise<Result<DueCharge>>;
}

export interface ReceiptActions {
  void: (id: string, reason: string) => Promise<Result<ReceiptDetail>>;
}

export interface OverdueActions {
  remind: (studentId: string) => Promise<Result<{ amount: number; reminder: { createdAt: string; status: 'PENDING' | 'SENT' } }>>;
}

export interface FinanceRoutes {
  collect: (studentId?: string) => string;
  receipts: (q?: ReceiptQuery) => string;
  receipt: (id: string) => string;
  overdue: string;
  student: (id: string) => string;
}

/** A group's price as the group form edits it. */
export interface GroupFee { feeType: FeeType | null; feeAmount: number; installments: number }
