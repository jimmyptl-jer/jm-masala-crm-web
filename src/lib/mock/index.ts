/**
 * Mock API used while the real API is paused (see docs/ARCHITECTURE.md). `mockRequest` answers the same
 * paths lib/api.ts used to send over HTTP, from sample data held in memory (reload the page to reset it).
 * Covers what the routed screens need: Quotes (list, detail, status, follow-up, notes, delete) and Buyers
 * (list, summary, detail, create, edit), plus products, settings and the user. Everything else answers
 * 501 'needs_api', which the screens show as an error message. No money maths happens here: totals in the
 * sample data are fixed, and POST /quotes/calculate returns zeros with a warning.
 */
import { ApiError } from '../api';
import type {
  Buyer, BuyerDetail, BuyerSummary, CalcResult, Currency, Dashboard, FxRate, Inquiry, InquiryDetail, Product, QuoteDetail, QuoteDisplayStatus, QuoteListRow, Stage,
  StoredPdf,
} from '../types';
import { PARTNERS } from './partners';
import { CALC_DEFAULTS, CALC_ROWS, PRICE_SHEETS } from './priceCalculator';
import type { CalcLineInput, CalcLineOut, PriceSheet } from '../priceCalculator';
import { SAMPLES } from './samples';
import type { Sample } from '../samples';
import { BUYERS, INQUIRIES, ME, PRODUCTS, QUOTES, SETTINGS, TEAM, USERS } from './data';
import { mockAnalytics } from './analytics';

/** Today's dollar and euro rates in the sample data; nobody has set them until the first PUT /fx-rate. */
const MOCK_FX: FxRate = { rate: null, rate_date: null, updated_by_name: null, updated_at: null, is_today: false };
const MOCK_FX_EUR: FxRate = { rate: null, rate_date: null, updated_by_name: null, updated_at: null, is_today: false };

/** Contacts logged on buyers during this session (the mock keeps them in memory only). */
const BUYER_ACTIVITIES = new Map<string, BuyerDetail['activities']>();

const STAGES: Stage[] = ['new_lead', 'contacted', 'qualified', 'requirements_received', 'quotation_sent', 'sample_requested',
  'sample_payment_pending', 'sample_dispatched', 'sample_approved', 'negotiation', 'po_received', 'won', 'lost'];

type PartnerDetailActivity = (typeof PARTNERS)[number]['activities'][number];
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const notFound = () => new ApiError(404, 'not_found', 'Not found (sample data)');
const needsApi = (m: string, p: string) => new ApiError(501, 'needs_api', `Not available yet: ${m} ${p.split('?')[0]} needs the API, which is paused.`);

let nextId = 100;
const newId = (prefix: string) => `${prefix}${nextId++}`;

/** The status as shown, the API's rule (quote-status.ts `displayStatus`); sample data has no orders, so never Converted to PI. */
function displayOf(q: QuoteDetail): QuoteDisplayStatus {
  const s = q.status === 'sent' && q.valid_until !== null && q.valid_until < today() ? 'expired' : q.status;
  if (s === 'draft') return 'draft';
  if (s === 'won') return 'accepted';
  if (s === 'lost') return 'rejected';
  if (s === 'expired') return 'expired';
  if ((q.current_revision ?? 0) > 0) return 'revised';
  return s === 'negotiating' ? 'under_negotiation' : 'sent';
}

function listRow(q: QuoteDetail): QuoteListRow {
  const rev = q.revisions[q.revisions.length - 1]!;
  return {
    id: q.id, quote_no: q.quote_no, number: q.number, type: q.type, status: q.status, display_status: displayOf(q), next_followup: q.next_followup,
    valid_until: q.valid_until, current_revision: q.current_revision, latest_revision: rev.revision, latest_state: rev.state,
    grand_total: q.grand_total, currency: q.currency, buyer_id: q.buyer_id, buyer_name: q.buyer.company_name,
    products: rev.lines.map((l) => l.product.name).join(', ') || null, activity_at: q.activities[0]?.happened_at ?? rev.issued_at ?? new Date().toISOString(),
    created_at: rev.issued_at ?? new Date().toISOString(),
  };
}

