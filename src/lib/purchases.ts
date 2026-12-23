/**
 * Types and queries of the purchases and payables screens (books part C, 23 Dec 2026). The API works out every figure (GST, totals,
 * allocations, ageing, stock value); these screens only show its text. API: /accounting/suppliers, /accounting/purchase-bills,
 * /accounting/purchase-debit-notes, /accounting/supplier-payments, /accounting/payables, /accounting/purchase-register,
 * /accounting/purchase-price-history, /accounting/inventory/valuation, /accounting/stock-adjustments, /accounting/lots/:id/*.
 */
import { useQuery } from '@tanstack/react-query';
import { api, qs } from '@/lib/api';

export interface SupplierBank { account_name: string | null; bank_name: string | null; account_no: string | null; ifsc: string | null; branch: string | null }
export interface Supplier {
  id: string; name: string; gstin: string | null; pan: string | null; state: string | null; state_code: string | null; address: string | null;
  phone: string | null; email: string | null; bank: SupplierBank | null; tds_section: string | null; notes: string | null; active: boolean;
}
export interface OpenItem { kind: 'bill' | 'lot'; id: string; supplier_id: string; label: string; date: string; due_date: string; amount: string; debit_notes: string; paid: string; outstanding: string }
export interface Allocation { kind: 'bill' | 'lot'; id: string; label: string; amount: string }
export interface SupplierPayment {
  id: string; supplier: { id: string; name: string }; date: string; account: { id: string; code: string; name: string }; amount: string; mode: string; utr: string | null;
  tds: { section: string; rate: string; amount: string } | null; settled: string; allocations: Allocation[]; advance: string; advance_left: string;
  applications: { n: number; date: string; allocations: Allocation[]; by_name: string; at: string }[]; note: string | null;
  status: 'pending_approval' | 'posted' | 'rejected'; created_by: { id: string; name: string }; created_at: string; approved_by_name: string | null; rejected_reason: string | null; journals: string[];
}
export interface SupplierDetail extends Supplier { open_items: OpenItem[]; payments: SupplierPayment[] }
export interface LedgerRow { journal_id: string; no: string; date: string; kind: string; narration: string; source: string | null; account: string; debit: string; credit: string; balance: string }
export interface SupplierLedger { supplier: { id: string; name: string }; opening: string; rows: LedgerRow[]; debits: string; credits: string; closing: string }

export type BillLineKind = 'lot' | 'expense' | 'packing';
export interface BillLine {
  id: string; kind: BillLineKind; lot: { id: string; lot_no: string; product_id: string; product_name: string } | null; account: { id: string; code: string; name: string };
  description: string | null; hsn: string | null; qty: string; unit: string; rate: string; taxable: string; gst_rate: string; itc: boolean; cgst: string; sgst: string; igst: string; total: string;
}
export interface BillTotals { taxable: string; cgst: string; sgst: string; igst: string; round_off: string; total: string }
export interface PurchaseBill {
  id: string; supplier: { id: string; name: string; gstin: string | null; state_code: string | null }; bill_no: string; bill_date: string; due_date: string | null; interstate: boolean;
  lines: BillLine[]; totals: BillTotals; notes: string | null; status: 'draft' | 'posted';
  attachments: { id: string; name: string; content_type: string; size: number; uploaded_by_name: string; uploaded_at: string; url: string }[];
  posted_at: string | null; posted_by_name: string | null; created_by_name: string; debit_notes: { id: string; no: string; date: string; total: string }[]; journal: { id: string; no: string } | null;
  payments?: { id: string; date: string; status: string; amount: string }[]; paid?: string; debit_noted?: string; outstanding?: string; posted_journal?: string | null;
}
export interface BillRow { id: string; supplier: { id: string; name: string }; bill_no: string; bill_date: string; due_date: string | null; status: 'draft' | 'posted'; taxable: string; gst: string; total: string; lots: string[] }
export interface BillCalc { interstate: boolean; lines: { taxable: string; cgst: string; sgst: string; igst: string; total: string }[]; totals: BillTotals }

export interface AgeingRow { supplier_id: string; supplier: string; not_due: string; d1_30: string; d31_60: string; d61_90: string; d90_plus: string; open: string; advances: string; net: string; items: (OpenItem & { days_late: number; bucket: string })[] }
export interface Ageing { as_of: string; rows: AgeingRow[]; totals: Record<string, string>; unassigned: { party: string; lots: { id: string; lot_no: string; bought_on: string; seller: string | null; owed: string }[]; owed: string } }

export interface Valuation {
  date: string; total: string; total_kg: string; lots_without_cost: number; ledger_balance: string | null; difference: string | null;
  rows: { lot_id: string; lot_no: string; product_id: string; product: string; bought_on: string; supplier_id: string | null; supplier: string | null; seller: string | null; bill: { id: string; bill_no: string } | null; stock_kg: string; cost_per_kg: string | null; value: string | null }[];
  products: { product_id: string; product: string; lots: number; stock_kg: string; value: string; without_cost: number }[];
}
export interface StockAdjustment { id: string; lot_id: string; lot_no: string; product: string; date: string; kind: string; kind_label: string; kg: string; reason: string; by_name: string; value: string | null; journal_no: string | null }
export interface LotBooks {
  lot_id: string; lot_no: string; supplier: { id: string; name: string } | null; bill: { id: string; bill_no: string } | null;
  cost: { cost_rate: string | null; cost_charges: string | null; total_cost: string | null; cost_per_kg: string | null; cost_tax: string | null; cost_credit: string | null };
  journals: { id: string; no: string; date: string; kind: string; total: string; narration: string; reversed: boolean }[];
}
export interface PickAccount { id: string; code: string; name: string; group: string }

export const useSuppliers = (show: 'active' | 'all' = 'active', q = '') =>
  useQuery({ queryKey: ['accounting', 'suppliers', show, q], queryFn: () => api.get<{ data: Supplier[] }>(`/accounting/suppliers${qs({ show, q })}`) });
export const useOpenItems = (supplierId: string) =>
  useQuery({ queryKey: ['accounting', 'suppliers', supplierId, 'open'], queryFn: () => api.get<{ data: OpenItem[] }>(`/accounting/suppliers/${supplierId}/open-items`), enabled: !!supplierId });
export const usePayAccounts = () => useQuery({ queryKey: ['accounting', 'pay-accounts'], queryFn: () => api.get<{ data: PickAccount[] }>('/accounting/supplier-payments/accounts'), staleTime: 60_000 });
export const useExpenseAccounts = () => useQuery({ queryKey: ['accounting', 'expense-accounts'], queryFn: () => api.get<{ data: PickAccount[] }>('/accounting/purchase-bills/accounts'), staleTime: 60_000 });

/** The API's field errors of a failed save ('lines.0.qty' -> message). */
export const fieldErrors = (e: unknown): Record<string, string> => (e as { fields?: Record<string, string> })?.fields ?? {};
