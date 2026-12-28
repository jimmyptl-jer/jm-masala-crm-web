/**
 * Shared API types: the TypeScript shapes of the JSON the API (api/src/routes) returns and accepts.
 * Types only, no run-time code; imported with `import type` by lib/hooks.ts, lib/api.ts callers, pages/*,
 * components/* and the quote-form model.
 * API contract (mirrors api/src). All money and quantities are DECIMAL STRINGS, never numbers.
 * Conventions used throughout:
 *  - Money, quantities, GST percentages and rates are decimal strings such as '1234.50' (2 decimals for
 *    money). Never convert them with Number() for arithmetic; format them with lib/format.ts.
 *  - ids are uuid strings. `string | null` means the API sends null (not a missing key) when empty.
 *  - Dates: '*_at' fields are ISO 8601 timestamps; the date-only fields next_followup, valid_until, date and
 *    today are 'YYYY-MM-DD' calendar dates in IST (India time).
 *  - A field marked optional (`?`) is only present on some routes, as noted on it.
 *  - Cost and margin figures are internal (NFR-04): they appear only in QuoteDetail (and the draft inputs
 *    that send them) and never in lists, PDFs or price hints.
 */

/** Who a signed-in user is: 'admin' can manage products, users, settings and imports; 'sales' cannot. */
/** The five roles (22 Dec 2026; the CA's read-only 'auditor' 23 Dec 2026); what each may do is in lib/roles.ts. */
export type Role = 'admin' | 'sales' | 'accounts' | 'warehouse' | 'auditor';
/** Whether a buyer or quote is for export (foreign currency, no GST) or domestic (INR with GST). */
export type QuoteType = 'export' | 'domestic';
/** Currencies a record may carry. New data is INR, USD or EUR (owner, 23 and 28 Dec 2026; lib/currency.ts): domestic is always INR (BR-09),
 * export USD by default, or INR or EUR. GBP and AED appear only on older records, which still load and print. */
export type Currency = 'USD' | 'EUR' | 'GBP' | 'AED' | 'INR';
/** Delivery terms printed on export quotes (optional): FOB, CIF, CFR or EXW. */
export type Incoterm = 'FOB' | 'CIF' | 'CFR' | 'EXW';
/**
 * Where a quote is in its life (BR-05). 'draft' = never issued; 'sent' = issued, awaiting reply;
 * 'negotiating'; 'won' and 'lost' = closed (an admin can reopen them); 'expired' = set automatically by the
 * daily job when valid_until has passed.
 */
export type QuoteStatus = 'draft' | 'sent' | 'negotiating' | 'won' | 'lost' | 'expired';
/**
 * The status a quotation is SHOWN with (owner, 23 Dec 2026), worked out by the API (`display_status`, api/src/services/quote-status.ts) from
 * the stored status, the current revision and whether its order has an issued PI. Lists, filters, badges and the quote page use it.
 */
export type QuoteDisplayStatus = 'draft' | 'sent' | 'under_negotiation' | 'revised' | 'accepted' | 'rejected' | 'expired' | 'converted_to_pi';
/** Why a quote was lost (BR-13). 'other' also needs a written note. */
export type LostReason = 'price' | 'quality' | 'delivery' | 'no_reply' | 'other';
/** Kinds of entry in a quote's activity log; 'status_change' is written by the system, the rest by users. */
export type ActivityKind = 'call' | 'whatsapp' | 'email' | 'meeting' | 'note' | 'status_change';

/**
 * The signed-in user's profile, from GET /me (and PATCH /me).
 * `email` is the login email (null if the auth record is missing); `full_name` is printed on quotes as
 * "Prepared by"; `phone` is only present on the PATCH /me answer.
 */
export interface Me { id: string; email: string | null; role: Role; full_name: string; phone?: string | null }

/** One user in the admin Users list, from GET /users (admin only): profile plus login email and phone. */
export interface UserRow { id: string; full_name: string; role: Role; phone: string | null; email: string | null; active?: boolean; /** pending = signed up, waiting for an administrator */ status?: 'active' | 'pending' | 'inactive' }

/**
 * A customer (buyer), from GET /buyers (list), GET /buyers/:id (detail, see BuyerDetail) and embedded in a
 * quote as QuoteDetail.buyer. Buyers are archived, never deleted (BR-12).
 */
export interface Buyer {
  id: string;
  /** Readable sequential id shown to people, e.g. 'BUY-0001'; given by the API. */
  buyer_code: string;
  /** Export or domestic; decides which of the fields below apply and the quote currency rules. */
  type: QuoteType;
  company_name: string;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  address: string | null;
  city: string | null;
  /** Export buyers. */
  country: string | null;
  /** Domestic buyers: the Indian state name. */
  state: string | null;
  /** Domestic buyers: two-digit GST state code (e.g. '27'); vs the company's it picks CGST+SGST or IGST. */
  state_code: string | null;
  /** Domestic buyers: 15-character GST number; its first two digits must match state_code. */
  gstin: string | null;
  /** Currency pre-filled on a new quote for this buyer (INR for domestic). */
  default_currency: Currency | null;
  default_incoterm: Incoterm | null;
  default_port: string | null;
  notes: string | null;
  /** True when hidden from the pickers; archived buyers keep their quotes. */
  archived: boolean;
  /** Number of quotes for this buyer. Only present on GET /buyers rows (the list). */
  quote_count?: number;
  /** Newest logged call / WhatsApp / e-mail / meeting / note (ISO timestamp). Only on GET /buyers rows. */
  last_contact_at?: string | null;
  /** Quotes that are Sent or Negotiating. Only on GET /buyers rows. */
  open_quotes?: number;

  // ---- Buyer CRM (all optional to fill in; the API always sends them) ----
  /** What kind of business the buyer is. */
  business_type: BusinessType | null;
  /** Contact person's job title. */
  designation: string | null;
  website: string | null;
  linkedin: string | null;
  /** Importer / exporter registration or other verification details, free text. */
  registration_details: string | null;
  /** Where the lead came from, as a category. */
  channel: Channel | null;
  /** The exact source, e.g. "Alibaba", "Indusfood 2026". */
  lead_source: string | null;
  /** Campaign or inquiry detail, e.g. "Cumin export inquiry". */
  source_detail: string | null;
  /** 'YYYY-MM-DD'. */
  first_inquiry_date: string | null;
  /** What it cost to get this lead, rupees, decimal string. */
  lead_cost: string | null;
  /** Where the buyer is in the sales pipeline. */
  stage: Stage;
  /** A genuine requirement and buying potential (not just an inquiry). */
  qualified: boolean;
  /** Why the buyer was lost; required when the stage is 'lost'. */
  lost_reason: string | null;
  /** Catalogue product names the buyer is interested in. */
  interested_products: string[];
  /** Grade, quantity, packaging, target price, port, certificates: free text. */
  requirements: string | null;
  next_action: string | null;
  /** 'YYYY-MM-DD'. */
  next_followup: string | null;
  /** profiles.id of the salesperson looking after this buyer. */
  assigned_to: string | null;
  /** The commission agent (partner id) who introduced this buyer, or null. */
  introduced_by?: string | null;
  /** Unsubscribed / asked not to get marketing e-mail: never included in a campaign. */
  marketing_opt_out: boolean;
  opted_out_at: string | null;
}

/** Sales pipeline stage of a buyer, in order ('lost' is outside the order). Labels: strings/buyers.ts. */
export type Stage =
  | 'new_lead' | 'contacted' | 'qualified' | 'requirements_received' | 'quotation_sent' | 'sample_requested'
  | 'sample_payment_pending' | 'sample_dispatched' | 'sample_approved' | 'negotiation' | 'po_received' | 'won' | 'lost';
/** Lead channel category. */
export type Channel = 'direct' | 'marketplace' | 'website' | 'trade_fair' | 'linkedin' | 'referral' | 'other';
/** Kind of business. */
export type BusinessType = 'importer' | 'distributor' | 'wholesaler' | 'retailer' | 'manufacturer' | 'trader' | 'agent';

/** One currency's money for a lead channel (decimal strings; never added across currencies). */
export interface ChannelMoney { currency: Currency; quoted: string; won: string; profit: string }

/** One row of the sales-by-channel report in GET /buyers/summary. `channel` is a Channel key or 'unassigned'. */
export interface ChannelRow {
  channel: Channel | 'unassigned';
  leads: number;
  qualified: number;
  customers: number;
  /** Customers / qualified as a percentage with one decimal ('12.5'), or null when nobody is qualified. */
  conversion_rate: string | null;
  /** Total lead cost in rupees. */
  lead_cost: string;
  quotes_issued: number;
  won_quotes: number;
  by_currency: ChannelMoney[];
}

/** From GET /buyers/summary: the numbers at the top of the Buyers tab. */
export interface BuyerSummary {
  totals: {
    leads: number; qualified: number; customers: number; lost: number;
    /** Quotes that are Sent or Negotiating. */
    open_quotations: number;
    conversion_rate: string | null;
    /** Buyers whose own next follow-up date is today or earlier. */
    followups_due: number;
    /** Live buyers with no follow-up date set. */
    no_next_action: number;
  };
  /** Active buyers per pipeline stage. */
  stages: Record<Stage, number>;
  channels: ChannelRow[];
}

