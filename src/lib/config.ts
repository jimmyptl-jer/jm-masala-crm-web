/**
 * The single switch that turns login off (AUTH_BYPASS). Read from the build-time variable VITE_AUTH_BYPASS.
 * Imported by auth/AuthProvider.tsx, components/Layout.tsx, lib/api.ts and pages/Login.tsx; each documents
 * what it does differently. Also holds the signed-in person's role for hasRoute (set by AuthProvider). Calls no API.
 */
import { roleMayCall } from '@/lib/roles';
import type { Role } from '@/lib/types';

/**
 * True when VITE_AUTH_BYPASS is exactly the string 'true' (set in web/.env, see .env.example, or as a
 * build-time variable). Evaluated once when the bundle is built or the dev server starts; changing it needs
 * a rebuild/restart.
 * What changes when true: AuthProvider skips the sign-in and calls GET /me; RequireAuth lets everyone in; /login
 * redirects to /; Layout hides the Sign out buttons. Only meant for trying the screens on the sample data
 * (VITE_API_URL unset): the real API always needs a sign-in and has no bypass.
 */
export const AUTH_BYPASS = import.meta.env.VITE_AUTH_BYPASS === 'true';

/**
 * Base URL of the real API including the /api/v1 prefix (build-time VITE_API_URL, e.g. http://localhost:3000/api/v1), or ''
 * when not set (sample-data mode). With it set, the routes listed in LIVE_ROUTES go to the real API and any other call fails with
 * ApiError 501 'not_available' (it never falls back to sample data); screens hide the controls of routes that are not live yet. Live mode needs a real
 * sign-in (POST /auth/login) and VITE_AUTH_BYPASS unset (or not 'true').
 */
export const API_URL = ((import.meta.env.VITE_API_URL as string | undefined) ?? '').replace(/\/$/, '');

