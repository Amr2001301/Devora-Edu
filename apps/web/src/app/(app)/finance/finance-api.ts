'use client';

import type {
  DueCharge, FinanceActions, FinanceRoutes, OverdueActions, OverdueList, ReceiptActions, ReceiptDetail, ReceiptList, ReceiptQuery,
  Result, StudentDues, PayerPick,
} from '@/components/finance/types';
import { api } from '@/lib/api-client';
import { toResult } from '../students/students-api';

const qs = (p: Record<string, string | undefined>) => {
  const s = new URLSearchParams(Object.entries(p).filter((e): e is [string, string] => !!e[1])).toString();
  return s ? `?${s}` : '';
};

export const FINANCE_ROUTES: FinanceRoutes = {
  collect: (studentId) => `/collect${qs({ student: studentId })}`,
  receipts: (q = {}) => `/receipts${qs({ from: q.from, to: q.to })}`,
  receipt: (id) => `/receipts/${id}`,
  overdue: '/overdue',
  student: (id) => `/students/${id}`,
};

const receiptQuery = (q: ReceiptQuery) => ({ from: q.from, to: q.to, branchId: q.branchId, method: q.method, status: q.status && q.status !== 'all' ? q.status : undefined });

export const fetchDues = async (studentId: string): Promise<Result<StudentDues>> => toResult(await api<StudentDues>(`finance/students/${studentId}/dues`));
export const fetchReceipt = async (id: string): Promise<Result<ReceiptDetail>> => toResult(await api<ReceiptDetail>(`finance/receipts/${id}`));
export const fetchReceipts = async (q: ReceiptQuery): Promise<Result<ReceiptList>> => toResult(await api<ReceiptList>(`finance/receipts${qs(receiptQuery(q))}`));
/** Same list as fetchReceipts; the API audits the export. */
export const exportReceipts = async (q: ReceiptQuery): Promise<Result<ReceiptList>> => {
  const body = Object.fromEntries(Object.entries(receiptQuery(q)).filter(([, v]) => v !== undefined));
  return toResult(await api<ReceiptList>('finance/receipts/export', 'POST', body));
};
export const fetchOverdue = async (q: { branchId?: string; groupId?: string }): Promise<Result<OverdueList>> =>
  toResult(await api<OverdueList>(`finance/overdue${qs(q)}`));

export const financeActions: FinanceActions = {
  search: async (q) => toResult(await api<PayerPick[]>(`finance/payers${qs({ q })}`)),
  dues: fetchDues,
  collect: async (d) => toResult(await api<ReceiptDetail>('finance/receipts', 'POST', d)),
  discount: async (chargeId, discount, reason) => toResult(await api<DueCharge>(`finance/charges/${chargeId}/discount`, 'PATCH', { discount, reason })),
};

export const receiptActions: ReceiptActions = {
  void: async (id, reason) => toResult(await api<ReceiptDetail>(`finance/receipts/${id}/void`, 'POST', { reason })),
};

export const overdueActions: OverdueActions = {
  remind: async (studentId) => toResult(await api<{ amount: number; reminder: { createdAt: string; status: 'PENDING' | 'SENT' } }>(`finance/students/${studentId}/remind`, 'POST')),
};