/** One person from GET /team (any user): who a buyer can be assigned to. */
export interface TeamMember { id: string; full_name: string }
/**
 * Body for POST /buyers and PATCH /buyers/:id: any buyer field except the server-managed ones (id, archived,
 * quote_count); `type` and `company_name` are required.
 */
export type BuyerInput = Partial<Omit<Buyer, 'id' | 'archived' | 'quote_count' | 'last_contact_at' | 'open_quotes' | 'opted_out_at'>> & { type: QuoteType; company_name: string };

/** A buyer with their history, from GET /buyers/:id. */
export interface BuyerDetail extends Buyer {
  /** This buyer's quotes (latest revision of each), same shape as the quote list rows. */
  quotes: QuoteListRow[];
  /**
   * The buyer's activity log, newest first. `happened_at` is an ISO timestamp; `quote_id` / `quote_no` say
   * which quote the entry belongs to (null for a buyer-level note); `user_name` is who logged it.
   */
  activities: { id: string; kind: ActivityKind; body: string; happened_at: string; quote_id: string | null; quote_no: string | null; user_name: string | null }[];
  /** Name of the salesperson in `assigned_to`, or null. */
  assigned_name: string | null;
  /** Company name of the commission agent in `introduced_by`, or null. */
  introduced_by_name?: string | null;
  /**
   * How this buyer has performed, computed by the API. Counts cover all this buyer's quotes; the money lists are
   * decimal strings per currency (never added across currencies): `quoted` = total of issued quotes, `won` =
   * total of Won quotes.
   */
  performance: {
    quotes_issued: number;
    won: number;
    lost: number;
    by_currency: { currency: Currency; quoted: string; won: string }[];
  };
}

/** The quality parameters of a grade (23 Dec 2026), in print order. */
export type SpecParam = 'purity' | 'cleaning' | 'moisture' | 'foreign_matter' | 'broken_seeds' | 'colour' | 'volatile_oil' | 'mesh_size' | 'asta_shu' | 'microbiology';
export type SpecStatus = 'verified' | 'pending';
/** One row of a grade's specification list (Product Master, 23 Dec 2026): `sort` is its position (1..n, set by the API from the order sent);
 *  `on_quote_line` rows (the first 4) print under the product name on the quotation; every row prints in the specification card. */
export interface ProductSpec { parameter: string; value: string; sort: number; on_quote_line: boolean }
/** One saved create / edit / archive of a product (GET /products/:id/history, newest first). */
export interface ProductHistoryEntry { id: string; at: string; by_name: string; action: 'created' | 'updated' | 'archived'; changes: { field: string; before: unknown; after: unknown }[] }

/**
 * A catalogue product, from GET /products (list, wrapped as { data: Product[] }) and returned by
 * POST/PATCH /products and POST/DELETE /products/:id/image. Products are archived, never deleted (BR-12);
 * issued quotes keep their own frozen copy of the product details (BR-03).
 */
export interface Product {
  id: string;
  name: string;
  /** Optional grade or variety. */
  grade: string | null;
  /** Optional free-text specification printed on quotes. */
  specification: string | null;
  /** Quality fields printed in the export quote's product specification table. */
  cleaning: string | null;
  purity: string | null;
  moisture: string | null;
  /** The quality specification library (23 Dec 2026): the other parameters (free text, null = none) and the internal source standard (never printed). */
  foreign_matter?: string | null;
  broken_seeds?: string | null;
  colour?: string | null;
  volatile_oil?: string | null;
  mesh_size?: string | null;
  asta_shu?: string | null;
  microbiology?: string | null;
  source_standard?: string | null;
  /** The grade's specification list (parameter, value, sort, show on quote line); [] when none. Specifications come only from here. */
  specs?: ProductSpec[];
  /** Origin and crop year of the grade (free text, null = none), printed on the specification card. */
  origin?: string | null;
  crop_year?: string | null;
  /** Only a Verified grade's specification and parameters print on a quotation or PI. Missing = pending. */
  spec_status?: SpecStatus;
  /** 'YYYY-MM-DD' and who last confirmed Verified (kept when it goes back to Pending). */
  spec_verified_on?: string | null;
  spec_verified_by_name?: string | null;
  /** HS code, used on export quotes. */
  hs_code: string | null;
  /** HSN code, used on domestic (GST) quotes. */
  hsn_code: string | null;
  /** GST percent as a decimal string, e.g. '5.00' (domestic quotes only; export has no GST, BR-06). */
  /** GST percent, decimal string; null only while the product is a draft. */
  gst_rate: string | null;
  /** Short code of the product shared by all its grades, e.g. 'SPC-CUM'; null when none was set. */
  product_code?: string | null;
  /** Whole Spices, Ground Spices, Oilseeds, Dried Spices, Seeds & Plant Products or Dehydrated Products (set by the API from the name). */
  category?: string;
  /** 'draft' until the record has been checked; only active products are offered on quotations. Missing = active. */
  status?: 'draft' | 'active';
  /** Unit of measure for quantity and rate: metric tonne, kilogram or quintal. */
  unit: 'MT' | 'KG' | 'QTL';
  /** Packing descriptions offered on a quote line; the first is the default. Empty array when none. */
  packing_options: string[];
  /** Bag details per packing option, in the options' order (API: the bag size read from the packing text when none is stored; a tare is never guessed). */
  packing_weights?: PackingWeight[];
  /** Current selling rate per KILOGRAM in USD / INR (decimal string); null if unset. Changed on the Daily rates tab or in the grade form. */
  ref_rate_usd: string | null;
  ref_rate_inr: string | null;
  /** 'YYYY-MM-DD' of the last time a rate was set; null when it never was. */
  rate_date?: string | null;
  /** True when hidden from the quote form picker (BR-12); old quotes still show it. */
  archived: boolean;
  /** ISO timestamp of the last change. */
  updated_at: string;
  /** Storage path of the packaging image (internal; set only by POST /products/:id/image). */
  image_path?: string | null;
  /** Temporary (about 1 hour) signed link to the packaging image, or null when there is none. Optional because stand-in products built for archived quote lines have none. */
  image_url?: string | null;
}
/**
 * Body for POST /products and PATCH /products/:id: the editable product fields (all optional except `name`).
 * The server-managed fields and the packaging image (which has its own routes) cannot be sent here; PATCH
 * additionally accepts `archived: boolean`, sent on its own to archive or restore.
 */
export type ProductInput = Partial<Omit<Product, 'id' | 'archived' | 'updated_at' | 'image_path' | 'image_url'>> & { name: string };

/** One earlier price for a product: `rate` per unit (decimal string), ISO `date`, and the quote number. */
export interface PriceHint { rate: string; date: string; quote_no: string | null }
/**
 * Pricing hints for one product, from GET /products/:id/price-hints?buyer_id=&currency=. Only ISSUED quotes
 * in the same `currency` count (never drafts), and never any cost (FR-32, BR-04).
 */
export interface PriceHints {
  currency: Currency;
  /** Last rate quoted to the selected buyer, or null when there is none. */
  last_to_buyer: PriceHint | null;
  /** Last rate quoted to any buyer, or null when there is none. */
  last_to_anyone: PriceHint | null;
  /**
   * The product's indicative reference rate (its Daily rate) and ISO date it was last changed, or null. For EUR it is the USD Daily rate
   * converted at today's rates, marked `converted: true` (absent from an older API answer).
   */
  reference: { rate: string; date: string; converted?: boolean } | null;
}

// ---- quotes ---------------------------------------------------------------------------------
/**
 * One row of the quote list (latest revision of each quote), from GET /quotes and BuyerDetail.quotes. Has no
 * cost or margin (NFR-04). Fields about the money (`grand_total`, `currency`) come from the latest revision.
 */
/** How often the buyer opened a quote revision's signed link (link previews and the CRM's own opens left out; jm-masala-crm-api link-views.service.ts). */
export interface LinkViews { first_at: string; last_at: string; count: number }

/** A step of a quote's progress, inquiry to PI (the API's services/quote-progress.ts; owner, 28 Dec 2026). */
export type QuoteStepKey = 'inquiry' | 'draft' | 'approval' | 'issued' | 'sent' | 'viewed' | 'negotiating' | 'won' | 'pi' | 'lost' | 'expired';
/** done; now = the next step to happen; next; stopped = where a Lost or Expired quote ended. `at`: when it happened (ISO), when known. */
export interface QuoteStep { key: QuoteStepKey; state: 'done' | 'now' | 'next' | 'stopped'; at: string | null }

