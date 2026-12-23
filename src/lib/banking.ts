/**
 * Types and small data hooks of the accounting part D screens (banking, expenses, employee advances, fixed assets). Amounts are the API's
 * 2-place text: the app never works money out. API routes: jm-masala-crm-api docs/API.md, "Accounting part D".
 */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { hasRoute } from '@/lib/config';
import type { BankDetails } from '@/lib/accounting';
import type { OrderRow } from '@/lib/types';

export interface MoneyAccount {
  id: string; code: string; name: string; group: 'bank' | 'cash'; active: boolean; bank: BankDetails | null;
  book_balance: string; unmatched_lines: number; last_statement_date: string | null; statement_balance: string | null;
}
export interface BankLine {
  id: string; account_id: string; date: string; description: string; withdrawal: string; deposit: string; balance: string | null; reference: string | null;
  status: 'unmatched' | 'matched' | 'posted'; journal_id: string | null; journal_no: string | null; posted_as: string | null; import_id: string; file_name: string; row: number;
  matched_by_name: string | null; matched_at: string | null;
}
export interface Suggestion { journal_id: string; no: string; date: string; kind: string; narration: string; amount: string; utr_match: boolean; days_apart: number }
export interface ColumnMapping {
  header_row: number; date: number; description: number[]; debit: number | null; credit: number | null; amount: number | null; drcr: number | null;
  balance: number | null; reference: number | null; date_format: 'dmy' | 'mdy' | 'ymd';
}
export interface ImportPreview { rows: string[][]; total_rows: number; mapping: ColumnMapping; lines: { row: number; date: string; description: string; withdrawal: string; deposit: string; balance: string | null; reference: string | null }[]; line_count: number; skipped: number }
export interface ImportResult { import_id: string; imported: number; duplicates: number; skipped: number; first_date: string | null; last_date: string | null }
export interface RecoItem { journal_id: string; no: string; date: string; narration: string; amount: string }
export interface Reconciliation {
  account: { id: string; code: string; name: string }; date: string; book_balance: string;
  unpresented: { total: string; items: RecoItem[] }; uncredited: { total: string; items: RecoItem[] };
  bank_not_in_books: { deposits: string; withdrawals: string; items: BankLine[] };
  expected_bank_balance: string; statement_balance: string | null; difference: string | null;
}
export interface BookRow { journal_id: string; no: string; date: string; kind: string; narration: string; accounts: string[]; receipt: string; payment: string; balance: string; reconciled: boolean | null }
export interface AccountBook { account: { id: string; code: string; name: string; group: string }; from: string; to: string; opening: string; receipts: string; payments: string; closing: string; data: BookRow[] }
export interface Transfer { id: string; date: string; from_account: string; to_account: string; amount: string; reference: string | null; narration: string | null; journal_id: string | null; journal_no: string | null; created_by_name: string }

export type ExpenseStatus = 'draft' | 'pending' | 'approved' | 'posted' | 'rejected' | 'cancelled';
export interface Voucher {
  id: string; no: string; date: string; account_id: string; account_code: string; account_name: string;
  taxable_amount: string; gst_rate: string; gst_type: 'cgst_sgst' | 'igst'; cgst: string; sgst: string; igst: string; gst_amount: string; total: string;
  itc_eligible: boolean; supplier: { id: string | null; name: string } | null; bill_no: string | null; order_id: string | null;
  allocations: { order_id: string; amount: string }[] | null; responsibility: 'seller' | 'buyer' | 'shared' | 'recoverable'; recoverable_amount: string | null;
  paid_from: 'bank' | 'cash' | 'payable' | 'outstanding' | 'employee_advance'; paid_account_id: string | null; advance_id: string | null; narration: string | null;
  bill: { name: string; content_type: string; size: number; url: string } | null; template_id: string | null; status: ExpenseStatus;
  approved_by_name: string | null; rejected_reason: string | null; journal_id: string | null; journal_no: string | null; created_by_name: string;
}
export interface Template {
  id: string; name: string; account_id: string; taxable_amount: string; gst_rate: string; gst_type: 'cgst_sgst' | 'igst'; itc_eligible: boolean; total: string;
  supplier: { id: string | null; name: string } | null; paid_from: 'bank' | 'cash' | 'payable' | 'outstanding'; paid_account_id: string | null; narration: string | null;
  day: number; start_month: string; last_month: string | null; active: boolean;
}
export interface Advance {
  id: string; date: string; employee: { user_id: string | null; name: string }; amount: string; paid_account: string; narration: string | null; journal_no: string | null;
  settled: string; returned: string; outstanding: string; vouchers: { id: string; no: string; date: string; total: string; status: string; account_name: string }[];
}
export interface Asset {
  id: string; code: string; name: string; account_id: string; account_code: string; account_name: string; purchase_date: string; cost: string;
  method: 'slm' | 'wdv'; rate: string; residual_value: string; acquired: 'posted' | 'journal' | 'expense' | 'opening'; opening_depreciation: string;
  depreciation_this_year: string; accumulated_depreciation: string; book_value: string; last_month: string | null; status: 'active' | 'disposed';
  disposal: { date: string; proceeds: string; book_value: string; gain_loss: string; journal_no: string } | null;
}
export interface DepRun { month: string; date: string; data: { asset_id: string; code: string; name: string; method: string; rate: string; amount: string; posted: boolean; journal_no: string | null }[]; total: string; run: { run_by: string; run_at: string } | null; posted_now?: number; problems?: string[] }

/** The GST rates the API accepts on an expense. */
export const GST_RATES = ['0', '0.25', '3', '5', '12', '18', '28'] as const;

/** Bank and cash accounts with balances. */
export const useMoneyAccounts = () => useQuery({
  queryKey: ['accounting', 'bank', 'accounts'],
  queryFn: () => api.get<{ data: MoneyAccount[] }>('/accounting/bank/accounts').then((r) => r.data),
  enabled: hasRoute('GET', '/accounting/bank/accounts'),
  staleTime: 30_000,
});

/** Orders for the order pickers (the latest 200). */
export const useOrderOptions = (enabled = true) => useQuery({
  queryKey: ['orders', 'picker'],
  queryFn: () => api.get<{ data: OrderRow[] }>('/orders?limit=200').then((r) => r.data.map((o) => ({ value: o.id, label: o.pi_no ?? o.order_no, sub: o.buyer_name ?? '' }))),
  enabled: enabled && hasRoute('GET', '/orders'),
  staleTime: 60_000,
});

/** Active suppliers (part C) for the supplier pickers. */
export const useSupplierOptions = () => useQuery({
  queryKey: ['accounting', 'suppliers', 'picker'],
  queryFn: () => api.get<{ data: { id: string; name: string }[] }>('/accounting/suppliers?show=active').then((r) => r.data.map((s) => ({ value: s.id, label: s.name }))),
  enabled: hasRoute('GET', '/accounting/suppliers'),
  staleTime: 60_000,
});