/**
 * GET /documents on the sample data: the first two sample quotations as stored PDFs (the first one twice: its current file and the one
 * it replaced), filtered like the API (kind, q on number or buyer, all=true for replaced files), newest first, paged by limit / offset.
 */
function storedPdfs(params: URLSearchParams): { data: StoredPdf[]; total: number } {
  const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
  const row = (id: string, q: QuoteDetail, version: number, current: boolean, bytes: number, h: number): StoredPdf => ({
    id, kind: 'quote', number: q.quote_no ?? q.number ?? id, revision: null, version, current, buyer_id: q.buyer_id, buyer_name: q.buyer.company_name,
    quote_id: q.id, order_id: null, bytes, made_at: hoursAgo(h),
  });
  const [a, b] = QUOTES;
  const rows = [
    ...(a ? [row('sp1', a, 2, true, 186_420, 3), row('sp0', a, 1, false, 184_904, 50)] : []),
    ...(b ? [row('sp2', b, 1, true, 201_377, 26)] : []),
  ];
  const kind = params.get('kind');
  const q = (params.get('q') ?? '').trim().toLowerCase();
  const all = params.get('all') === 'true';
  const hit = rows
    .filter((r) => (all || r.current) && (!kind || r.kind === kind) && (!q || r.number.toLowerCase().includes(q) || (r.buyer_name ?? '').toLowerCase().includes(q)))
    .sort((x, y) => y.made_at.localeCompare(x.made_at));
  const offset = Number(params.get('offset') ?? 0) || 0;
  const limit = Number(params.get('limit') ?? 50) || 50;
  return { data: hit.slice(offset, offset + limit), total: hit.length };
}

function summary(): BuyerSummary {
  const live = BUYERS.filter((b) => !b.archived);
  const stages = Object.fromEntries(STAGES.map((s) => [s, live.filter((b) => b.stage === s).length])) as Record<Stage, number>;
  return {
    totals: {
      leads: live.length, qualified: live.filter((b) => b.qualified).length, customers: live.filter((b) => b.stage === 'won').length,
      lost: live.filter((b) => b.stage === 'lost').length, open_quotations: QUOTES.filter((q) => q.status === 'sent' || q.status === 'negotiating').length,
      conversion_rate: null, followups_due: live.filter((b) => b.next_followup && b.next_followup <= today()).length,
      no_next_action: live.filter((b) => !b.next_followup).length,
    },
    stages, channels: [],
  };
}

