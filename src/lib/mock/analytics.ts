/**
 * Sample-data answers for the Quotations and PI dashboards (GET /reports/quotations, GET /reports/pis) and a sample CSV for the exports.
 * EVERYTHING HERE IS INVENTED. The quotation figures are typed in by hand to match the sample quotes in data.ts (no money maths here:
 * the sample quotes carry no dollar rate, so the combined rupee figure is the one INR quote and the five USD quotes are "unconverted").
 * There are no sample orders, so the PI dashboard answers with zeros and no money (the same as GET /orders answering an empty list).
 * Called from lib/mock/index.ts (`mockAnalytics`) and lib/analytics.ts (`mockCsv`).
 */
import type { CsvKind, MoneyJson, PisReport, QuotationsReport } from '../analytics';
import { BUYERS, PRODUCTS } from './data';

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const usd = (total: string, count: number): MoneyJson => ({ by_currency: [{ currency: 'USD', total, count }], combined_inr: '0.00', unconverted: count });
const inr = (total: string, count: number): MoneyJson => ({ by_currency: [{ currency: 'INR', total, count }], combined_inr: total, unconverted: 0 });
const none = (): MoneyJson => ({ by_currency: [], combined_inr: '0.00', unconverted: 0 });
const productName = (id: string) => PRODUCTS.find((p) => p.id === id)?.name ?? id;
const buyerName = (id: string) => BUYERS.find((b) => b.id === id)?.company_name ?? id;

function quotations(from: string, to: string, owner: string | null): QuotationsReport {
  const empty = owner !== null && owner !== 'Demo User';
  const all: MoneyJson = { by_currency: [{ currency: 'INR', total: '556500.00', count: 1 }, { currency: 'USD', total: '175150.00', count: 5 }], combined_inr: '556500.00', unconverted: 5 };
  if (empty) {
    return {
      from, to, owner, today: today(),
      totals: { issued: 0, value: none(), average: { by_currency: [], combined_inr: null }, pending: 0, accepted: 0, converted: 0, won: 0, rejected: 0, expired: 0, won_value: none(), conversion_rate: null, decided_conversion_rate: null },
      by_status: { draft: 0, sent: 0, negotiating: 0, revised: 0, accepted: 0, rejected: 0, expired: 0, converted: 0 },
      products: [], buyers: [], salespeople: [], owners: ['Demo User'],
    };
  }
  return {
    from, to, owner, today: today(),
    totals: {
      issued: 6, value: all,
      average: { by_currency: [{ currency: 'INR', average: '556500.00' }, { currency: 'USD', average: '35030.00' }], combined_inr: '556500.00' },
      pending: 3, accepted: 1, converted: 0, won: 1, rejected: 1, expired: 1, won_value: usd('34200.00', 1),
      conversion_rate: '16.7', decided_conversion_rate: '50.0',
    },
    by_status: { draft: 0, sent: 2, negotiating: 1, revised: 0, accepted: 1, rejected: 1, expired: 1, converted: 0 },
    products: [
      { product: productName('p2'), quotes: 1, quantity_mt: '25', other_quantity: [], value: usd('28750.00', 1) },
      { product: productName('p1'), quotes: 2, quantity_mt: '22', other_quantity: [], value: { by_currency: [{ currency: 'INR', total: '530000.00', count: 1 }, { currency: 'USD', total: '57000.00', count: 1 }], combined_inr: '530000.00', unconverted: 1 } },
      { product: productName('p3'), quotes: 1, quantity_mt: '18', other_quantity: [], value: usd('34200.00', 1) },
      { product: productName('p4'), quotes: 2, quantity_mt: '18', other_quantity: [], value: usd('29700.00', 2) },
      { product: productName('p5'), quotes: 1, quantity_mt: '15', other_quantity: [], value: usd('25500.00', 1) },
    ],
    buyers: [
      { buyer_id: 'b5', buyer_name: buyerName('b5'), issued: 1, won: 0, value: inr('556500.00', 1), won_value: none(), conversion_rate: '0.0' },
      { buyer_id: 'b1', buyer_name: buyerName('b1'), issued: 1, won: 0, value: usd('57000.00', 1), won_value: none(), conversion_rate: '0.0' },
      { buyer_id: 'b3', buyer_name: buyerName('b3'), issued: 2, won: 1, value: usd('47400.00', 2), won_value: usd('34200.00', 1), conversion_rate: '50.0' },
      { buyer_id: 'b2', buyer_name: buyerName('b2'), issued: 1, won: 0, value: usd('45250.00', 1), won_value: none(), conversion_rate: '0.0' },
      { buyer_id: 'b4', buyer_name: buyerName('b4'), issued: 1, won: 0, value: usd('25500.00', 1), won_value: none(), conversion_rate: '0.0' },
    ],
    salespeople: [{ name: 'Demo User', issued: 6, won: 1, converted: 0, rejected: 1, pending: 3, value: all, won_value: usd('34200.00', 1), conversion_rate: '16.7' }],
    owners: ['Demo User'],
  };
}

function pis(from: string, to: string): PisReport {
  return {
    from, to, today: today(), overdue_days: 15,
    counts: { total: 0, awaiting_advance: 0, partially_paid: 0, advance_received: 0, processing: 0, dispatched: 0, completed: 0, cancelled: 0 },
    by_status: {}, value: none(), received: none(), outstanding: none(),
    overdue: { count: 0, advance: { count: 0, value: none() }, balance: { count: 0, outstanding: none() } },
    top_outstanding: [],
  };
}

/** The answer for a dashboard route, or undefined when the path is not one of them. */
export function mockAnalytics(method: string, path: string, params: URLSearchParams): unknown {
  if (method !== 'GET') return undefined;
  const fy = (() => { const t = today(); const y = Number(t.slice(0, 4)); return `${Number(t.slice(5, 7)) >= 4 ? y : y - 1}-04-01`; })();
  const from = params.get('from') || fy, to = params.get('to') || today();
  if (path === '/reports/quotations') return quotations(from, to, params.get('owner') || null);
  if (path === '/reports/pis') return pis(from, to);
  return undefined;
}

/** A short sample CSV (with the byte order mark, like the API's) for one export. */
export function mockCsv(kind: CsvKind): string | null {
  const rows: Record<CsvKind, string[]> = {
    quotations: ['Quotation no.,First issued,Revision,Buyer,Salesperson,Type,Products,Quantity (MT),Currency,Value,USD to INR rate,Value in INR,Status,Valid until,PI no.', `Q-0001,${today()},R0,Sample buyer,Demo User,Export,Sample product,20,USD,57000.00,,,Sent,,`],
    pis: ['PI no.,PI date,Order no.,Quotation no.,Buyer,Type,Products,Currency,Value,USD to INR rate,Value in INR,Received,Outstanding,Status,Valid until,Dispatched on,Overdue'],
    payments: ['Payment date,PI no.,Order no.,Buyer,Kind,Mode,Currency,Amount,Amount in INR,Status,Bank reference (UTR),Bank,Receipt no.,Recorded by,Confirmed by'],
    buyers: ['Buyer code,Company,Contact,E-mail,Phone,Country,State,City,Type,Stage,Channel,First inquiry,Quotations issued,Quotations won,PIs', ...BUYERS.slice(0, 3).map((b) => `${b.buyer_code ?? ''},"${b.company_name.replace(/"/g, '""')}",,,,,,,${b.type === 'export' ? 'Export' : 'Domestic'},,,,0,0,0`)],
  };
  return `\uFEFF${rows[kind].join('\r\n')}\r\n`;
}
