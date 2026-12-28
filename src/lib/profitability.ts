/**
 * Types of the order profitability answers (API: jm-masala-crm-api src/services/profitability/, routes /orders/:id/profitability and
 * /profitability/*). Every figure is the API's (2-place decimal text in rupees); nothing is worked out on screen. Calls no API itself.
 */
export type CostGroup = 'purchase' | 'processing' | 'quality' | 'logistics' | 'sales' | 'other';
export type CostStatus = 'estimated' | 'committed' | 'actual' | 'approved' | 'paid' | 'cancelled';
export type CostTreatment = 'inventory' | 'direct_order_cost' | 'selling_expense' | 'reimbursable';
export type CostResponsibility = 'seller' | 'buyer' | 'shared';

export interface Levels {
  net_sales: string; cogs: string; gross_profit: string; direct_costs: string; selling_costs: string; contribution: string; overhead: string; other_income: string;
  net_profit: string; total_cost: string; margin_pct: string | null; markup_pct: string | null; gross_margin_pct: string | null; profit_per_kg: string | null; profit_per_mt: string | null;
}

export interface CostLine {
  id: string; category_key: string; category_name: string; group: CostGroup; description: string; vendor: string | null; source: { type: string; id: string; label: string | null } | null;
  quantity: string | null; unit: string | null; unit_rate: string | null; amount: string; currency: 'INR' | 'USD' | 'EUR'; exchange_rate: string; amount_inr: string;
  responsibility: CostResponsibility; seller_share_pct: string | null; seller_amount: string | null; seller_cost_inr: string; treatment: CostTreatment; bucket: string; status: CostStatus;
  recoverable_from_buyer: boolean; recoverable_amount: string; recovered_amount: string; tax_amount: string; itc_eligible: boolean; estimated_inr: string | null;
  expense_date: string | null; due_date: string | null; paid_date: string | null; origin: 'manual' | 'allocation' | 'import'; allocation_id: string | null; note: string | null;
  accepted: { note: string; by: string; at: string } | null; attachments: { id: string; name: string; content_type: string; size: number; uploaded_by: string; uploaded_at: string }[];
  book: string; book_label: string; counts_actual: boolean; counts_committed: boolean; counts_estimated: boolean; editable: boolean; created_by: string; approved_by: string | null;
}

export interface BookLine { journal_id: string; journal_no: string; date: string; kind: string; account_code: string; account_name: string; narration: string | null; bucket: string; category: string; group: CostGroup | 'revenue'; amount: string }
export interface LotRow { lot_id: string; lot_no: string; product: string; kg: string; status: string; cost_rate: string | null; cost_per_kg: string | null; purchase: string | null; charges: string | null; cleaning_loss: string | null; total: string | null }
export interface CompareRow { key: string; name: string; group: string; estimated: string; committed: string; actual: string; variance: string; variance_pct: string | null }
export interface Blocker { key: string; kind: string; message: string; line_id: string | null; accepted: { note: string; by: string; at: string } | null }

export interface OrderProfitT {
  order: { id: string; order_no: string; buyer_id: string; buyer_name: string; type: 'export' | 'domestic'; status: string; pi_no: string | null; currency: string; quote_number: string; net_kg: string | null; dispatched: boolean; has_cogs: boolean; salesperson: string };
  sheet: { status: 'open' | 'closed'; budget: string | null; snapshot_version: number; closed_at: string | null; closed_by: string | null };
  tiles: { basis: 'actual' | 'committed'; sales_value: string; total_cost: string; net_profit: string; margin_pct: string | null };
  columns: { estimated: Levels; committed: Levels; actual: Levels };
  lines: CostLine[];
  books: BookLine[];
  cogs_breakdown: { lots: LotRow[]; total: string | null; note: string };
  buyer_paid: { total: string; lines: CostLine[] };
  recoveries: { recoverable: string; recovered: string; outstanding: string; from_vouchers: string; lines: CostLine[]; books: BookLine[] };
  vouchers: { id: string; no: string; status: string; account_name: string; narration: string | null; share: string; recoverable: string }[];
  comparison: { rows: CompareRow[]; reasons: string[] };
  alerts: { kind: string; message: string }[];
  blockers: Blocker[];
  snapshots: { version: number; kind: 'close' | 'reopen'; note: string | null; by: string; at: string }[];
  settings: { min_margin_pct: string | null; overhead: { method: string; value: string | null } };
  warnings: string[];
}

export interface CostCategory { id: string; key: string; name: string; group: CostGroup; group_label: string; default_treatment: CostTreatment; position: number; active: boolean; system: boolean }

export interface ProfitPreview {
  line: { seller_cost_inr: string; amount_inr: string; bucket: string; book: string; book_label: string; counts_actual: boolean; counts_committed: boolean; counts_estimated: boolean };
  before: Record<'estimated' | 'committed' | 'actual', Levels>;
  after: Record<'estimated' | 'committed' | 'actual', Levels>;
  change: Record<'estimated' | 'committed' | 'actual', string>;
}

export interface ReportTable {
  kind: string; title: string; period: { from: string; to: string }; basis: string;
  columns: { key: string; label: string; type: 'text' | 'money' | 'pct' | 'kg' | 'num' }[];
  rows: Record<string, string | null>[]; totals: Record<string, string | null> | null; notes: string[];
}

export interface ImportCandidate { source: { type: string; id: string; label: string | null }; journal_no: string; date: string; kind: string; narration: string; account: string; account_key: string | null; party: string | null; total: string; free: string }
export interface AllocationOrder { id: string; order_no: string; buyer_name: string; kg: string | null; weight_kg: string | null; value_inr: string | null }

/** The tab of each cost group on the deal page. */
export const GROUP_TAB: Record<CostGroup, 'purchase' | 'processing' | 'quality' | 'logistics' | 'other'> = { purchase: 'purchase', processing: 'processing', quality: 'quality', logistics: 'logistics', sales: 'other', other: 'other' };
