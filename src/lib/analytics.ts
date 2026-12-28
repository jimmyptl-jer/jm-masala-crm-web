/**
 * The Quotations and Proforma Invoices dashboards (owner, 23 Dec 2026): answer types of GET /reports/quotations and GET /reports/pis,
 * the period choices of the Analytics section (this month, last month, this financial year, custom; India dates) and the CSV download
 * (GET /exports/*.csv). Every figure is worked out by the API; nothing here adds money up. In sample-data mode the CSV comes from
 * lib/mock/analytics.ts (a short sample file), since `api.download` only talks to the real API. Used by components/analytics/*.
 */
import { api, ApiError } from './api';
import { LIVE_MODE } from './config';
import { todayIST } from './format';
import { mockCsv } from './mock/analytics';

/** Money per currency and combined in rupees (INR plus USD and EUR at each document's own stored dollar or euro rate; GBP / AED or a missing rate counted as unconverted). */
export interface MoneyJson {
  by_currency: { currency: string; total: string; count: number }[];
  combined_inr: string;
  /** Amounts left out of combined_inr (GBP / AED, or USD / EUR without a stored rate). */
  unconverted: number;
}

export type QuoteDisplay = 'draft' | 'sent' | 'negotiating' | 'revised' | 'accepted' | 'rejected' | 'expired' | 'converted';

export interface QuotationsReport {
  from: string; to: string; owner: string | null; today: string;
  totals: {
    issued: number; value: MoneyJson;
    average: { by_currency: { currency: string; average: string }[]; combined_inr: string | null };
    pending: number; accepted: number; converted: number; won: number; rejected: number; expired: number;
    won_value: MoneyJson;
    conversion_rate: string | null; decided_conversion_rate: string | null;
  };
  by_status: Record<QuoteDisplay, number>;
  products: { product: string; quotes: number; quantity_mt: string | null; other_quantity: { unit: string; quantity: string }[]; value: MoneyJson }[];
  buyers: { buyer_id: string; buyer_name: string; issued: number; won: number; value: MoneyJson; won_value: MoneyJson; conversion_rate: string | null }[];
  salespeople: { name: string; issued: number; won: number; converted: number; rejected: number; pending: number; value: MoneyJson; won_value: MoneyJson; conversion_rate: string | null }[];
  owners: string[];
}

export interface PisReport {
  from: string; to: string; today: string; overdue_days: number;
  counts: { total: number; awaiting_advance: number; partially_paid: number; advance_received: number; processing: number; dispatched: number; completed: number; cancelled: number };
  by_status: Record<string, number>;
  value: MoneyJson; received: MoneyJson; outstanding: MoneyJson;
  overdue: { count: number; advance: { count: number; value: MoneyJson }; balance: { count: number; outstanding: MoneyJson } };
  top_outstanding: { buyer_id: string; buyer_name: string; pis: number; outstanding: MoneyJson }[];
}

export type PeriodKind = 'month' | 'last_month' | 'fy' | 'custom';
export interface Period { from: string; to: string }

const pad = (n: number) => String(n).padStart(2, '0');
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** The dates of a period choice, India time. `custom` keeps the given dates. */
export function periodOf(kind: PeriodKind, custom?: Period): Period {
  const today = todayIST();
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
  if (kind === 'month') return { from: `${y}-${pad(m)}-01`, to: today };
  if (kind === 'last_month') {
    const ly = m === 1 ? y - 1 : y, lm = m === 1 ? 12 : m - 1;
    return { from: `${ly}-${pad(lm)}-01`, to: `${ly}-${pad(lm)}-${pad(lastDay(ly, lm))}` };
  }
  if (kind === 'fy') return { from: `${m >= 4 ? y : y - 1}-04-01`, to: today };
  return custom ?? { from: `${m >= 4 ? y : y - 1}-04-01`, to: today };
}

export const validPeriod = (p: Period) => /^\d{4}-\d{2}-\d{2}$/.test(p.from) && /^\d{4}-\d{2}-\d{2}$/.test(p.to) && p.from <= p.to;

export type CsvKind = 'quotations' | 'pis' | 'payments' | 'buyers';
export const CSV_PATH: Record<CsvKind, string> = { quotations: '/exports/quotations.csv', pis: '/exports/pis.csv', payments: '/exports/payments.csv', buyers: '/exports/buyers.csv' };

/**
 * Saves one CSV export. Live: GET /exports/<kind>.csv with the session token (api.download). Sample data: a short sample file built by
 * the mock. @throws ApiError when the API refuses.
 */
export async function downloadCsv(kind: CsvKind, query: string, filename: string): Promise<void> {
  if (LIVE_MODE) return api.download(`${CSV_PATH[kind]}${query}`, filename);
  const text = mockCsv(kind);
  if (text === null) throw new ApiError(501, 'needs_api', 'Not available in sample data.');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
