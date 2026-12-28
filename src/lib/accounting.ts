/**
 * The books' foundation on the web (accounting part A): the answer types of /accounting (chart of accounts, journals, reports, periods,
 * checks), the shared queries (react-query keys under ['accounting', ...]) and display helpers. Every amount is the API's 2-place INR text;
 * the web never adds or compares amounts (the API does the maths, including the journal form's live balance).
 */
import { useQuery } from '@tanstack/react-query';
import { api, qs } from '@/lib/api';
import { hasRoute } from '@/lib/config';
import { money } from '@/lib/format';

export type AccountType = 'asset' | 'liability' | 'equity' | 'income' | 'expense';
export interface BankDetails { bank_name: string; account_no: string; ifsc: string | null; branch: string | null; currency: 'INR' | 'USD' | 'EUR' }
export interface Account {
  id: string; code: string; name: string; type: AccountType; group: string; system_key: string | null; parent_code: string | null;
  bank: BankDetails | null; locked: boolean; active: boolean;
}
export interface AccountRow extends Account { debit: string; credit: string; balance_dr: string; balance_cr: string }
export interface LineParty { kind: 'buyer' | 'supplier' | 'partner' | 'employee'; id: string; name: string }
export interface JournalLine {
  account_id: string; account_code: string; account_name: string; debit: string; credit: string;
  fx: { currency: string; amount: string; rate: string } | null; party: LineParty | null; order_id: string | null;
  tax: { kind: string; rate: string; taxable: string; section?: string | null } | null; narration: string | null;
}
export interface Person { id: string; name: string }
export interface Journal {
  id: string; no: string; date: string; kind: string; source: { kind: string; id: string; label: string | null } | null; source_key: string | null;
  narration: string; lines: JournalLine[]; total: string; state: 'posted' | 'pending' | 'rejected'; reversed_by: string | null; reversal_of: string | null;
  created_by: Person | null; approved_by: Person | null; rejected: { by: Person; at: string; reason: string } | null; created_at: string;
  you_may_approve?: boolean;
}
export interface Paged<T> { data: T[]; total: number; page: number; limit: number }
export interface BalanceCheck { debit: string; credit: string; difference: string; heavier: 'debit' | 'credit' | null; balanced: boolean; problems: Record<string, string> }

/** The two columns of a balance: the non-zero one with its side, e.g. '₹1,200.00 Dr'; '—' when both are zero. */
export function drCr(dr: string, cr: string): string {
  if (dr !== '0.00') return `${inr(dr)} Dr`;
  if (cr !== '0.00') return `${inr(cr)} Cr`;
  return '—';
}
/** INR with 2 decimals and Indian grouping (the books keep paise): '₹8,43,150.40'. A zero amount in a Dr / Cr column shows as blank. */
export const inr = (v: string | null | undefined): string => (v ? `₹${money(v, 'INR', { symbol: false })}` : '—');
export const inrCell = (v: string | null | undefined): string => (!v || v === '0.00' ? '' : inr(v));

/** The chart of accounts with balances on `date` (default today). */
export const useAccounts = (date?: string, opts: { enabled?: boolean } = {}) => useQuery({
  queryKey: ['accounting', 'accounts', date ?? 'today'],
  queryFn: () => api.get<{ date: string; data: AccountRow[] }>(`/accounting/accounts${qs({ date })}`),
  enabled: (opts.enabled ?? true) && hasRoute('GET', '/accounting/accounts'),
  staleTime: 30_000,
});

/** Labels for an account picker: '1100 Accounts Receivable (Debtors)'. */
export const accountLabel = (a: Pick<Account, 'code' | 'name'>) => `${a.code} ${a.name}`;