/** The calls the real API serves so far: [HTTP method or '*', path pattern]. Keep in step with docs/API.md. */
const LIVE_ROUTES: [string, RegExp][] = [
  // deleting a record for good (administrators; owner, 28 Dec 2026)
  ['DELETE', /^\/(quotes|orders|inquiries|samples|buyers|partners|accounting\/suppliers)\/[0-9a-f]{24}\/permanent$/],
  ['POST', /^\/auth\/(login|logout|forgot|reset|password)$/],
  ['GET', /^\/me$/],
  ['*', /^\/buyers(\/[0-9a-f]{24})?(\?|$)/],
  ['GET', /^\/quotes(\?|$)/],
  // price comparison of two revisions of a quotation or of an order's PI (owner, 23 Dec 2026)
  ['GET', /^\/(quotes\/[0-9a-f]{24}|orders\/[0-9a-f]{24}\/pi)\/compare(\?(from|to)=\d+(&(from|to)=\d+)?)?$/],
  ['POST', /^\/signup$/],
  ['GET', /^\/users$/],
  ['PATCH', /^\/users\/[0-9a-f]{24}$/],
  ['GET', /^\/setup\/status$/],
  ['POST', /^\/setup\/claim-admin$/],
  ['*', /^\/inquiries(\/[0-9a-f]{24})?(\?|$)/],
  ['GET', /^\/price-calculator\/defaults$/],
  ['POST', /^\/price-calculator$/],
  ['*', /^\/price-calculator\/sheets(\/[0-9a-f]{24})?(\?|$)/],
  ['*', /^\/samples(\/[0-9a-f]{24})?(\?|$)/],
  ['*', /^\/partners(\/[0-9a-f]{24}(\/activities)?)?(\?|$)/],
  ['*', /^\/products(\/[0-9a-f]{24})?(\?|$)/],
  ['GET', /^\/products\/[0-9a-f]{24}\/rate-history$/],
  ['GET', /^\/products\/[0-9a-f]{24}\/history$/],
  ['PUT', /^\/daily-rates$/],
  ['GET', /^\/price-list$/],
  // settings, today's dollar rate and what the server can send itself
  ['GET', /^\/settings$/],
  ['PUT', /^\/settings$/],
  ['PUT', /^\/settings\/letterhead-print$/],
  // the test page for the pre-printed letterhead paper (administrators): PDF, and its HTML for the browser-print fallback
  ['GET', /^\/settings\/letterhead-print\/test-page(\/document)?$/],
  // the letterhead pictures uploaded in Settings › Letterhead (kept in MongoDB)
  ['GET', /^\/settings\/letterhead$/],
  ['PUT', /^\/settings\/letterhead\/(colour|bw)$/],
  ['DELETE', /^\/settings\/letterhead\/(colour|bw)$/],
  ['GET', /^\/settings\/letterhead\/(colour|bw)\/image$/],
  // the company stamp and authorised signature (Settings › Letterhead; printed on the Proforma Invoice only)
  ['GET', /^\/settings\/company-images$/],
  ['PUT', /^\/settings\/company-images\/(stamp|signature)$/],
  ['DELETE', /^\/settings\/company-images\/(stamp|signature)$/],
  ['GET', /^\/settings\/company-images\/(stamp|signature)\/image$/],
  ['*', /^\/fx-rate$/],
  ['POST', /^\/fx-rate\/convert$/],
  ['GET', /^\/send-channels$/],
  // quotes: live totals, drafts, issue (with the PDF), the page and e-mail preview, the PDF and sending. Ids of the sample data are not 24 hex characters, so they stay on the sample data.
  ['POST', /^\/quotes\/calculate$/],
  // record a quotation or PI made outside the CRM, keeping its printed number (administrators)
  ['POST', /^\/quotes\/record-existing$/],
  ['POST', /^\/orders\/record-existing$/],
  ['POST', /^\/quotes$/],
  ['GET', /^\/quotes\/[0-9a-f]{24}$/],
  ['*', /^\/quotes\/[0-9a-f]{24}\/draft$/],
  // revise, duplicate, delete a never-issued draft (DELETE /quotes/:id) and discard an open revision draft (DELETE /quotes/:id/draft)
  ['POST', /^\/quotes\/[0-9a-f]{24}\/(revise|duplicate)$/],
  ['DELETE', /^\/quotes\/[0-9a-f]{24}$/],
  // marketing campaigns (the weekly update): list, write, preview, submit / approve / return / pause / resume / test
  ['*', /^\/campaigns(\/[0-9a-f]{24}(\/(submit|return|approve|pause|resume|test))?)?(\?|$)/],
  // orders made from Won quotes, their Proforma Invoice (edit, issue, PDF, send) and status
  ['*', /^\/orders(\?|$)/],
  ['GET', /^\/orders\/[0-9a-f]{24}$/],
  ['PUT', /^\/orders\/[0-9a-f]{24}\/pi$/],
  // the print preview's options, always sent in the order variant, copy, paper, then purpose= (download / print, for the audit log; 27 Dec 2026)
  ['GET', /^\/orders\/[0-9a-f]{24}\/pi\/(document|pdf|preview-pdf)(\?(variant=(colour|bw)|copy=(original|duplicate|triplicate)|paper=letterhead|purpose=(download|print|preview))(&(variant=(colour|bw)|copy=(original|duplicate|triplicate)|paper=letterhead|purpose=(download|print|preview)))*)?$/],
  ['POST', /^\/orders\/[0-9a-f]{24}\/pi\/(issue|send|revise|mark-sent)$/],
  // the e-mail composer's starting point for the issued PI (24 Dec 2026)
  ['GET', /^\/orders\/[0-9a-f]{24}\/pi\/email$/],
  // PI revisions (23 Dec 2026): discard the open one, the page / PDF / e-mail of any revision by number, and the hand-set PI status
  ['DELETE', /^\/orders\/[0-9a-f]{24}\/pi\/draft$/],
  ['GET', /^\/orders\/[0-9a-f]{24}\/pi\/revisions\/\d+\/(document|pdf|preview-pdf)(\?(variant=(colour|bw)|copy=(original|duplicate|triplicate)|paper=letterhead|purpose=(download|print|preview))(&(variant=(colour|bw)|copy=(original|duplicate|triplicate)|paper=letterhead|purpose=(download|print|preview)))*)?$/],
  ['POST', /^\/orders\/[0-9a-f]{24}\/pi\/revisions\/\d+\/send$/],
  ['PATCH', /^\/orders\/[0-9a-f]{24}\/pi\/stage$/],
  ['PATCH', /^\/orders\/[0-9a-f]{24}\/status$/],
  // payments against an issued PI (record, correct, receive / reject, proof, correct a received one) and who still owes what
  ['*', /^\/orders\/[0-9a-f]{24}\/payments(\/[0-9a-f]{24}(\/(receive|reject|proof|correct))?)?$/],
  ['GET', /^\/payments\/outstanding$/],
  // commission agents' commission on orders (administrators)
  ['*', /^\/orders\/[0-9a-f]{24}\/commission(\/payouts(\/[0-9a-f]{24})?)?$/],
  ['GET', /^\/commissions(\?|$)/],
  // stock and lots: mandi purchase, cleaning, lab report, allocation to orders
  ['*', /^\/lots(\?|$)/],
  ['*', /^\/lots\/[0-9a-f]{24}(\/(cleaning|lab-report|allocations(\/[0-9a-f]{24}\/release)?))?$/],
  ['GET', /^\/orders\/[0-9a-f]{24}\/lots$/],
  // domestic dispatch and the tax invoice
  ['GET', /^\/dispatch$/],
  // after dispatch: /correct with a reason, and a file replaced with ?reason=
  ['*', /^\/orders\/[0-9a-f]{24}\/dispatch(\/done|\/correct|\/files\/(weight_slip|lr_copy)(\?reason=[^&]*)?)?$/],
  ['*', /^\/orders\/[0-9a-f]{24}\/invoice(\/(document|pdf|send|email))?(\?(variant=(colour|bw)|copy=(original|duplicate|triplicate)|paper=letterhead|purpose=(download|print|preview))(&(variant=(colour|bw)|copy=(original|duplicate|triplicate)|paper=letterhead|purpose=(download|print|preview)))*)?$/],
  // administrators: the audit log and the daily backups
  ['GET', /^\/audit(\/events)?(\?|$)/],
  ['GET', /^\/backups\/status$/],
  ['POST', /^\/backups\/run$/],
  // a draft quote for every open inquiry that has none
  ['POST', /^\/inquiries\/draft-quotes$/],
  // terms templates of the quote form
  ['*', /^\/terms-templates(\/[0-9a-f]{24})?(\?|$)/],
  // e-mails to buyers from the business mailbox: write, the queue, approve / return
  ['*', /^\/emails(\/[0-9a-f]{24}(\/(approve|return))?)?(\?|$)/],
  // the approval queue, and a draft quote from an inquiry at today's Daily rates
  ['GET', /^\/approvals$/],
  ['POST', /^\/quotes\/[0-9a-f]{24}\/(submit|return|approve)$/],
  ['POST', /^\/inquiries\/[0-9a-f]{24}\/draft-quote$/],
  // the Excel export of the filtered list and the price hint chips of the quote form
  ['GET', /^\/quotes\/export\.xlsx(\?|$)/],
  ['GET', /^\/products\/[0-9a-f]{24}\/price-hints(\?|$)/],
  ['POST', /^\/quotes\/[0-9a-f]{24}\/issue$/],
  ['*', /^\/quotes\/[0-9a-f]{24}\/revisions\/\d+\/(pdf|preview-pdf|render|send|document|email)(\?|$)/],
  // status change, follow-up date, activity log, the dashboard, the team list and the Buyer CRM numbers (routes confirmed in api/src/routes)
  ['PATCH', /^\/quotes\/[0-9a-f]{24}\/(status|followup)$/],
  ['POST', /^\/quotes\/[0-9a-f]{24}\/activities$/],
  ['GET', /^\/dashboard$/],
  ['GET', /^\/team$/],
  ['GET', /^\/buyers\/summary$/],
  ['POST', /^\/buyers\/[0-9a-f]{24}\/activities$/],
  // the CRM-wide search, reports, a buyer's payment figures and the order list as Excel (agent 5's routes, 22 Dec 2026)
  ['GET', /^\/search(\?|$)/],
  ['GET', /^\/reports\/(sales|conversion|payment-speed|lead-cost|pipeline)(\?|$)/],
  // the Quotations / PI dashboards and the CSV exports (23 Dec 2026)
  ['GET', /^\/reports\/(quotations|pis)(\?|$)/],
  ['GET', /^\/exports\/(quotations|pis|payments|buyers)\.csv(\?|$)/],
  ['GET', /^\/buyers\/[0-9a-f]{24}\/payment-stats$/],
  ['GET', /^\/orders\/export\.xlsx(\?|$)/],
  // delivery challan, payment receipt and statement of account (?variant=colour|bw, ?copy=…, ?paper=letterhead, statement ?from&to)
  ['GET', /^\/orders\/[0-9a-f]{24}\/challan\/(document|pdf)(\?|$)/],
  // the export (commercial) invoice and its packing list (23 Dec 2026): state, make, shipment correction, pages and PDFs
  ['*', /^\/orders\/[0-9a-f]{24}\/export-invoice(\/shipment)?$/],
  ['GET', /^\/orders\/[0-9a-f]{24}\/(export-invoice|packing-list)\/(document|pdf)(\?|$)/],
  // the PI payment schedule's live preview and the Bill of Lading card with its release (24 Dec 2026)
  ['POST', /^\/orders\/[0-9a-f]{24}\/pi\/schedule\/preview$/],
  ['*', /^\/orders\/[0-9a-f]{24}\/bl(\/release(\/undo)?)?$/],
  ['GET', /^\/orders\/[0-9a-f]{24}\/payments\/[0-9a-f]{24}\/receipt\/(document|pdf)(\?|$)/],
  ['GET', /^\/buyers\/[0-9a-f]{24}\/statement\/(document|pdf)(\?|$)/],
  // internal files on quotations and PIs (list, upload ?kind=&note=, open, delete), internal PI notes, the team's reminders (23 Dec 2026)
  ['*', /^\/(quotes|orders)\/[0-9a-f]{24}\/attachments(\/[0-9a-f]{24})?(\?|$)/],
  ['*', /^\/orders\/[0-9a-f]{24}\/notes$/],
  ['GET', /^\/reminders$/],
  // Business Memory (23 Dec 2026, administrators): days, a day and its Markdown, export, search, the Today card's counts, entries (add,
  // star / tick / edit / hide, convert)
  ['GET', /^\/journal\/(days|export|search|summary)(\?|$)/],
  ['GET', /^\/journal\/days\/\d{4}-\d{2}-\d{2}(\/markdown)?(\?|$)/],
  ['POST', /^\/journal\/entries$/],
  ['*', /^\/journal\/entries\/[0-9a-f]{24}(\/convert)?$/],
  // the books (23 Dec 2026, accounting part A): chart of accounts, journals (check, approve, reject, reverse), opening balances, periods, catch-up, reports, checks
  ['*', /^\/accounting\/accounts(\/[0-9a-f]{24})?(\?|$)/],
  ['*', /^\/accounting\/journals(\/check|\/[0-9a-f]{24}(\/(approve|reject|reverse))?)?(\?|$)/],
  ['*', /^\/accounting\/opening-balances$/],
  ['*', /^\/accounting\/periods(\/\d{4}-\d{2}\/(lock|unlock|checklist))?$/],
  ['POST', /^\/accounting\/catch-up$/],
  ['GET', /^\/accounting\/(trial-balance|day-book|checks)(\?|$)/],
  ['GET', /^\/accounting\/ledger\/[0-9a-f]{24}(\?|$)/],
  // part B, receivables (23 Dec 2026): customer ledger, ageing, advances, receipt checks, bank list, allocation, bank reassignment; credit / debit notes
  ['GET', /^\/accounting\/customers\/[0-9a-f]{24}\/ledger(\?|$)/],
  ['GET', /^\/accounting\/(receivables|advances|receipts\/checks|receipts\/bank-accounts)(\?|$)/],
  ['POST', /^\/accounting\/receipts\/[0-9a-f]{24}\/[0-9a-f]{24}\/(allocate|bank)$/],
  ['*', /^\/orders\/[0-9a-f]{24}\/credit-notes$/],
  ['GET', /^\/orders\/[0-9a-f]{24}\/credit-notes\/[0-9a-f]{24}\/(document|pdf)(\?|$)/],
  // order costing and profitability (part F, 23 Dec 2026): the sheet, lines, files, preview, import, accept, close / reopen, snapshots, print, Excel;
  // reports, allocations, categories, settings and the quotation margin check
  ['*', /^\/orders\/[0-9a-f]{24}\/profitability(\/(lines(\/[0-9a-f]{24}(\/files(\/[0-9a-f]{24})?)?)?|preview|budget|import|import-candidates|accept|close|reopen|snapshots\/\d+|document|export\.xlsx))?(\?|$)/],
  ['*', /^\/profitability\/(reports\/[a-z_]+|allocations(\/preview)?|allocation-orders|categories(\/[0-9a-f]{24})?|settings|margin-check)(\?|$)/],
  // the simple deal margin of an order (24 Dec 2026): GET and PUT
  ['*', /^\/orders\/[0-9a-f]{24}\/deal-margin(\?|$)/],
  // the books, part E (23 Dec 2026): dashboard, P&L, balance sheet, cash flow, GST registers / GSTR-1 / GSTR-3B (?format=csv|xlsx|html), GST payments,
  // TDS, FX, the Tally export and the year-end close
  ['GET', /^\/accounting\/reports\/(dashboard|pnl|balance-sheet|cash-flow|tds|fx|gst\/(sales-register|purchase-register|gstr1|gstr3b))(\?|$)/],
  ['*', /^\/accounting\/gst-payments$/],
  ['GET', /^\/accounting\/export\/tally(\?|$)/],
  ['*', /^\/accounting\/year-end(\?|$)/],
  // the books, part D (23 Dec 2026): bank accounts, statement import (?preview=1 / mapping), lines, suggestions, match / unmatch / post / undo, delete,
  // reconciliation, bank book, transfers, cash book; expenses (+ submit / approve / reject / post / reverse / bill), the approval limit, recurring
  // templates (+ run), employee advances (+ return), fixed assets (register, depreciation, dispose)
  ['*', /^\/accounting\/bank\/(accounts|transfers|[0-9a-f]{24}\/(import|lines|reconciliation|book)|lines\/[0-9a-f]{24}(\/(suggestions|match|unmatch|post|undo))?|imports\/[0-9a-f]{24})(\?|$)/],
  ['GET', /^\/accounting\/cash-book(\?|$)/],
  ['*', /^\/accounting\/expenses(\/[0-9a-f]{24}(\/(submit|approve|reject|post|reverse|bill))?)?(\?|$)/],
  ['*', /^\/accounting\/expense-settings$/],
  ['*', /^\/accounting\/expense-templates(\/run|\/[0-9a-f]{24})?$/],
  ['*', /^\/accounting\/employee-advances(\/[0-9a-f]{24}(\/return)?)?(\?|$)/],
  ['*', /^\/accounting\/assets(\/register|\/depreciation|\/[0-9a-f]{24}(\/dispose)?)?(\?|$)/],
  // accounting part C (23 Dec 2026): suppliers (+ ledger, open items), purchase bills (+ accounts, lots, calculate, post, attachments), debit
  // notes, supplier payments (+ accounts, approve, reject, cancel, apply-advance), payables, purchase register, price history, inventory
  // valuation, stock adjustments, a lot's books and supplier
  ['*', /^\/accounting\/suppliers(\/[0-9a-f]{24}(\/(ledger|open-items))?)?(\?|$)/],
  ['*', /^\/accounting\/purchase-bills(\/(accounts|lots|calculate)|\/[0-9a-f]{24}(\/(post|attachments(\/[0-9a-f]{24})?))?)?(\?|$)/],
  ['*', /^\/accounting\/purchase-debit-notes(\/[0-9a-f]{24})?(\?|$)/],
  ['*', /^\/accounting\/supplier-payments(\/accounts|\/[0-9a-f]{24}(\/(approve|reject|cancel|apply-advance))?)?(\?|$)/],
  ['*', /^\/accounting\/payment-settings$/],
  ['GET', /^\/accounting\/(payables|purchase-register|purchase-price-history|inventory\/valuation)(\?|$)/],
  ['*', /^\/accounting\/stock-adjustments(\?|$)/],
  ['*', /^\/accounting\/lots\/[0-9a-f]{24}\/(books|supplier)$/],
  // the Documents page (28 Dec 2026): every document PDF kept in S3 (?kind&q&buyer_id&all&limit&offset) and one stored PDF
  ['GET', /^\/documents(\?|$)/],
  ['GET', /^\/documents\/[0-9a-f]{24}\/pdf$/],
];