export interface QuoteListRow {
  id: string;
  /** How far it has got: the step it is on, its number and the count of steps (absent from older API answers). */
  progress?: { now: QuoteStepKey; step: number; of: number };
  /** "Viewed": when the buyer first opened the signed link of the current revision (ISO) and the open count; null when never opened (API since 23 Dec 2026). */
  viewed_at?: string | null;
  views?: LinkViews | null;
  /** Base quote number, assigned at first issue (BR-01); null for a draft that was never issued. */
  quote_no: string | null;
  /** quote_no plus a '-R<n>' suffix for revisions 1 and up (BR-01); null for a never-issued draft. */
  number: string | null;
  type: QuoteType;
  status: QuoteStatus;
  /** The status as shown (absent from older API answers: derive it with `quoteDisplayStatus`). */
  display_status?: QuoteDisplayStatus;
  /** 'YYYY-MM-DD' (IST) date to chase the buyer; null when none (closed quotes have no follow-up, BR-07). */
  next_followup: string | null;
  /** 'YYYY-MM-DD' (IST) date the quote stops being valid; null until issued. */
  valid_until: string | null;
  /** The exact moment it lapses (ISO): issue + the quotation's validity hours, quotes issued from 23 Dec 2026; null for older quotes (absent from older API answers). */
  valid_until_at?: string | null;
  /** The latest ISSUED revision number (0 = original); null while never issued. */
  current_revision: number | null;
  /** The newest revision number, which may be an open draft. */
  latest_revision: number;
  /** Whether that newest revision is still being edited ('draft') or frozen ('issued', BR-03). */
  latest_state: 'draft' | 'issued';
  /** Grand total of the latest revision as a decimal string; null when there is no total yet. */
  grand_total: string | null;
  /** False for a quotation of grades to choose from: `grand_total` is then the dearest option, shown as "from options" (absent from older API answers = true). */
  show_total?: boolean;
  currency: Currency | null;
  buyer_id: string;
  /** The inquiry this quote answers; null when it did not start from one. */
  inquiry_id?: string | null;
  buyer_name: string;
  /** The distinct product names on the quote joined into one text; null when it has no lines. */
  products: string | null;
  /** ISO timestamp of the latest activity; the list is sorted by it, newest first. */
  activity_at: string;
  /** ISO timestamp when the quote was created. */
  created_at: string;
  /** True for a quotation recorded from an existing document with its own printed number (POST /quotes/record-existing); absent = false. */
  external?: boolean;
}
/**
 * Paged answer of GET /quotes: `data` is the page of rows, `total` the full match count before paging, and
 * `limit` / `offset` echo the paging that was applied.
 */
export interface QuoteList { data: QuoteListRow[]; total: number; limit: number; offset: number }

/** One product line of a revision, inside Revision.lines (GET /quotes/:id). Amounts are decimal strings. */
export interface QuoteLine {
  id: string;
  /** Order of the line on the quote. */
  position: number;
  product_id: string;
  /** The packing text chosen for this line; null if none. */
  packing: string | null;
  /** Quantity in the product's unit (decimal string). */
  quantity: string;
  /** Price per unit in the quote currency (decimal string). */
  rate: string;
  /** quantity x rate for this line, before discount (decimal string, 2 decimals). */
  amount: string;
  /** GST percent applied; '0.00' on export quotes. */
  gst_rate: string;
  /** Central / state GST (half the rate each, domestic same-state sale) and integrated GST (other state). */
  cgst: string;
  sgst: string;
  igst: string;
  /** Internal purchase cost per unit; null if not entered. Staff only, never printed (NFR-04). */
  cost_rate: string | null;
  /**
   * The product details as they were when the quote was issued, or as they are now for a draft (BR-03).
   * `unit` is 'MT', 'KG' or 'QTL'; `gst_rate` is a decimal string.
   */
  product: { id: string; name: string; grade: string | null; specification: string | null; hs_code: string | null; hsn_code: string | null; unit: string; gst_rate: string } & Partial<Record<SpecParam, string | null>> & { spec_status?: SpecStatus; specs?: ProductSpec[]; origin?: string | null; crop_year?: string | null };
  /** Bags and weights stored with the line (API maths; absent on lines saved before 23 Dec 2026). */
  bags?: number | null;
  bag_kg?: string | null;
  tare_kg?: string | null;
  net_weight_kg?: string | null;
  gross_weight_kg?: string | null;
  /** The line rate per KG and per MT in the quote currency (selling price, never cost). */
  kg_rate?: string | null;
  mt_rate?: string | null;
}

/**
 * Internal profit figures (NFR-04), shown only to signed-in staff: `total` is the margin amount and `pct`
 * the margin percent of the taxable value (one decimal), both decimal strings or null when no line has a
 * cost; `complete` is true only when every line has a cost; `lines` (when present) is the per-line margin.
 */
export interface Margin { total: string | null; pct: string | null; complete: boolean; lines?: (string | null)[] }

/**
 * One revision of a quote (0 = original, then R1, R2 ...), inside QuoteDetail.revisions. An 'issued' revision
 * is frozen and never changed (BR-03); a 'draft' one is still editable. Money fields are decimal strings.
 */
/** Container types the API accepts on a quote (same list as CONTAINER_TYPES in the API). */
export const CONTAINER_TYPES = ["20' FCL", "40' FCL", "40' HC", 'LCL'] as const;
export type ContainerType = (typeof CONTAINER_TYPES)[number];

export interface Revision {
  id: string;
  quote_id: string;
  /** "Viewed": when the buyer first opened the signed link of this revision (ISO) and the open count; null when never opened (API since 23 Dec 2026). */
  viewed_at?: string | null;
  views?: LinkViews | null;
  /** Recorded from an existing document with its printed number; rendered, printed and sent like any revision (absent = false). */
  external?: boolean;
  /** Revision number: 0 for the original. */
  revision: number;
  /** What this edit changed against the previous issued version, in plain sentences (API, since 23 Dec 2026); absent on the original and older edits. */
  changes?: string[];
  /** Number printed for this revision: the quote number (an edit keeps it since 23 Dec 2026; revisions issued before then carry '-R<n>'); null until first issue. */
  number: string | null;
  state: 'draft' | 'issued';
  currency: Currency;
  incoterm: Incoterm | null;
  port_loading: string | null;
  port_discharge: string | null;
  payment_terms: string | null;
  delivery_time: string | null;
  /** Domestic quotes: where the goods are delivered ("Ex-warehouse, APMC Unjha, Gujarat", "Delivered Chennai"); null for export (23 Dec 2026). */
  delivery_basis?: string | null;
  /** Containers printed on the quotation; absent or null when none were given. */
  container_count?: number | null;
  container_type?: ContainerType | null;
  /** How many days the quote stays valid from the issue date (whole number); quotes issued before 23 Dec 2026. */
  validity_days: number;
  /** An issued quotation's validity in hours from its issue (Settings, 24; 23 Dec 2026); replaces `validity_days` when present. */
  validity_hours?: number | null;
  /** Freight and insurance are charged only on export CFR / CIF quotes (BR-10); '0.00' otherwise. */
  freight: string;
  insurance: string;
  /** Bill-level discount as a money amount, not a percentage. */
  discount: string;
  /** Sum of the line amounts, before discount. */
  subtotal: string;
  /** Total of all CGST, SGST and IGST. */
  gst_total: string;
  /** Domestic only: adjustment to the nearest rupee, may be negative (e.g. '-0.19'); '0.00' for export. */
  round_off: string;
  grand_total: string;
  /** False on a quotation of grades to choose from (28 Dec 2026): each line a separate offer, no total printed; the totals are the dearest line's. */
  show_total?: boolean;
  /** The grand total in words, filled when the revision is issued; null for an unissued draft. */
  amount_words: string | null;
  notes: string | null;
  /** The terms and conditions printed on the quote, one text per bullet. */
  terms: string[];
  /** The terms template they came from (the clauses are copied, so editing the template later changes nothing here). */
  terms_template_id?: string | null;
  /** ISO timestamp when issued; null for a draft. */
  issued_at: string | null;
  issued_by_name: string | null;
  /** Frozen copy of company, bank and buyer details taken at issue (BR-03); null for a draft. Not typed. */
  snapshot: Record<string, any> | null;
  lines: QuoteLine[];
  /** Staff-only margin for this revision; null when no line has a cost or it could not be calculated. */
  margin: Margin | null;
  /** Total bags, net and gross kilograms (absent on revisions saved before 23 Dec 2026). */
  weights?: WeightTotals | null;
}

/** One entry of a quote's activity log (call, WhatsApp, email, meeting, note or status change). */
export interface Activity {
  id: string;
  kind: ActivityKind;
  /** The note text. */
  body: string;
  /** ISO timestamp of when it happened (the user can back-date it). */
  happened_at: string;
  /** Who logged it; null for system entries or a removed user. */
  user_id: string | null;
  user_name: string | null;
}

/**
 * A whole quote with its buyer, revisions and activity log, from GET /quotes/:id. Also returned by the routes
 * that change a quote (POST /quotes, PUT /quotes/:id/draft, issue, revise, duplicate, status, follow-up,
 * activities, render). Includes staff-only cost and margin figures (NFR-04).
 */
/** A draft waiting on the approval queue (QuoteDetail.approval, ApprovalRow.approval). */
export interface QuoteApproval { submitted_at: string; /** user id of who sent it (only they or an administrator can take it back) */ submitted_by?: string; submitted_by_name: string; note: string | null; revision: number }

/** One entry of GET /approvals: the list row, who sent it and the waiting draft's figures (all worked out by the API; never cost or margin). */
export interface ApprovalRow extends QuoteListRow {
  buyer_email: string | null;
  buyer_country: string | null;
  approval: QuoteApproval | null;
  draft: {
    revision: number; currency: Currency; incoterm: Incoterm | null; port_loading: string | null; port_discharge: string | null;
    payment_terms: string | null; delivery_time: string | null; validity_days: number; container_count: number | null; container_type: string | null;
    subtotal: string; discount: string; freight: string; insurance: string; gst_total: string; round_off: string; grand_total: string;
    lines: { product_name: string; grade: string | null; unit: string; packing: string | null; quantity: string; rate: string; amount: string }[];
  } | null;
}

