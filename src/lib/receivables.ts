/**
 * Types of the receivables answers (part B of the books, 23 Dec 2026): GET /accounting/customers/:buyerId/ledger, /accounting/receivables,
 * /accounting/advances, /accounting/receipts/checks, /accounting/receipts/bank-accounts and /orders/:id/credit-notes. Every figure is the
 * API's (decimal text); nothing is added up in the app.
 */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { hasRoute } from '@/lib/config';

export interface LedgerRow {
  journal_id: string; journal_no: string; date: string; kind: string; narration: string; account: 'receivable' | 'advance';
  order_id: string | null; order_no: string | null; ref: string | null; debit: string; credit: string; balance: string;
  fx: { currency: string; amount: string; rate: string } | null;
}
export interface CustomerLedger {
  buyer: { id: string; company_name: string; buyer_code: string | null; gstin: string | null };
  from: string; to: string; opening: string; closing: string; receivable: string; advance: string; data: LedgerRow[];
}

export type AgeBucket = '0-30' | '31-60' | '61-90' | '90+';
export interface AgeingInvoice { journal_no: string; date: string; ref: string; kind: string; order_id: string | null; order_no: string | null; amount: string; open: string; days: number; bucket: AgeBucket }
export interface AgeingRow { buyer_id: string; buyer_name: string; total: string; unallocated: string; net: string; buckets: Record<AgeBucket, string>; oldest_days: number; invoices: AgeingInvoice[] }
export interface Ageing { as_of: string; buckets: AgeBucket[]; totals: Record<AgeBucket | 'total' | 'unallocated' | 'net', string>; data: AgeingRow[] }

export interface AdvanceRow { buyer_id: string; buyer_name: string; order_id: string | null; order_no: string | null; pi_no: string | null; invoiced: boolean; received: string; adjusted: string; held: string; since: string; days: number }
export interface Advances { today: string; total: string; data: AdvanceRow[] }

export interface SalesChecks {
  suspense: { journal_id: string; journal_no: string; date: string; order_id: string; payment_id: string; buyer_id: string | null; buyer_name: string | null; amount: string; label: string | null }[];
  no_cogs: { order_id: string; order_no: string; pi_no: string | null; shipped_on: string; reason: 'no_allocation' | 'lot_cost_missing' | 'not_posted'; detail: string | null }[];
}

export interface BankAccountOption { id: string; code: string; name: string; currency: string; bank_name: string | null; account_no_last4: string | null }

export interface NoteLine { line: number; name: string; grade: string | null; hsn: string | null; unit: string; quantity: string | null; taxable: string; gst_rate: string; cgst: string; sgst: string; igst: string }
export interface CreditNote {
  id: string; kind: 'credit' | 'debit'; number: string; date: string; reason: 'return' | 'price' | 'short_weight' | 'other'; reason_note: string | null;
  invoice_number: string; invoice_date: string; currency: string; tax_mode: string; lines: NoteLine[];
  taxable_total: string; gst_total: string; round_off: string; grand_total: string; created_by_name: string; created_at: string;
}
export interface InvoiceLeft {
  number: string; date: string; currency: string; tax_mode: string; grand_total: string; remaining: string;
  lines: { line: number; name: string; grade: string | null; hsn: string | null; unit: string; quantity: string; rate: string; taxable: string; gst_rate: string; quantity_left: string; taxable_left: string }[];
}
export interface CreditNotesBlock { invoice: InvoiceLeft | null; data: CreditNote[] }

/** The bank accounts a receipt can go into (accounts, administrators); empty when the route is not live or not allowed. */
export const useBankAccounts = (enabled: boolean) => useQuery({
  queryKey: ['accounting', 'bank-accounts'],
  queryFn: () => api.get<{ data: BankAccountOption[] }>('/accounting/receipts/bank-accounts'),
  enabled: enabled && hasRoute('GET', '/accounting/receipts/bank-accounts'),
  staleTime: 5 * 60_000,
});

export const bankLabel = (b: BankAccountOption) => `${b.name}${b.account_no_last4 ? ` ·${b.account_no_last4}` : ''}`;