function dashboard(): Dashboard {
  const day = today();
  const dayOffset = (date: string) => Math.floor((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000);
  const open = QUOTES.filter((q): q is QuoteDetail & { grand_total: string; currency: Currency } =>
    (q.status === 'sent' || q.status === 'negotiating') && q.grand_total !== null && q.currency !== null,
  );
  const due = open.filter((q) => q.next_followup && q.next_followup <= day).map((q) => ({
    id: q.id, number: q.number ?? 'Draft', status: q.status, display_status: displayOf(q), next_followup: q.next_followup!, grand_total: q.grand_total,
    currency: q.currency, buyer_id: q.buyer_id, buyer_name: q.buyer.company_name, buyer_phone: q.buyer.phone,
    buyer_whatsapp: q.buyer.whatsapp, days_since_sent: Math.max(0, dayOffset(q.revisions[q.revisions.length - 1]?.issued_at?.slice(0, 10) ?? day)),
    days_overdue: Math.max(0, dayOffset(q.next_followup!)), last_kind: q.activities[0]?.kind ?? null,
    last_body: q.activities[0]?.body ?? null, last_at: q.activities[0]?.happened_at ?? null,
  }));
  const expiring = open.filter((q) => q.valid_until && q.valid_until >= day && q.valid_until <= new Date(Date.parse(`${day}T00:00:00Z`) + 3 * 86_400_000).toISOString().slice(0, 10)).map((q) => ({
    id: q.id, number: q.number ?? 'Draft', status: q.status, display_status: displayOf(q), valid_until: q.valid_until!, grand_total: q.grand_total,
    currency: q.currency, buyer_id: q.buyer_id, buyer_name: q.buyer.company_name, days_left: Math.max(0, -dayOffset(q.valid_until!)),
  }));
  const month = day.slice(0, 7);
  const inMonth = (q: QuoteDetail) => (q.revisions[q.revisions.length - 1]?.issued_at ?? '').slice(0, 7) === month;
  return {
    today: day, due, expiring,
    counts: {
      drafts: QUOTES.filter((q) => q.status === 'draft').length,
      awaiting_reply: QUOTES.filter((q) => q.status === 'sent').length,
      negotiating: QUOTES.filter((q) => q.status === 'negotiating').length,
      won_this_month: QUOTES.filter((q) => q.status === 'won' && inMonth(q)).length,
      lost_this_month: QUOTES.filter((q) => q.status === 'lost' && inMonth(q)).length,
    },
  };
}

function calc(): CalcResult {
  return {
    lines: [], subtotal: '0.00', discount: '0.00', freight: '0.00', insurance: '0.00', gst_total: '0.00', cgst_total: '0.00', sgst_total: '0.00', igst_total: '0.00', round_off: '0.00',
    grand_total: '0.00', amount_words: '', equivalent: null, tax_mode: 'none', margin: { total: null, pct: null, complete: false }, type: 'export',
    currency: 'USD', warnings: ['Totals are not calculated while the API is paused.'],
  };
}

/** Answers one request. Same signature idea as the old fetch wrapper: method, path with query string, body. */
export async function mockRequest<T>(method: string, fullPath: string, body?: unknown): Promise<T> {
  const [path = '', query = ''] = fullPath.split('?');
  const params = new URLSearchParams(query);
  const b = (body ?? {}) as Record<string, unknown>;
  const seg = path.split('/').filter(Boolean);
  const out = (v: unknown) => clone(v) as T;

  // ---- who am I / settings / lookups ----
  if (method === 'GET' && path === '/me') return out(ME);
  // sample data: any e-mail and password sign in as the sample administrator
  if (method === 'POST' && path === '/auth/login') return out({ token: 'sample-session', expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString(), user: ME });
  if (method === 'POST' && (path === '/auth/logout' || path === '/auth/reset' || path === '/auth/password')) return undefined as T;
  if (method === 'POST' && path === '/auth/forgot') return out({ status: 'sent' });
  if (method === 'POST' && path === '/signup') return out({ status: 'pending' });
  if (method === 'GET' && path === '/users') return out({ data: USERS });
  if (method === 'GET' && path === '/team') return out({ data: TEAM });
  if (method === 'GET' && path === '/settings') return out(SETTINGS);
  if (method === 'GET' && path === '/send-channels') return out({ email: false, whatsapp: false });
  // today's dollar and euro rates: kept in memory like the rest of the sample data (the real API stores them)
  if (path === '/fx-rate') {
    if (method === 'PUT') {
      const eur = b.currency === 'EUR';
      const rate = Number(b.rate);
      if (!Number.isFinite(rate) || rate <= 0) throw new ApiError(400, 'validation_error', 'Please check the highlighted fields.', { rate: eur ? 'Enter the rupees for one euro, for example 90.15.' : 'Enter the rupees for one dollar, for example 83.45.' });
      const fx = eur ? MOCK_FX_EUR : MOCK_FX;
      fx.rate = rate.toFixed(4); fx.rate_date = today(); fx.updated_by_name = ME.full_name; fx.updated_at = new Date().toISOString(); fx.is_today = true;
    }
    return out({ ...MOCK_FX, eur: { ...MOCK_FX_EUR } });
  }
  // converting figures needs the real API (sample data never makes up money); a missing rate is still reported as the API does
  if (method === 'POST' && path === '/fx-rate/convert') {
    const pair = [String(b.from), String(b.to)];
    const needUsd = pair.includes('USD') && !MOCK_FX.rate;
    const needEur = pair.includes('EUR') && !MOCK_FX_EUR.rate;
    if (needUsd || needEur) throw new ApiError(409, 'no_fx_rate', `No ${needEur && !needUsd ? 'euro' : 'dollar'} rate is saved. An administrator sets it on the dashboard.`);
    throw new ApiError(501, 'needs_api', 'Converting the figures needs the real API.');
  }
  if (method === 'GET' && path === '/dashboard') return out(dashboard());
  // the Quotations / PI dashboards (sample figures typed in, see mock/analytics.ts)
  const analytics = mockAnalytics(method, path, params);
  if (analytics !== undefined) return out(analytics);
  // payments, the audit log and backups need the real API: sample data answers with empty lists, never made-up money
  if (method === 'GET' && path === '/lots') return out({ data: [], totals: { stock_kg: '0.000', lots: 0, reserved_kg: '0.000', orders: 0, lab_missing: 0, loss_pct_month: null } });
  if (method === 'GET' && /^\/orders\/[^/]+\/lots$/.test(path)) return out({ allocations: [], candidates: [] });
  if (method === 'GET' && path === '/dispatch') return out({ ready: [], done: [] });
  // orders and Proforma Invoices (Deals, /pis): no sample orders, so an empty list rather than made-up PI numbers and money
  if (method === 'GET' && path === '/orders') return out({ data: [], total: 0 });
  if (method === 'GET' && path === '/payments/outstanding') return out({ today: today(), data: [], totals: {}, to_confirm: 0 });
  if (method === 'GET' && path.startsWith('/audit/events')) return out({ data: [] });
  if (method === 'GET' && path.startsWith('/audit')) return out({ data: [], next_before: null });
  // the Documents page: a few stored quotation PDFs (sizes and times made up, no money); the files themselves need the real API
  if (method === 'GET' && path === '/documents') return out(storedPdfs(params));
  if (method === 'GET' && path === '/backups/status') return out({ enabled: false, last_run_at: null, last_error: null, documents: null });

  // ---- daily rates: new per-kg rates for several grades (the real API also writes the history) ----
  if (seg[0] === 'daily-rates' && method === 'PUT') {
    const changed: Product[] = [];
    for (const r of ((b as { rates?: { id: string; ref_rate_usd: string | null; ref_rate_inr: string | null }[] }).rates ?? [])) {
      const x = PRODUCTS.find((y) => y.id === r.id);
      if (!x || x.archived) continue;
      const fix = (v: string | null) => (v ? Number(v).toFixed(2) : null);
      Object.assign(x, { ref_rate_usd: fix(r.ref_rate_usd), ref_rate_inr: fix(r.ref_rate_inr), rate_date: today(), updated_at: new Date().toISOString() });
      changed.push(x);
    }
    return out({ data: changed, skipped: [] });
  }

  // ---- products ----
  if (seg[0] === 'products') {
    if (method === 'GET' && seg.length === 1) {
      const q = (params.get('q') ?? '').toLowerCase();
      const archived = params.get('archived') ?? 'false';
      return out({ data: PRODUCTS.filter((p) => (archived === 'all' || p.archived === (archived === 'true')) && (!q || p.name.toLowerCase().includes(q) || (p.grade ?? '').toLowerCase().includes(q))) });
    }
    if (method === 'GET' && seg[2] === 'rate-history') {
      const x = PRODUCTS.find((y) => y.id === seg[1]);
      if (!x) throw notFound();
      return out({ data: x.rate_date ? [{ date: x.rate_date, ref_rate_usd: x.ref_rate_usd, ref_rate_inr: x.ref_rate_inr, set_by_name: ME.full_name, set_at: new Date().toISOString() }] : [] });
    }
    if (method === 'DELETE' && seg.length === 2) {
      const i = PRODUCTS.findIndex((x) => x.id === seg[1]);
      if (i < 0) throw notFound();
      if (params.get('permanent') === '1') { PRODUCTS.splice(i, 1); return out({ deleted: true, product: null }); }
      PRODUCTS[i]!.archived = true;
      return out(PRODUCTS[i]);
    }
    if (method === 'GET' && seg[2] === 'price-hints') return out({ currency: params.get('currency') ?? 'USD', last_to_buyer: null, last_to_anyone: null, reference: null });
    if (method === 'POST' && seg.length === 1) {
      const p = { ...(b as unknown as Product), id: newId('p'), archived: false, updated_at: new Date().toISOString() } as Product;
      PRODUCTS.push(p);
      return out(p);
    }
    if (method === 'PATCH' && seg.length === 2) {
      const p = PRODUCTS.find((x) => x.id === seg[1]);
      if (!p) throw notFound();
      Object.assign(p, b, { updated_at: new Date().toISOString() });
      return out(p);
    }
  }

  // ---- price calculator (sample data: the API's own answers for the sheet's starting columns; the mock does no money maths) ----
  if (seg[0] === 'price-calculator') {
    type MockLine = CalcLineInput;
    const answer = (lines: MockLine[]): CalcLineOut[] => {
      const rows = lines.map((l) => (l.expenses_override ? undefined : CALC_ROWS.find((r) => r.export_point === l.export_point && Number(r.spot_rate) === Number(l.spot_rate) && Number(r.fx_rate) === Number(l.fx_rate))));
      if (rows.some((r) => !r)) throw new ApiError(501, 'needs_api', 'Sample data only has the sheet\'s starting figures. Changing a figure needs the real API.');
      return rows as CalcLineOut[];
    };
    if (method === 'GET' && seg[1] === 'defaults') return out(CALC_DEFAULTS);
    if (method === 'POST' && seg.length === 1) return out({ lines: answer((b as { lines?: MockLine[] }).lines ?? []) });
    if (seg[1] === 'sheets') {
      const find = () => { const x = PRICE_SHEETS.find((y) => y.id === seg[2]); if (!x) throw notFound(); return x; };
      const build = (id: string): PriceSheet => {
        const body = b as { sheet_date: string; name: string | null; assumptions?: object; export_points?: object; lines: MockLine[] };
        return { id, sheet_date: body.sheet_date, name: body.name ?? null, assumptions: { ...CALC_DEFAULTS.assumptions, ...body.assumptions }, export_points: { ...CALC_DEFAULTS.export_points, ...body.export_points },
          lines: body.lines, results: answer(body.lines), saved_by_name: ME.full_name, archived: false, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
      };
      if (method === 'GET' && seg.length === 2) {
        const all = params.get('archived') === 'true';
        return out({ data: PRICE_SHEETS.filter((x) => all || !x.archived).sort((a, c) => c.sheet_date.localeCompare(a.sheet_date)).map((x) => ({ id: x.id, sheet_date: x.sheet_date, name: x.name, line_count: x.lines.length, saved_by_name: x.saved_by_name, archived: x.archived, updated_at: x.updated_at })) });
      }
      if (method === 'GET' && seg.length === 3) return out(find());
      if (method === 'POST' && seg.length === 2) { const made = build(newId('ps')); PRICE_SHEETS.push(made); return out(made); }
      if (method === 'PUT' && seg.length === 3) { const old = find(); Object.assign(old, build(old.id), { created_at: old.created_at, archived: old.archived }); return out(old); }
      if (method === 'DELETE' && seg.length === 3) { const old = find(); old.archived = true; return out(old); }
      if (method === 'PATCH' && seg.length === 3) { const old = find(); old.archived = (b as { archived?: boolean }).archived === true; return out(old); }
    }
  }

  // ---- partners (sample data; the real API also hides rates from sales users, the sample has none) ----
  if (seg[0] === 'partners') {
    const find = () => { const x = PARTNERS.find((y) => y.id === seg[1]); if (!x) throw notFound(); return x; };
    if (method === 'GET' && seg.length === 1) {
      const q = (params.get('q') ?? '').toLowerCase();
      const archived = params.get('archived') ?? 'false';
      return out({ data: PARTNERS.filter((x) => (archived === 'all' || x.archived === (archived === 'true')) && (!params.get('role') || x.roles.includes(params.get('role') as never)) && (!params.get('status') || x.status === params.get('status')) && (!q || [x.company_name, x.partner_code, x.city].some((f) => f?.toLowerCase().includes(q)))) });
    }
    if (method === 'GET' && seg.length === 2) return out(find());
    if (method === 'POST' && seg.length === 1) {
      const created = { ...PARTNERS[0]!, legal_name: null, email: null, phone: null, city: null, state: null, contacts: [], services: [], activities: [], last_interaction: null, activity_count: 0, status: 'active', ...(b as object), id: newId('pt'), partner_code: `PTY-${String(PARTNERS.length + 1).padStart(4, '0')}`, archived: false } as unknown as typeof PARTNERS[number];
      PARTNERS.unshift(created);
      return out(created);
    }
    if (method === 'PATCH' && seg.length === 2) { Object.assign(find(), b); return out(find()); }
    if (method === 'POST' && seg[2] === 'activities') {
      const x = find();
      const a = { id: newId('pa'), user_id: ME.id, user_name: ME.full_name, happened_at: new Date().toISOString(), ...(b as object) } as PartnerDetailActivity;
      x.activities.unshift(a); x.activity_count = x.activities.length; x.last_interaction = a.happened_at;
      return out(a);
    }
  }

  // ---- samples (sample data; the sample data user is an administrator, so the cost is always there) ----
  if (seg[0] === 'samples') {
    const find = () => { const x = SAMPLES.find((y) => y.id === seg[1]); if (!x) throw notFound(); return x; };
    const detail = (x: Sample) => ({ ...x, assigned_name: x.assigned_to ? 'Demo User' : null });
    if (method === 'GET' && seg.length === 1) {
      const q = (params.get('q') ?? '').toLowerCase();
      const archived = params.get('archived') ?? 'false';
      const rows = SAMPLES.filter((x) =>
        (archived === 'all' || x.archived === (archived === 'true')) && (!params.get('status') || x.status === params.get('status')) && (!params.get('result') || x.result === params.get('result')) &&
        (!params.get('buyer_id') || x.buyer_id === params.get('buyer_id')) && (!params.get('product') || x.product_name === params.get('product')) && (!params.get('assigned_to') || x.assigned_to === params.get('assigned_to')) &&
        (!q || [x.sample_code, x.buyer_name, x.product_name, x.courier, x.tracking_no].some((f) => f?.toLowerCase().includes(q))));
      return out({ data: [...rows].sort((a, b) => b.requested_at.localeCompare(a.requested_at)) });
    }
    if (method === 'GET' && seg.length === 2) return out(detail(find()));
    if (method === 'POST' && seg.length === 1) {
      const input = b as Partial<Sample>;
      const created = { product_id: null, grade: null, sent_at: null, courier: null, tracking_no: null, status: 'requested', result: 'pending', feedback: null, cost_inr: null, assigned_to: null, notes: null, requested_at: today(),
        ...input, id: newId('s'), sample_code: `SMP-${String(SAMPLES.length + 1).padStart(4, '0')}`, buyer_name: BUYERS.find((x) => x.id === input.buyer_id)?.company_name ?? '', archived: false } as Sample;
      if (created.status === 'dispatched' && !created.sent_at) created.sent_at = today();
      SAMPLES.unshift(created);
      return out(created);
    }
    if ((method === 'PATCH' || method === 'DELETE') && seg.length === 2) {
      const x = find();
      Object.assign(x, method === 'DELETE' ? { archived: true } : b);
      if (x.status === 'dispatched' && !x.sent_at) x.sent_at = today();
      return out(detail(x));
    }
  }

  // ---- inquiries ----
  if (seg[0] === 'inquiries') {
    const nameOf = (id: string) => BUYERS.find((x) => x.id === id)?.company_name ?? '';
    if (method === 'GET' && seg.length === 1) {
      const q = (params.get('q') ?? '').toLowerCase();
      const archived = params.get('archived') ?? 'false';
      const rows = INQUIRIES.filter((x) =>
        (archived === 'all' || x.archived === (archived === 'true')) && (!params.get('status') || x.status === params.get('status')) && (!params.get('buyer_id') || x.buyer_id === params.get('buyer_id')) &&
        (!params.get('product') || x.products.some((p) => p.product_name === params.get('product'))) && (!params.get('assigned_to') || x.assigned_to === params.get('assigned_to')) &&
        (!params.get('due') || (!!x.next_followup && x.next_followup <= today() && ['new', 'reviewing', 'quoted'].includes(x.status))) &&
        (!q || [x.inquiry_code, x.buyer_name, x.destination_country, x.destination_port, ...x.products.map((p) => p.product_name)].some((f) => f?.toLowerCase().includes(q))));
      return out({ data: [...rows].sort((a, b) => b.inquiry_date.localeCompare(a.inquiry_date)) });
    }
    if (method === 'GET' && seg.length === 2) {
      const x = INQUIRIES.find((y) => y.id === seg[1]);
      if (!x) throw notFound();
      const detail: InquiryDetail = { ...x, quotes: x.id === 'i1' ? QUOTES.filter((qq) => qq.id === 'q2').map(listRow) : [], assigned_name: x.assigned_to ? 'Demo User' : null };
      return out(detail);
    }
    if (method === 'POST' && seg.length === 1) {
      const created = { inquiry_date: today(), destination_country: null, destination_port: null, currency: null, incoterm: null, source: null, original_message: null, status: 'new', assigned_to: null, next_followup: null, notes: null,
        ...(b as object), id: newId('i'), inquiry_code: `INQ-${String(INQUIRIES.length + 1).padStart(4, '0')}`, buyer_name: nameOf((b as { buyer_id: string }).buyer_id), archived: false, quote_count: 0 } as Inquiry;
      INQUIRIES.unshift(created);
      return out(created);
    }
    if ((method === 'PATCH' || method === 'DELETE') && seg.length === 2) {
      const x = INQUIRIES.find((y) => y.id === seg[1]);
      if (!x) throw notFound();
      Object.assign(x, method === 'DELETE' ? { archived: true } : b);
      x.buyer_name = nameOf(x.buyer_id);
      return out(x);
    }
  }

  // ---- buyers ----
  if (seg[0] === 'buyers') {
    if (method === 'GET' && seg.length === 1) {
      const q = (params.get('q') ?? '').toLowerCase();
      const archived = params.get('archived') ?? 'false';
      const rows = BUYERS.filter((x) =>
        (archived === 'all' || x.archived === (archived === 'true')) &&
        (!params.get('type') || x.type === params.get('type')) &&
        (!params.get('stage') || x.stage === params.get('stage')) &&
        (!q || [x.company_name, x.city, x.country, x.email].some((f) => f?.toLowerCase().includes(q))));
      return out({ data: rows });
    }
    if (method === 'GET' && seg[1] === 'summary') return out(summary());
    if (method === 'GET' && seg.length === 2) {
      const x = BUYERS.find((y) => y.id === seg[1]);
      if (!x) throw notFound();
      const mine = QUOTES.filter((q) => q.buyer_id === x.id);
      const detail: BuyerDetail = {
        ...x, quotes: mine.map(listRow), activities: BUYER_ACTIVITIES.get(x.id) ?? [], assigned_name: 'Demo User',
        performance: { quotes_issued: mine.filter((q) => q.status !== 'draft').length, won: mine.filter((q) => q.status === 'won').length, lost: mine.filter((q) => q.status === 'lost').length, by_currency: [] },
      };
      return out(detail);
    }
    if (method === 'POST' && seg.length === 1) {
      const created = { ...BUYERS[0]!, ...(b as object), id: newId('b'), buyer_code: `BUY-${String(BUYERS.length + 1).padStart(4, '0')}`, archived: false, quote_count: 0, open_quotes: 0, last_contact_at: null } as Buyer;
      BUYERS.unshift(created);
      return out(created);
    }
    if (method === 'PATCH' && seg.length === 2) {
      const x = BUYERS.find((y) => y.id === seg[1]);
      if (!x) throw notFound();
      Object.assign(x, b);
      return out(x);
    }
  }

  // POST /buyers/:id/activities: a logged contact (call, WhatsApp, e-mail, meeting, note). Updates the buyer's last contact,
  // like the real API will (docs/DOMAIN-SPEC.md: activities with a buyer_id, buyers.last_contacted_at).
  if (seg[0] === 'buyers' && seg.length === 3 && seg[2] === 'activities' && method === 'POST') {
    const x = BUYERS.find((y) => y.id === seg[1]);
    if (!x) throw notFound();
    const entry = { id: newId('a'), kind: (b.kind as 'note') ?? 'note', body: String(b.body ?? ''), happened_at: new Date().toISOString(), quote_id: null, quote_no: null, user_name: ME.full_name };
    BUYER_ACTIVITIES.set(x.id, [entry, ...(BUYER_ACTIVITIES.get(x.id) ?? [])]);
    x.last_contact_at = entry.happened_at;
    return out(x);
  }

  // ---- quotes ----
  // recording a quotation or PI made outside the CRM needs the real API (numbers and totals are checked there)
  if (method === 'POST' && seg.length === 2 && seg[1] === 'record-existing' && (seg[0] === 'quotes' || seg[0] === 'orders')) {
    throw new ApiError(400, 'not_available', 'Recording an existing quotation or PI is not available in sample data. It needs the real API.');
  }
  if (seg[0] === 'quotes') {
    if (method === 'GET' && seg.length === 1) {
      const q = (params.get('q') ?? '').toLowerCase();
      const rows = QUOTES.map(listRow).filter((r) =>
        (!params.get('status') || r.status === params.get('status')) &&
        (!params.get('display_status') || r.display_status === params.get('display_status')) &&
        (!params.get('type') || r.type === params.get('type')) &&
        (!params.get('buyer_id') || r.buyer_id === params.get('buyer_id')) &&
        (!q || (r.number ?? '').toLowerCase().includes(q) || r.buyer_name.toLowerCase().includes(q)));
      const limit = Number(params.get('limit') ?? 50);
      const offset = Number(params.get('offset') ?? 0);
      return out({ data: rows.slice(offset, offset + limit), total: rows.length, limit, offset });
    }
    if (method === 'POST' && seg[1] === 'calculate') return out(calc());
    if (method === 'GET' && seg.length === 2) {
      const x = QUOTES.find((y) => y.id === seg[1]);
      if (!x) throw notFound();
      return out(x);
    }
    if (method === 'PATCH' && seg[2] === 'status') {
      const x = QUOTES.find((y) => y.id === seg[1]);
      if (!x) throw notFound();
      x.status = b.status as QuoteDetail['status'];
      if (typeof b.lost_reason === 'string') x.lost_reason = b.lost_reason;
      return out(x);
    }
    if (method === 'PATCH' && seg[2] === 'followup') {
      const x = QUOTES.find((y) => y.id === seg[1]);
      if (!x) throw notFound();
      x.next_followup = (b.next_followup as string | null) ?? null;
      return out(x);
    }
    if (method === 'POST' && seg[2] === 'activities') {
      const x = QUOTES.find((y) => y.id === seg[1]);
      if (!x) throw notFound();
      x.activities.unshift({ id: newId('a'), kind: (b.kind as 'note') ?? 'note', body: String(b.body ?? ''), happened_at: new Date().toISOString(), user_id: ME.id, user_name: ME.full_name });
      return out(x);
    }
    if (method === 'DELETE' && seg.length === 2) {
      const i = QUOTES.findIndex((y) => y.id === seg[1]);
      if (i < 0) throw notFound();
      QUOTES.splice(i, 1);
      return undefined as T;
    }
  }

  throw needsApi(method, path);
}