/** An e-mail to a buyer written in the CRM (GET /emails, POST /emails). `preview` is the text exactly as it goes out, signature included. */
export interface BuyerEmail {
  id: string; buyer_id: string; buyer_name: string | null; to: string; subject: string; body: string; in_reply_to: string | null;
  quote_id: string | null; inquiry_id: string | null; status: 'pending' | 'returned' | 'sending' | 'sent' | 'failed';
  created_by_name: string; created_at: string; return_note: string | null; approved_by_name: string | null; sent_at: string | null; error: string | null; preview?: string;
}

/** POST /inquiries/:id/draft-quote: what happened to each inquiry line. */
export interface PrefillLine { line: number; product_name: string; grade: string | null; status: 'priced' | 'no_product' | 'no_rate'; product_id: string | null; quantity: string | null; unit: string | null; rate: string | null; note: string }

/** One correction of an issued quotation revision or PI made in place, keeping its number (who, when, why, totals). */
export interface DocCorrection { id: string; revision?: number; number: string | null; at: string; by_name: string; reason: string; currency: string; total_before: string; total_after: string }

export interface QuoteDetail {
  id: string;
  /** The steps from inquiry to PI, worked out by the API from the quote's own record (absent from older API answers and sample data). */
  progress?: QuoteStep[];
  /** "Viewed": when the buyer first opened the signed link of the current revision (ISO) and the open count; null when never opened (API since 23 Dec 2026). */
  viewed_at?: string | null;
  views?: LinkViews | null;
  /** The inquiry this quote answers; null when it did not start from one. */
  inquiry_id?: string | null;
  /** The quote's order that is not cancelled (GET /quotes/:id only); null when there is none. */
  order?: { id: string; order_no: string; status: string; pi_no?: string | null } | null;
  /** Set while the open draft waits for approval; null otherwise (absent from older API answers). */
  approval?: QuoteApproval | null;
  quote_no: string | null;
  number: string | null;
  /** A quotation recorded from an existing document with its own printed number (absent = false). */
  external?: boolean;
  type: QuoteType;
  status: QuoteStatus;
  /** The status as shown, Converted to PI included (GET /quotes/:id and the answers of the quote's actions; absent from older answers). */
  display_status?: QuoteDisplayStatus;
  /** Reason the quote was lost (one of LostReason, or free text for 'other'); null otherwise. */
  lost_reason: string | null;
  /** The latest issued revision number; null while the quote has never been issued. */
  current_revision: number | null;
  /** 'YYYY-MM-DD' (IST) follow-up date or null. */
  next_followup: string | null;
  /** 'YYYY-MM-DD' (IST) end of validity, or null until issued. */
  valid_until: string | null;
  /** The exact moment it lapses (ISO), quotes issued from 23 Dec 2026; null for older quotes (they lapse after the day `valid_until`). */
  valid_until_at?: string | null;
  grand_total: string | null;
  /** False when the current revision is a quotation of grades to choose from. */
  show_total?: boolean;
  currency: Currency | null;
  buyer_id: string;
  buyer: Buyer;
  created_by_name: string | null;
  /** Revision number of the draft that is open for editing, or null when every revision is issued. */
  open_draft_revision: number | null;
  /** Corrections made in place between 22 and 23 Dec 2026 (no longer made: revisions only), newest first: read-only history (absent when none). */
  corrections?: DocCorrection[];
  /** All revisions with their lines. */
  revisions: Revision[];
  /** The quote's activity log. */
  activities: Activity[];
  /** Non-blocking messages from the save, such as a missing GST state code. Only on the save answers. */
  warnings?: string[];
  /** The finished quotation page and the e-mail Send will deliver, made by the API. Only on the save answers (POST /quotes, PUT /quotes/:id/draft). */
  document?: DocumentPreview;
}

/**
 * What the user checks before sending, made entirely by the API (GET /quotes/:id/revisions/:rev/document and the save answers):
 * `html` is the whole quotation page in the letterhead format, shown in a frame as it is; `email` is the message Send will deliver
 * (`to` is null when the buyer has no e-mail address). Never contains cost or margin.
 */
export interface DocumentPreview {
  revision: number;
  /** True while the revision is an open draft (the page carries a DRAFT banner). */
  draft: boolean;
  html: string;
  email: { to: string | null; cc?: string[]; subject: string; text: string; html: string; attachment?: string | null };
}

/** The kinds of document whose PDF the API keeps in S3 (the Documents page, GET /documents?kind=). */
export type StoredPdfKind = 'quote' | 'pi' | 'tax_invoice' | 'export_invoice' | 'packing_list' | 'challan' | 'receipt' | 'credit_note';

/**
 * One stored document PDF (GET /documents, 28 Dec 2026). `number` is the document's number and `revision` its R number (null for the
 * original); `version` counts the files kept for that document (1, 2 ...) and `current` is true for the one in use now, false for one
 * replaced since. `bytes` is the file size; `made_at` an ISO timestamp. `quote_id` / `order_id` point at the quote or order it belongs to.
 * The file itself is GET /documents/:id/pdf.
 */
export interface StoredPdf {
  id: string;
  kind: StoredPdfKind;
  number: string;
  revision: number | null;
  version: number;
  current: boolean;
  buyer_id: string | null;
  buyer_name: string | null;
  quote_id: string | null;
  order_id: string | null;
  bytes: number;
  made_at: string;
}

/** GET /documents: one page of stored PDFs, newest first, and how many match in all. */
export interface StoredPdfList {
  data: StoredPdf[];
  total: number;
}

/**
 * The e-mail composer's starting point (GET /quotes/:id/revisions/:rev/email, /orders/:id/pi/email, /orders/:id/invoice/email): what the
 * template would send. `to` is null when the buyer has no e-mail address; `body` is plain text; `attachment` is the PDF's file name.
 */
export interface EmailDraft {
  to: string | null;
  cc: string[];
  subject: string;
  body: string;
  attachment: string;
}

/**
 * Today's dollar rate from GET /fx-rate and PUT /fx-rate: rupees for one US dollar as a decimal string with 4 places. `rate` is null until
 * someone sets it; `is_today` is false when the saved rate is from an earlier India day (the screen asks for today's rate).
 * `eur` is the euro rate in the same shape (rupees for one euro; owner, 28 Dec 2026), absent from an older API answer.
 */
export interface FxRate { rate: string | null; rate_date: string | null; updated_by_name: string | null; updated_at: string | null; is_today: boolean; eur?: FxRate }

/**
 * Body for POST /quotes, PUT /quotes/:id/draft and POST /quotes/calculate.
 * One line of the quote: `quantity` and `rate` are decimal strings; `cost_rate` is the optional internal
 * cost per unit.
 */
export interface DraftLineInput { product_id: string; packing?: string | null; quantity: string; rate: string; cost_rate?: string | null }
/**
 * The whole quote form as sent to POST /quotes, PUT /quotes/:id/draft (and POST /quotes/calculate, where
 * `buyer_id` may be left out). Omitted values are filled from the buyer and the settings defaults. Money
 * fields are decimal strings; null or omitted means none. `lines` has at most 50 entries.
 */
export interface DraftInput {
  buyer_id: string;
  /** False = grades to choose from (no total); left out = the draft's own. */
  show_total?: boolean;
  /** The inquiry this new quote answers (POST /quotes only; the API ignores it on draft updates). */
  inquiry_id?: string;
  type?: QuoteType;
  currency?: Currency;
  incoterm?: Incoterm | null;
  port_loading?: string | null;
  port_discharge?: string | null;
  payment_terms?: string | null;
  delivery_time?: string | null;
  /** Domestic quotes: the delivery basis (≤ 120 characters; null clears it). Left out: a new domestic quote gets "Ex-warehouse, APMC Unjha, Gujarat", a draft save keeps its value. */
  delivery_basis?: string | null;
  validity_days?: number;
  /** Containers printed on the quotation ("1 x 20' FCL"): both or neither. */
  container_count?: number | null;
  container_type?: ContainerType | null;
  freight?: string | null;
  insurance?: string | null;
  discount?: string | null;
  notes?: string | null;
  terms?: string[];
  /** The terms template to use; left out = the default for this deal; null = none (the record-existing forms send null with their own clauses). */
  terms_template_id?: string | null;
  lines: DraftLineInput[];
}

/** Status a recorded existing quotation starts in (POST /quotes/record-existing). */
export type RecordedQuoteStatus = 'sent' | 'negotiating' | 'won';
/** Body of POST /quotes/record-existing (admin): the quote form plus the printed number, date and total; `terms` are the printed clauses, `terms_template_id` null. */
export interface RecordQuoteInput extends DraftInput {
  /** The number exactly as printed on the outside document, e.g. 'JM/QT/2026/12/002' (kept as an earlier number; the CRM gives its own). */
  number: string;
  /** YYYY-MM-DD, not in the future. */
  issued_on: string;
  /** The grand total as printed (decimal text); the API refuses it when its own total differs. */
  document_total: string;
  status?: RecordedQuoteStatus;
}
/** Body of POST /orders/record-existing (admin): the PI's lines and terms plus its printed number, date and total, and the quotation it belongs to (or none). */
export interface RecordPiInput extends DraftInput {
  pi_number: string;
  issued_on: string;
  document_total: string;
  tolerance_pct?: number;
  quote_id?: string;
  no_quote?: true;
}

/**
 * Live totals from POST /quotes/calculate for a form that is not saved yet; the same calculator as saving
 * and issuing, so the numbers match. All money is a decimal string with 2 decimals.
 */
