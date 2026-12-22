/**
 * Answers of the report endpoints (API routes/report.routes.ts). Kept here until they move to lib/types.ts. Money is decimal text from the
 * API, per currency; percentages are text with one decimal or null.
 */
export interface Period { from: string; to: string }
export interface CurrencyTotal { currency: string; total: string; count: number }
export type SalesGroup = 'month' | 'product' | 'buyer';
export interface SalesRow { key: string; label: string; currency: string; pis: number; value_ex_gst: string; gst: string | null; total: string | null; quantity?: { unit: string; quantity: string }[] }
export interface SalesReport extends Period { group: SalesGroup; rows: SalesRow[]; totals: { currency: string; pis: number; value_ex_gst: string; gst: string; total: string }[] }
export interface ConversionReport extends Period {
  inquiries: { received: number; quoted: number; won: number; ordered: number; inquiry_to_order_rate: string | null };
  quotes: { issued: number; open: number; expired: number; won: number; lost: number; won_rate: string | null; conversion_rate: string | null; by_currency: { currency: string; quoted: string; won: string }[] };
  products: { product: string; inquiries: number; won: number; win_rate: string | null }[];
}
export interface PaymentSpeedReport extends Period {
  by_type: { type: 'domestic' | 'export'; pis: number; avg_days: string | null }[];
  buyers: { buyer_id: string; buyer_name: string; pis: number; avg_days: string | null }[];
}
export interface LeadCostReport extends Period {
  channels: { channel: string; leads: number; lead_cost: string; orders: number; cost_per_order: string | null }[];
  totals: { leads: number; lead_cost: string; orders: number; cost_per_order: string | null };
}
export type DealStage = 'new_lead' | 'quote_sent' | 'pi_sent' | 'paid' | 'dispatched' | 'lost';
export interface Pipeline {
  today: string;
  stages: { stage: DealStage; count: number; value: CurrencyTotal[] }[];
  awaiting_pi: { count: number; value: CurrencyTotal[] };
  won_rate: { days: number; won: number; lost: number; rate: string | null };
}
export interface BuyerPaymentStats { buyer_id: string; paid: CurrencyTotal[]; balance: CurrencyTotal[]; avg_days_to_pay: string | null; pis_paid: number }
