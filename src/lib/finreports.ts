/**
 * The accounting reports on the web (part E): the answer types of /accounting/reports/*, /accounting/gst-payments, /accounting/year-end and
 * the download / print helpers. Every amount is the API's 2-place INR text: the web never adds, subtracts or compares amounts (the API does
 * the maths, including totals, the balance check and the GST set-off). Each report route also answers ?format=csv|xlsx (a file) and
 * ?format=html ({ title, html }: the print page, printed by the browser like the other documents, lib/browserPrint.ts).
 */
import { api, qs } from '@/lib/api';
import { printHtml } from '@/lib/browserPrint';

export type Q = Record<string, string | number | boolean | undefined | null>;

/** Saves the CSV or Excel file of a report. @throws ApiError. */
export async function downloadReport(path: string, q: Q, format: 'csv' | 'xlsx', filename: string, sheet?: string): Promise<void> {
  await api.download(`${path}${qs({ ...q, format, sheet })}`, `${filename}.${format}`);
}

/** Opens the browser's print dialog on the report's print page (plain A4, or on the letterhead). @throws ApiError. */
export async function printReport(path: string, q: Q, variant: 'plain' | 'colour' = 'plain'): Promise<void> {
  const page = await api.get<{ title: string; html: string }>(`${path}${qs({ ...q, format: 'html', variant })}`);
  await printHtml(page.html, page.title);
}

export interface FinanceDashboard {
  as_of: string; fy: string; fy_start: string;
  tiles: { cash_bank: string; receivables: string; payables: string; inventory: string; gst_payable: string; net_profit_fy: string };
  months: { month: string; revenue: string; expenses: string; profit: string }[];
  debtors: { party_id: string; party_name: string; receivable: string; advance: string; net: string }[];
  has_journals: boolean;
}

export interface PnlRow { account_id: string; code: string; name: string; market: 'domestic' | 'export' | null; amount: string; previous: string | null }
export interface PnlReport {
  from: string; to: string; compare: { from: string; to: string; kind: string } | null;
  sections: { key: string; label: string; rows: PnlRow[]; total: string; previous: string | null }[];
  revenue: { domestic: string; export: string; total: string; previous: { domestic: string; export: string; total: string } | null };
  gross_profit: string; net_profit: string;
  summary: { key: string; label: string; amount: string; previous: string | null; strong: boolean }[];
}

export interface BsGroup { group: string; label: string; rows: { account_id: string; code: string; name: string; amount: string }[]; total: string }
export interface BalanceSheet {
  as_of: string; fy: string;
  assets: { groups: BsGroup[]; total: string }; liabilities: { groups: BsGroup[]; total: string };
  equity: { rows: { key: string; label: string; amount: string }[]; total: string };
  liabilities_and_equity: string; balanced: boolean; difference: string;
}

export interface CfRow { key: string; label: string; amount: string }
export interface CashFlow {
  from: string; to: string; net_profit: string;
  operating: { adjustments: CfRow[]; working_capital: CfRow[]; total: string };
  investing: { rows: CfRow[]; total: string }; financing: { rows: CfRow[]; total: string }; other: { rows: CfRow[]; total: string };
  net_change: string; opening_cash: string; closing_cash: string; cash_change: string; reconciled: boolean; difference: string;
}

export interface RateBucket { rate: string; taxable: string; igst: string; cgst: string; sgst: string }
export interface GstDoc {
  journal_id: string; journal_no: string; date: string; doc: 'invoice' | 'credit_note' | 'debit_note'; side: 'outward' | 'inward'; market: 'domestic' | 'export';
  number: string; party_id: string | null; party_name: string; gstin: string | null; place_of_supply: string; inter_state: boolean;
  taxable: string; igst: string; cgst: string; sgst: string; total: string; rates: RateBucket[]; order_id: string | null;
  export: { type: 'WPAY' | 'WOPAY'; shipping_bill_no: string | null; shipping_bill_date: string | null; port_code: string | null } | null;
}
export interface Register { from: string; to: string; side: 'outward' | 'inward'; rows: GstDoc[]; totals: { taxable: string; igst: string; cgst: string; sgst: string; total: string; count: number } }
export interface HsnRow { hsn: string; description: string; uqc: string; quantity: string; value: string; taxable: string; igst: string; cgst: string; sgst: string }
export interface Gstr1 {
  month: string; from: string; to: string; b2b: GstDoc[]; b2cl: GstDoc[]; exp: GstDoc[]; cdnr: GstDoc[]; cdnur: GstDoc[];
  b2cs: { place_of_supply: string; rate: string; taxable: string; igst: string; cgst: string; sgst: string }[]; hsn: HsnRow[]; notes: string[];
}
export type Head = 'igst' | 'cgst' | 'sgst';
export interface Gstr3b {
  month: string; from: string; to: string;
  outward_taxable: { taxable: string; igst: string; cgst: string; sgst: string }; zero_rated: { taxable: string; igst: string }; nil_exempt: { taxable: string };
  itc: { igst: string; cgst: string; sgst: string; total: string };
  set_off: { liability: Record<Head, string>; credit: Record<Head, string>; used: Record<Head, Record<Head, string>>; cash: Record<Head, string>; cash_total: string; carry_forward: Record<Head, string> };
  payment: { journal_id: string; journal_no: string; date: string; cash: string } | null;
  verify_note: string;
}
export interface GstPayments { rows: { journal_id: string; journal_no: string; month: string | null; date: string; total: string; reference: string | null; reversed: boolean }[]; bank_accounts: { id: string; code: string; name: string }[] }

export interface TdsReport {
  from: string; to: string;
  rows: { side: 'payable' | 'receivable'; section: string; party_id: string | null; party_name: string; entries: number; taxable: string; tds: string }[];
  by_section: { side: 'payable' | 'receivable'; section: string; taxable: string; tds: string }[];
  balances: { code: string; name: string; side: 'payable' | 'receivable'; closing: string }[];
}
export interface FxReport {
  from: string; to: string; totals: { gain: string; loss: string; net: string };
  rows: { order_id: string | null; order_no: string | null; invoice_no: string | null; party_id: string | null; party_name: string; gain: string; loss: string; net: string; journals: string[]; last_date: string }[];
}
export interface YearEnd {
  fy: string; start: string; end: string; months: { month: string; locked: boolean }[]; all_locked: boolean;
  lines: { account_id: string; code: string; name: string; debit: string; credit: string }[]; profit: string;
  closed: { journal_id: string; journal_no: string; date: string } | null; can_close: boolean; reason: string;
}

/** Distinct parties of report rows, for a filter list (names only; nothing is added up). */
export function partiesOf(rows: { party_id: string | null; party_name: string }[]): { id: string; name: string }[] {
  const seen = new Map<string, string>();
  for (const r of rows) if (r.party_id && !seen.has(r.party_id)) seen.set(r.party_id, r.party_name || r.party_id);
  return [...seen].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
}

/** True when an amount text is negative (for the colour of a figure only). */
export const isNeg = (v: string | null | undefined) => !!v && v.startsWith('-');