export interface CalcResult {
  /** Per input line, in order: amount, GST split and the staff-only margin (null when no cost). */
  lines: ({ amount: string; gst_rate: string; cgst: string; sgst: string; igst: string; margin: string | null } & Partial<LineWeights>)[];
  subtotal: string;
  discount: string;
  freight: string;
  insurance: string;
  gst_total: string;
  /** Sums of the lines' CGST, SGST and IGST (API maths). */
  cgst_total: string;
  sgst_total: string;
  igst_total: string;
  round_off: string;
  grand_total: string;
  /** False for grades to choose from: the totals are those of the dearest line (`dearest_line`, its index among the sent lines). */
  show_total?: boolean;
  dearest_line?: number | null;
  amount_words: string;
  /**
   * The total in the other currency at today's rate: rupees for a USD quote (dollar rate) or a EUR quote (euro rate), dollars for an INR quote;
   * null without a rate or for other currencies.
   */
  equivalent: { currency: 'INR' | 'USD'; amount: string; rate: string } | null;
  /** 'none' = export (no GST); 'intra' = same state (CGST + SGST); 'inter' = other state (IGST). */
  tax_mode: 'none' | 'intra' | 'inter';
  margin: Margin;
  /** Bags, net and gross kilograms of the whole form (absent from an older API). */
  weights?: WeightTotals;
  type: QuoteType;
  currency: Currency;
  /** Non-blocking messages, e.g. a missing buyer or company state code (issuing is stricter). */
  warnings: string[];
}

// ---- dashboard / settings -------------------------------------------------------------------
/**
 * A quote whose follow-up is due (today or overdue), in Dashboard.due. Dates are 'YYYY-MM-DD' (IST).
 * `days_since_sent` is days since the latest issue; `days_overdue` is today minus next_followup (0 = due
 * today); `last_kind`, `last_body` and `last_at` (ISO) describe the latest logged activity, or are null.
 */
export interface DueRow {
  id: string; number: string; status: QuoteStatus; next_followup: string; grand_total: string; currency: Currency;
  /** The status as shown (absent from older API answers). */
  display_status?: QuoteDisplayStatus;
  buyer_id: string; buyer_name: string; buyer_phone: string | null; buyer_whatsapp: string | null;
  days_since_sent: number; days_overdue: number; last_kind: ActivityKind | null; last_body: string | null; last_at: string | null;
}
/**
 * A quote that expires soon, in Dashboard.expiring: `valid_until` is 'YYYY-MM-DD' (IST) and `days_left` is
 * the whole days remaining (0 = valid through today).
 */
export interface ExpiringRow { id: string; number: string; status: QuoteStatus; /** the status as shown (absent from older API answers) */ display_status?: QuoteDisplayStatus; valid_until: string; /** the exact lapse time (ISO), quotes issued from 23 Dec 2026; null or absent for older ones */ valid_until_at?: string | null; grand_total: string; currency: Currency; buyer_id: string; buyer_name: string; days_left: number }
/** The Today screen data, from GET /dashboard. */
export interface Dashboard {
  /** Today's date in IST, 'YYYY-MM-DD'. */
  today: string;
  /** Sent / negotiating quotes with a follow-up due today or earlier, oldest first. */
  due: DueRow[];
  /** Open quotes whose validity ends within the next 3 days, soonest first. */
  expiring: ExpiringRow[];
  /** Counts for the summary tiles; the two "this month" counts start on the 1st (IST). */
  counts: { drafts: number; awaiting_reply: number; negotiating: number; won_this_month: number; lost_this_month: number };
  /** Open quotes (sent and valid, or negotiating): grand totals per currency, added up by the API. Absent from older API answers. */
  open_value?: CurrencyTotal[];
  /** Issued PIs with money still owed (balance per currency) and payments waiting for an administrator. Absent from older API answers. */
  payments?: { awaited: CurrencyTotal[]; to_confirm: number };
}

/** A money total per currency, worked out by the API. */
export interface CurrencyTotal { currency: string; total: string; count: number }

/**
 * Company settings printed on every quote, from GET /settings and returned by PUT /settings and
 * POST /settings/logo. Everyone can read it; only admins can change it.
 */
export interface Settings {
  /**
   * Seller details on the PDF. `state_code` is the company's GST state code, compared with the buyer's;
   * `logo_path` is the internal storage path of the logo (show it through `logo_url` instead).
   */
  company: {
    name: string; address: string; phone: string; email: string; iec: string; gstin: string; state: string; state_code: string; logo_path?: string;
    /** Printed on the letterhead and licence strip of the quotation document (all optional until the settings screen edits them). */
    letterhead_name?: string; website?: string; fssai?: string; cres?: string; rcmc?: string; signatory_name?: string; signatory_title?: string;
    /** The Unjha office / warehouse address, printed beside the registered `address` on the quotation and the PI (23 Dec 2026). */
    office_address?: string;
  };
  /** Bank details printed on export quotes. */
  bank: { beneficiary?: string; bank_name: string; branch: string; account_no: string; ifsc: string; swift: string; ad_code: string };
  /** Default terms and conditions copied onto a new export / domestic quote, one text per bullet. */
  export_terms: string[];
  domestic_terms: string[];
  /** The blank writing area of the pre-printed letterhead paper, margins in mm (PI and tax invoice "Print on letterhead"). */
  letterhead_print?: { top_mm: number; bottom_mm: number; left_mm: number; right_mm: number };
  /** Default number of days a new quote stays valid. */
  validity_days: number;
  /** Default number of days until the first follow-up after a quote is issued. */
  followup_days: number;
  /** The owner's document standard (23 Dec 2026): quotation valid for these hours from issue (24), PI for these days from its issue date
   *  (5), the PI's advance in % of its total (30), and the MOQ and standard packing printed on both. The API fills in the standard when
   *  they were never saved. */
  quote_validity_hours?: number;
  pi_validity_days?: number;
  payment_advance_pct?: number;
  moq_text?: string;
  standard_packing?: string;
  /** How export goods are shipped for GST (23 Dec 2026; ask the CA): 'lut' (no IGST, LUT number and date printed) or 'igst' (on payment
   *  of IGST); null until chosen, and then no export invoice can be made. Absent from older answers. */
  export_gst_basis?: 'lut' | 'igst' | null;
  lut_number?: string;
  lut_valid_until?: string | null;
  /** The books (23 Dec 2026): whether the CRM posts journals by itself (Settings › Accounting, admin). Absent from older answers (off). */
  accounting?: { auto_post: boolean };
  /** The signature under every CRM e-mail (owner, 28 Dec 2026), one line per row; '' = built from the company details. Absent from older answers. */
  email_signature?: string;
  /** Temporary (about 1 hour) signed link to the logo, or null when there is none. */
  logo_url: string | null;
}

/**
 * Result of an Excel import, from POST /import/:entity?mode=dry|commit (admin only; entity is 'buyers' or
 * 'products'). 'dry' only checks the file; 'commit' saves, and only if every row is valid.
 */
export interface ImportReport {
  mode: 'dry' | 'commit';
  /** Rows read from the sheet. */
  total: number;
  /** Rows that passed validation. */
  valid: number;
  /** Rows actually saved: 0 for a dry run or when any row had an error. */
  saved: number;
  /** Problems found: spreadsheet row number, the column (when known) and the message. */
  errors: { row: number; field?: string; message: string }[];
  /** The first 10 valid rows on a dry run (empty after a commit). */
  preview: Record<string, unknown>[];
}

/** The ways a quote can be sent straight to the buyer from the app. */
export type SendChannel = 'email' | 'whatsapp';

/**
 * From GET /send-channels: which channels the server can really send on (credentials configured). A false
 * channel is still offered, but as "opens your own mail program / WhatsApp" (the Share sheet).
 */
export type SendChannels = Record<SendChannel, boolean>;

/** Answer of POST /quotes/:id/revisions/:rev/send: where it went, and the printed quote number. */
export interface SendResult {
  channel: SendChannel;
  /** The e-mail address, or the WhatsApp number in digits. */
  to: string;
  /** The CC addresses of an e-mail (none for WhatsApp or older answers). */
  cc?: string[];
  number: string;
}

// ---- Marketing (e-mail campaigns) ----
/** Kinds of saved e-mail template. */
export type TemplateKind = 'company_intro' | 'catalogue' | 'product_promo' | 'new_crop' | 'price_update' | 'followup';

/** A saved e-mail template. Variables {buyer_name} {company} {product} {salesperson} {our_company} are filled in per buyer. */
export interface MarketingTemplate {
  id: string;
  name: string;
  kind: TemplateKind;
  subject: string;
  body: string;
  /** Text of the call-to-action button, e.g. "Request a Quotation"; null = no button. */
  cta_label: string | null;
  archived: boolean;
}

/** Kind of a marketing file. */
export type AssetKind = 'catalogue' | 'profile' | 'image' | 'other';

/** An uploaded marketing file (catalogue PDF, company profile, image) from GET /marketing/assets. */
export interface MarketingAsset {
  id: string;
  name: string;
  kind: AssetKind;
  content_type: string;
  size_bytes: number;
  product_id: string | null;
  created_at: string;
  /** Temporary (1 hour) link to open the file. */
  url: string | null;
}