/** Path of the one-time administrator set-up screen (public). AuthProvider must not auto-request access while it is open. */
export const CREATE_ADMIN_PATH = '/jm-masala-crm-create-admin-user';

/** True when the app talks to the real API (VITE_API_URL set). False = sample-data mode (dev / the explicit demo build). */
export const LIVE_MODE = API_URL !== '';

/** Whether this call is answered by the real API (API_URL is set and the route is live). */
export const isLive = (method: string, path: string): boolean => LIVE_MODE && LIVE_ROUTES.some(([m, rx]) => (m === '*' || m === method) && rx.test(path));

/** A well-formed id that matches the id patterns above; used to ask hasRoute about routes that carry an id. */
export const PROBE_ID = '000000000000000000000000';

/** The signed-in person's role, kept here so hasRoute can answer without React (AuthProvider sets it; null = nobody / not loaded yet). */
let currentRole: Role | null = null;
/** Called by AuthProvider whenever the profile changes. */
export const setCurrentRole = (role: Role | null): void => { currentRole = role; };

/**
 * Whether a screen may offer a feature that calls this route: the route must exist (always in sample-data mode; in live mode only when
 * it is in LIVE_ROUTES) AND the signed-in person's role may call it (lib/roles.ts, a mirror of the API's route table). Screens use it to
 * hide controls whose route does not exist yet or that the role cannot use. Before the profile is loaded the role check is skipped.
 * @example hasRoute('PATCH', `/quotes/${PROBE_ID}/status`)
 */
export const hasRoute = (method: string, path: string): boolean => (!LIVE_MODE || isLive(method, path)) && (currentRole === null || roleMayCall(currentRole, method, path));