/** The rules of "who gets this campaign" when mode is 'filtered'. Every empty list / null / false means no restriction. */
export interface AudienceFilters {
  type: 'all' | QuoteType;
  countries: string[];
  business_types: BusinessType[];
  /** Catalogue product names without grade. */
  products: string[];
  groups: ('prospect' | 'qualified' | 'opportunity' | 'customer' | 'lost')[];
  qualified_only: boolean;
  open_quotes_only: boolean;
  /** Only buyers with no logged contact for this many days (or never). */
  inactive_days: number | null;
}

/** Who a campaign goes to: every eligible buyer, those matching the filters, or the chosen buyers. */
export interface Audience {
  mode: 'all' | 'filtered' | 'selected';
  filters: AudienceFilters;
  buyer_ids: string[];
}

/** The content of a campaign, as sent to POST/PATCH /marketing/campaigns. */
export interface CampaignInput {
  name: string;
  template_id: string | null;
  subject: string;
  body: string;
  cta_label: string | null;
  product_ids: string[];
  asset_ids: string[];
  include_product_images: boolean;
  audience: Audience;
}

/** A campaign as stored. */
export interface Campaign extends CampaignInput {
  id: string;
  status: 'draft' | 'sending' | 'sent' | 'failed';
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
}

/** One row of the campaign history (GET /marketing/campaigns). */
export interface CampaignListRow {
  id: string;
  name: string;
  status: Campaign['status'];
  subject: string;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  created_by_name: string | null;
  total: number;
  sent: number;
  failed: number;
  queued: number;
  skipped: number;
  replied: number;
}

/** Why buyers matching an audience were not included. */
export interface AudienceExcluded { opted_out: number; no_email: number; invalid_email: number; duplicate_email: number }

/** Answer of POST /marketing/audience/preview. `count` = buyers who would really receive the e-mail. */
export interface AudiencePreview {
  matched: number;
  count: number;
  excluded: AudienceExcluded;
  buyers: { id: string; company_name: string; contact_name: string | null; email: string }[];
}

/** Answer of POST /marketing/campaigns/:id/preview: the finished e-mail and who would get it. */
export interface CampaignPreview {
  subject: string;
  html: string;
  text: string;
  recipients: { count: number; matched: number; excluded: AudienceExcluded; sample: { id: string; company_name: string; email: string }[] };
  files: { name: string; size: number }[];
  sample_buyer: { id: string; company_name: string };
}

/** One recipient of a sent campaign. */
export interface CampaignRecipient {
  id: string;
  buyer_id: string;
  email: string;
  status: 'queued' | 'sent' | 'failed' | 'skipped';
  error: string | null;
  sent_at: string | null;
  replied: boolean;
  replied_at: string | null;
  company_name: string;
  contact_name: string | null;
}

/** Answer of GET /marketing/campaigns/:id. */
export interface CampaignReport {
  campaign: Campaign;
  recipients: CampaignRecipient[];
  totals: { total: number; sent: number; failed: number; queued: number; skipped: number; replied: number };
  /** Quotations issued for the recipients since the send began; money per currency as decimal strings. */
  attribution: { quotes_created: number; by_currency: { currency: Currency; quoted: string; won: string }[] };
}

// ---- Trade Intelligence (market statistics, discovered importers, shipments) ----
/** A customs (HS) code being tracked, from GET /trade/hs. */
export interface HsCode { hs6: string; label: string; product_name: string | null; tracked: boolean; stats_rows: number; shipment_rows: number }

/** One country in a market report (USD and kg). */
export interface MarketCountry {
  country: string;
  years: Record<string, { value: number; qty: number }>;
  latest_value: number;
  latest_qty: number;
  /** USD per metric tonne in the latest year, or null. */
  unit_price_mt: number | null;
  /** Share of the latest year's total value, percent. */
  share: number;
  /** Change in value from the year before, percent, or null. */
  growth: number | null;
}

/** Answer of GET /trade/market. */
export interface MarketReport {
  hs6: string[];
  flow: 'export' | 'import';
  /** The data source used (only one is used, so nothing is counted twice). */
  source: string | null;
  sources: { source: string; rows: number }[];
  years: number[];
  latest_year: number | null;
  totals: Record<string, { value: number; qty: number }>;
  countries: MarketCountry[];
}

/** Numbers at the top of the Trade Intelligence tab (GET /trade/summary). */
export interface TradeSummary {
  companies: number; shortlisted: number; converted: number; with_shipments: number; shipments: number; last_shipment: string | null;
  stat_rows: number; first_year: number | null; last_year: number | null; imports: number; last_import: string | null;
}

/** Status of a discovered company. */
export type TradeStatus = 'new' | 'shortlisted' | 'converted' | 'rejected';
/** What kind of business a discovered company is. */
export type TradeRole = 'importer' | 'distributor' | 'exporter' | 'manufacturer' | 'retailer' | 'unknown';

/** A discovered company with its shipment evidence and score (a row of GET /trade/buyers). */
export interface TradeBuyerRow {
  id: string; name: string; country: string | null; role: TradeRole; status: TradeStatus; source: string;
  email: string | null; phone: string | null; website: string | null; contact_name: string | null; buyer_id: string | null;
  shipments: number; last_shipment: string | null; qty_12m: number; count_24m: number; india_shipments: number; unknown_origin: number; suppliers: number; hs6s: string[];
  /** 0-100, from shipment evidence; 0 with grade '-' when there is none. */
  score: number;
  grade: 'A' | 'B' | 'C' | '-';
  in_crm: boolean;
  crm_buyer_id: string | null;
}

/** One shipment record. */
export interface TradeShipment {
  id: string; shipment_date: string | null; hs6: string | null; hs_code?: string | null; description: string | null; quantity_kg: number | null; value_usd: number | null;
  origin_country: string | null; origin_port: string | null; destination_country: string | null; destination_port: string | null; supplier_name: string | null;
  bol_number: string | null; source: string; is_estimate: boolean;
}

/** Answer of GET /trade/buyers/:id. */
export interface TradeBuyerDetail {
  company: { id: string; name: string; country: string | null; role: TradeRole; status: TradeStatus; source: string; email: string | null; phone: string | null; website: string | null; contact_name: string | null; notes: string | null; buyer_id: string | null };
  evidence: { shipments: number; last_shipment: string | null; qty_12m: number; count_24m: number; india_shipments: number; unknown_origin: number };
  score: number;
  grade: 'A' | 'B' | 'C' | '-';
  parts: { recency: number; frequency: number; volume: number; india: number; match: number };
  shipments: TradeShipment[];
  monthly: { month: string; qty_kg: number }[];
  suppliers: { name: string; shipments: number; qty_kg: number; last: string | null }[];
  origins: { name: string; shipments: number; qty_kg: number; last: string | null }[];
  crm_buyer: { id: string; company_name: string; stage: Stage } | null;
}

/** A row of the shipment explorer. */
export interface TradeShipmentRow extends TradeShipment { company_id: string; company_name: string; company_country: string | null }

/** The kinds of file that can be imported. */
export type ImportKind = 'stats' | 'shipments' | 'companies';

/** Answer of POST /trade/imports/:kind (dry run or real import). */
export interface TradeImportReport {
  mode: 'dry' | 'commit';
  kind: ImportKind;
  total: number; valid: number; saved: number; duplicates: number; new_companies: number;
  errors: { row: number; message: string }[];
  summary: Record<string, string | number>;
  preview: Record<string, unknown>[];
  import_id: string | null;
}

/** One entry of the import history. */
export interface TradeImportRow {
  id: string; kind: ImportKind; filename: string | null; source: string; rows_total: number; rows_saved: number; rows_skipped: number;
  created_at: string; created_by_name: string | null;
}

/** Where an inquiry stands; 'quoted' once a quotation exists for it. Labels: strings/inquiries.ts. */
export type InquiryStatus = 'new' | 'reviewing' | 'quoted' | 'won' | 'lost';
/** How an inquiry arrived. */
export type InquirySource = 'email' | 'website' | 'whatsapp' | 'referral' | 'trade_fair' | 'phone' | 'other';
export type InquiryUnit = 'MT' | 'KG' | 'QTL';

/** One product the buyer asked for. */
export interface InquiryLine {
  product_id: string | null;
  product_name: string;
  grade: string | null;
  /** Requested purity, free text such as '99%'. */
  purity: string | null;
  /** Decimal string, above zero. */
  quantity: string;
  unit: InquiryUnit;
  packaging: string | null;
  specifications: string | null;
}

/** An inquiry as GET /inquiries returns it (api/src/views/inquiry.view.ts). */
export interface Inquiry {
  id: string;
  /** Readable sequential id, e.g. 'INQ-0001'; given by the API. */
  inquiry_code: string;
  buyer_id: string;
  buyer_name: string;
  /** 'YYYY-MM-DD' */
  inquiry_date: string;
  products: InquiryLine[];
  destination_country: string | null;
  destination_port: string | null;
  currency: Currency | null;
  incoterm: string | null;
  source: InquirySource | null;
  /** The buyer's own words. */
  original_message: string | null;
  status: InquiryStatus;
  /** profiles.id of the salesperson responsible. */
  assigned_to: string | null;
  /** 'YYYY-MM-DD' */
  next_followup: string | null;
  notes: string | null;
  archived: boolean;
  quote_count: number;
}

/** GET /inquiries/:id: the inquiry plus the quotations made from it. */
export interface InquiryDetail extends Inquiry {
  quotes: QuoteListRow[]; assigned_name: string | null;
  /** The strip on the inquiry page, received to PI, worked out by the API (28 Dec 2026; absent from older answers). */
  progress?: { key: 'received' | 'reviewing' | 'quoted' | 'won' | 'pi' | 'lost'; state: 'done' | 'now' | 'next' | 'stopped'; at: string | null }[];
  /** The orders made from its quotations, not cancelled (28 Dec 2026; absent from older answers). */
  orders?: { id: string; order_no: string; pi_no: string | null; quote_id: string }[];
}

/** Body of POST /inquiries and PATCH /inquiries/:id (PATCH sends only what changed). */
export type InquiryInput = Partial<Omit<Inquiry, 'id' | 'inquiry_code' | 'buyer_name' | 'quote_count'>> & { buyer_id: string; products: InquiryLine[] };

/** One terms template (GET /terms-templates): the Terms & Conditions of a kind of deal, with {placeholders} the API fills from the quote. */
export interface TermsTemplate {
  id: string; name: string; type: QuoteType; incoterm: string | null; payment_text: string; delivery_text: string;
  clauses: { label: string; text: string; locked: boolean }[]; is_default: boolean; active: boolean; updated_at: string;
  /** A Proforma Invoice template: a new PI takes the default PI template's terms (absent = quotation template). */
  for_pi?: boolean;
}

/** One row of the orders list (GET /orders). */
/** The Proforma Invoice's lifecycle status (GET /orders rows, 23 Dec 2026), set automatically by the API. */
export type PiStatus = 'draft' | 'issued' | 'sent' | 'awaiting_advance' | 'partially_paid' | 'advance_received' | 'processing' | 'ready_for_dispatch' | 'dispatched' | 'completed' | 'cancelled';

export interface OrderRow {
  id: string; order_no: string; quote_number: string; quote_id: string; buyer_id: string; buyer_name: string | null; type: QuoteType; status: string;
  pi_no: string | null; pi_state: 'draft' | 'issued'; currency: string; grand_total: string; created_at: string; updated_at: string;
  /** The date on the PI (ISO), null for a draft (absent from older answers). */
  pi_issued_at?: string | null;
  /** The PI's own lifecycle status, worked out by the API (owner, 23 Dec 2026; absent from older answers: the deal status is shown then). */
  pi_status?: PiStatus;
  /** The current PI revision (0, 1, 2 ...) and the revision being prepared, or null (absent from older answers). */
  pi_revision?: number;
  pi_revision_draft?: number | null;
  /** A PI recorded from an existing document with its own printed number (absent = false). */
  external?: boolean;
  /** Paid and balance of the issued PI, worked out by the API (absent from older answers). */
  payment?: PaymentSummary;
  /** Domestic orders: the tax invoice number and the day the truck left (absent from older answers). */
  invoice_no?: string | null;
  dispatched_on?: string | null;
}

/** A lot's worked-out kg (decimal text from the API). */
export interface LotFigures { bought_kg: string; after_cleaning_kg: string; cleaned_kg: string; wastage_kg: string; wastage_pct: string | null; dispatched_kg: string; stock_kg: string; reserved_kg: string; free_kg: string }
/** ADMIN ONLY: a lot's cost (absent for everyone else). */
export interface LotCost { cost_rate: string | null; cost_charges: string | null; total_cost: string | null; cost_per_kg: string | null }
export interface LotProductT { id: string; name: string; grade: string | null; unit: string }
/** GET /lots/:id */
export interface Lot {
  id: string; lot_no: string; product: LotProductT; bought_product: LotProductT; mandi: string; bought_on: string; bought_kg: string;
  seller: string | null; farmer: string | null; village: string | null; note: string | null; figures: LotFigures;
  cleaning_runs: { id: string; date: string; input_kg: string; output_kg: string; wastage_kg: string; output_product: LotProductT; note: string | null; by_name: string }[];
  allocations: { id: string; order_id: string; order_no: string; buyer_name: string; kg: string; status: 'reserved' | 'dispatched' | 'released'; by_name: string; at: string; closed_at: string | null }[];
  lab_report: { name: string; content_type: string; size: number; at: string; by_name: string; url: string } | null;
  created_by_name: string; created_at: string; updated_at: string; cost?: LotCost;
  /** stock adjustments and purchase returns (books part C, 23 Dec 2026): kg and reason, no money */
  adjustments?: { id: string; date: string; kind: string; kg: string; reason: string; by_name: string }[];
}
/** GET /lots */
export interface LotRow { id: string; lot_no: string; product: LotProductT; bought_on: string; mandi: string; farmer: string | null; village: string | null; seller: string | null; figures: LotFigures; lab_report: boolean; cost?: LotCost }
export interface LotList { data: LotRow[]; totals: { stock_kg: string; lots: number; reserved_kg: string; orders: number; lab_missing: number; loss_pct_month: string | null } }
/** GET /orders/:id/lots */
export interface OrderLots {
  allocations: { id: string; lot_id: string; lot_no: string; product: string; kg: string; status: 'reserved' | 'dispatched'; by_name: string; at: string }[];
  candidates: { id: string; lot_no: string; product: string; bought_on: string; free_kg: string; lab_report: boolean }[];
}

export type DispatchFileKind = 'weight_slip' | 'lr_copy';
/** The truck of a domestic order (one per order). Files carry an API path in `url`. */
export interface Dispatch {
  truck_no: string | null; driver_name: string | null; driver_phone: string | null; transporter: string | null; eway_bill_no: string | null; lr_no: string | null;
  weight_kg: string | null; lot: string | null; note: string | null; dispatched_on: string | null; dispatched_at: string | null; dispatched_by_name: string | null;
  updated_by_name: string; updated_at: string;
  /** Delivery challan number (JMDC/YY-YY/NNNN) and date: null until the challan is first printed. */
  challan_no?: string | null; challan_date?: string | null;
  files: Record<DispatchFileKind, { name: string; content_type: string; size: number; url: string } | null>;
  /** Corrections after dispatch, oldest first: the changed fields with their values before (POST /orders/:id/dispatch/correct). */
  edits?: { at: string; by_name: string; reason: string; before: Record<string, string | null> }[];
}
/** The GST tax invoice of a domestic order: every figure is the PI's own, from the API. */
export interface TaxInvoice {
  number: string; date: string; issued_by_name: string; issued_at: string; currency: string; tax_mode: string; place_of_supply: string;
  taxable_total: string; cgst_total: string; sgst_total: string; igst_total: string; gst_total: string; round_off: string; grand_total: string; amount_words: string;
}
/** What the dispatch still needs, worked out by the API. */
export interface DispatchChecks {
  paid: boolean; eway_needed: boolean; eway_limit: string; invoiced: boolean; dispatched: boolean; ready_to_invoice: boolean; ready_to_dispatch: boolean; missing: string[];
  /** A PI revision draft is open: no tax invoice until it is issued or discarded (409 `pi_revision_open`; absent from older answers). */
  pi_revision_open?: boolean;
  /** The invoice's payment rule: 'advance' = the PI's advance received in the bank (23 Dec 2026); 'none' = no advance is due, so the invoice
   *  is made once the PI is issued (27 Dec 2026; older answers said 'full_payment' = fully paid). `advance_received` is null unless 'advance'. */
  invoice_rule?: 'advance' | 'none' | 'full_payment';
  advance_received?: boolean | null;
}
/** The shipment details of an export invoice (all optional; dates YYYY-MM-DD). */
export interface ExportShipment { vessel: string | null; voyage: string | null; containers: string | null; seals: string | null; bl_no: string | null; bl_date: string | null; shipping_bill_no: string | null; shipping_bill_date: string | null; marks: string | null }
/** The export (commercial) invoice JMEX/YY-YY/NNNN (23 Dec 2026). Warehouse gets only number, date, shipment and edits (no amounts). */
export interface ExportInvoiceT {
  number: string; date: string; issued_at: string; issued_by_name: string; currency?: string; gst_basis?: 'lut' | 'igst'; lut_number?: string | null; lut_valid_until?: string | null;
  grand_total?: string; igst_total?: string; value_with_igst?: string; shipment: ExportShipment;
  edits?: { at: string; by_name: string; reason: string; before: Partial<ExportShipment> }[];
}
/** What the export invoice still needs, worked out by the API (no amounts). */
export interface ExportInvoiceChecks { rule: 'advance' | 'documents'; advance_received: boolean | null; gst_basis: 'lut' | 'igst' | null; lut_ok: boolean; pi_revision_open: boolean; invoiced: boolean; ready: boolean; missing: string[] }
/** GET /orders/:id/export-invoice (also the answer of making it and of a shipment correction). */
export interface ExportInvoiceBlock { order_id: string; type: QuoteType; status: string; export_invoice: ExportInvoiceT | null; export_invoice_checks: ExportInvoiceChecks | null }
/** GET /orders/:id/dispatch (also the answer of every dispatch action). */
export interface DispatchBlock { order_id: string; status: string; dispatch: Dispatch | null; invoice: TaxInvoice | null; dispatch_checks: DispatchChecks | null; message: string | null }
/** GET /dispatch */
export interface DispatchRow {
  order_id: string; order_no: string; pi_no: string | null; invoice_no: string | null; status: string; buyer_id: string; buyer_name: string; buyer_place: string | null;
  goods: { name: string; quantity: string; unit: string }[]; lot: string | null; truck_no: string | null; lr_no: string | null; dispatched_on: string | null;
  payment: { status: PaymentSummary['status']; currency: string; total: string; balance: string };
}
export interface DispatchList { ready: DispatchRow[]; done: DispatchRow[] }

export type PaymentKind = 'advance' | 'balance' | 'other';
export type PaymentMode = 'neft' | 'rtgs' | 'imps' | 'upi' | 'cheque' | 'tt' | 'lc' | 'cash' | 'other';
export type PaymentState = 'reported' | 'received' | 'rejected';
/** Paid, waiting to be confirmed and balance of an order (all decimal text from the API). */
export interface PaymentSummary { currency: string; total: string; received: string; reported: string; balance: string; status: 'not_due' | 'unpaid' | 'part_paid' | 'paid' | 'overpaid'; to_confirm: number }
/** One payment against an issued PI. `proof.url` is an API path. */
export interface Payment {
  id: string; kind: PaymentKind; amount: string; date: string; mode: PaymentMode; utr: string | null; bank: string | null; note: string | null; status: PaymentState;
  proof: { name: string; content_type: string; size: number; url: string } | null;
  reported_by_name: string; reported_at: string; decided_by_name: string | null; decided_at: string | null; rejected_reason: string | null;
  /** Receipt number and date of a received payment: null until the receipt is first printed. */
  receipt_no?: string | null; receipt_date?: string | null;
  /** Corrections made after it was received, oldest first (POST /orders/:id/payments/:pid/correct). */
  edits?: { at: string; by_name: string; reason: string; before: { amount: string; date: string; mode: PaymentMode; utr: string | null; bank: string | null; note: string | null } }[];
  /** The books (23 Dec 2026): the bank account (ledger) it came into, the rupees a USD payment brought in, receipt allocation by hand. */
  bank_account_id?: string | null; inr_amount?: string | null; allocations?: { order_id: string; amount: string }[] | null;
}
export interface PaymentsBlock { summary: PaymentSummary; data: Payment[] }
/** GET /payments/outstanding */
export interface OutstandingRow extends PaymentSummary {
  order_id: string; order_no: string; pi_no: string | null; order_status: string; buyer_id: string; buyer_name: string; buyer_phone: string | null; buyer_whatsapp: string | null;
  pi_date: string; days: number; bucket: '0-15' | '16-30' | '31-60' | '60+';
}
export interface Outstanding { today: string; data: OutstandingRow[]; totals: Record<string, Record<'0-15' | '16-30' | '31-60' | '60+' | 'all', string>>; to_confirm: number }
/** GET /audit */
export interface AuditRow { id: string; at: string; event: string; user_id: string | null; user_name: string | null; person_id: string | null; person_name: string | null; fields: Record<string, unknown> }
export interface AuditPage { data: AuditRow[]; next_before: string | null }
/** GET /backups/status */
export interface BackupStatus { enabled: boolean; last_run_at: string | null; last_error: string | null; documents: number | null }
/** One revision of a Proforma Invoice as GET /orders/:id gives it (the current one, or the revision being prepared). */
export interface PiRevisionT {
  /** 0 for the first PI, then 1, 2 ... (absent from older answers = 0). */
  revision?: number;
  /** Recorded from an existing document; rendered, printed and sent like any PI (absent = false). */
  external?: boolean;
  state: 'draft' | 'issued'; number: string | null; issued_at: string | null; issued_by_name: string | null; currency: string; incoterm: string | null;
  port_loading: string | null; port_discharge: string | null; payment_terms: string | null; delivery_time: string | null; validity_days: number; container_count: number | null; container_type: ContainerType | null;
  freight: string; insurance: string; discount: string; subtotal: string; gst_total: string; round_off: string; grand_total: string; amount_words: string | null; notes: string | null; terms: string[]; terms_template_id?: string | null; tax_mode: string;
  /** The quantity tolerance printed on this revision (absent from older answers: the order's). */
  tolerance_pct?: number;
  /** Bags and weights stored with each line (API maths; null on lines saved before 23 Dec 2026). Warehouse gets these too, never the rates. */
  lines: { id: string; product_id: string; product_name: string; grade: string | null; hsn?: string | null; unit: string; packing: string | null; quantity: string; rate: string; amount: string; bags?: number | null; bag_kg?: string | null; net_weight_kg?: string | null; gross_weight_kg?: string | null }[];
  /** Total bags, net and gross kilograms (bags and gross only when every line has them; absent on older answers). */
  weights?: WeightTotals | null;
  /** The payment schedule's stages (24 Dec 2026): the saved ones, else read from the payment terms (`payment_schedule_saved` false). Absent for warehouse. */
  payment_schedule?: import('./paymentSchedule').PaymentStage[];
  payment_schedule_saved?: boolean;
}
/** One issued revision in the PI's history. */
export interface PiRevisionRow { revision: number; number: string | null; issued_at: string | null; issued_by_name: string | null; currency: string; grand_total: string; current: boolean; /** what this edit changed (since 23 Dec 2026); null on the original and older edits */ changes?: string[] | null }

/** An order with its Proforma Invoice (GET /orders/:id): no cost, no margin. */
export interface OrderDetailT {
  id: string; order_no: string; quote_id: string; quote_number: string; buyer_id: string; buyer_name: string | null; buyer_email: string | null; buyer_country: string | null; buyer_phone?: string | null;
  type: QuoteType; status: string; tolerance_pct: number; pi_no: string | null; created_by_name: string; created_at: string; updated_at: string;
  /** A PI recorded from an existing document with its own printed number (POST /orders/record-existing); absent = false. */
  external?: boolean;
  /** The PI's own status, worked out by the API (absent from older answers), and the step set by hand (Processing / Ready for dispatch). */
  pi_status?: PiStatus;
  pi_stage?: 'processing' | 'ready_for_dispatch' | null;
  pi: PiRevisionT & {
    /** The advance the payment terms ask for (API maths; absent for warehouse and older answers). */
    advance_pct?: number;
    advance_due?: string;
    /** When the current PI went to the buyer (e-mailed or marked sent); null when not yet. */
    sent?: { at: string; by_name: string; via: 'email' | 'manual' } | null;
    /** Every issued revision, oldest first (the last is the current one); absent for warehouse and older answers. */
    revisions?: PiRevisionRow[];
    /** The next revision while it is being prepared (its number once issued in `number_on_issue`), or null. */
    revision_draft?: (PiRevisionT & { number_on_issue: string }) | null;
    /** Corrections made in place between 22 and 23 Dec 2026 (no longer made), newest first: read-only history (absent for warehouse and older answers). */
    corrections?: DocCorrection[];
  };
  activities: { id: string; kind: string; body: string; happened_at: string; user_name: string | null }[];
  /** The payments against the issued PI (absent from older API answers). */
  payments?: PaymentsBlock;
  /** Domestic orders: dispatch, tax invoice and checks (absent from older API answers). */
  invoice_no?: string | null;
  dispatch?: Dispatch | null;
  invoice?: TaxInvoice | null;
  dispatch_checks?: DispatchChecks | null;
  /** Export orders: the export (commercial) invoice's number once made (23 Dec 2026; absent from older answers). */
  export_invoice_no?: string | null;
  /** The PI's payment schedule with amounts, received and due dates (24 Dec 2026; null before issue; absent for warehouse). */
  payment_schedule?: import('./paymentSchedule').ScheduleView | null;
  /** Export orders: the Bill of Lading card with the release block (24 Dec 2026; null for domestic). */
  bill_of_lading?: import('./paymentSchedule').BillOfLadingT | null;
  /** Administrators only: the agent's commission on this order (null when none; absent for sales users). */
  commission?: import('./partners').Commission | null;
}

// ---- bags, weights and revision comparison (owner, 23 Dec 2026) ----------------------------------------------------------------------
/** Bag details of one packing option of a product: kilograms as decimal strings, null when not known. */
export interface PackingWeight { packing: string; bag_kg: string | null; tare_kg: string | null }
/** A line's bags and weights from the API: whole bags (rounded up), net and gross kg, and the rate per KG and per MT. */
export interface LineWeights { bags: number | null; bag_kg: string | null; tare_kg: string | null; net_weight_kg: string | null; gross_weight_kg: string | null; kg_rate: string | null; mt_rate: string | null }
/** Totals of a quote or PI: bags and gross only when every line has them. */
export interface WeightTotals { bags: number | null; net_weight_kg: string | null; gross_weight_kg: string | null }

/** GET /quotes/:id/compare and GET /orders/:id/pi/compare: two revisions side by side (API maths). */
export interface CompareLineFigures { quantity: string; rate: string; amount: string; packing: string | null; bags: number | null }
export interface CompareLine {
  product_id: string; product_name: string; grade: string | null; unit: string;
  status: 'same' | 'changed' | 'added' | 'removed';
  before: CompareLineFigures | null; after: CompareLineFigures | null;
  change: { quantity: string; rate: string; amount: string } | null;
  pct: { rate: string | null; amount: string | null } | null;
}
export type CompareTotals = Record<'subtotal' | 'discount' | 'freight' | 'insurance' | 'gst_total' | 'grand_total', string>;
export interface RevisionRef { revision: number; number: string | null; state: 'draft' | 'issued'; issued_at: string | null; currency: string }
export interface Comparison {
  from: RevisionRef; to: RevisionRef; currency_changed: boolean; lines: CompareLine[];
  totals: { before: CompareTotals; after: CompareTotals; change: CompareTotals | null; pct: { subtotal: string | null; grand_total: string | null } | null };
  /** Administrators only. */
  margin?: { before: string | null; after: string | null };
}
