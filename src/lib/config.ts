/**
 * The single switch that turns login off (AUTH_BYPASS). Read from the build-time variable VITE_AUTH_BYPASS.
 * Imported by auth/AuthProvider.tsx, components/Layout.tsx, lib/api.ts and pages/Login.tsx; each documents
 * what it does differently. Calls no API.
 */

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
  ['POST', /^\/auth\/(login|logout|forgot|reset|password)$/],
  ['GET', /^\/me$/],
  ['*', /^\/buyers(\/[0-9a-f]{24})?(\?|$)/],
  ['GET', /^\/quotes(\?|$)/],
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
  ['PUT', /^\/daily-rates$/],
  ['GET', /^\/price-list$/],
  // settings, today's dollar rate and what the server can send itself
  ['GET', /^\/settings$/],
  ['PUT', /^\/settings$/],
  ['PUT', /^\/settings\/letterhead-print$/],
  ['*', /^\/fx-rate$/],
  ['GET', /^\/send-channels$/],
  // quotes: live totals, drafts, issue (with the PDF), the page and e-mail preview, the PDF and sending. Ids of the sample data are not 24 hex characters, so they stay on the sample data.
  ['POST', /^\/quotes\/calculate$/],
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
  ['GET', /^\/orders\/[0-9a-f]{24}\/pi\/(document|pdf)(\?paper=letterhead)?$/],
  ['POST', /^\/orders\/[0-9a-f]{24}\/pi\/(issue|send)$/],
  ['PATCH', /^\/orders\/[0-9a-f]{24}\/status$/],
  // payments against an issued PI (record, correct, receive / reject, proof) and who still owes what
  ['*', /^\/orders\/[0-9a-f]{24}\/payments(\/[0-9a-f]{24}(\/(receive|reject|proof))?)?$/],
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
  ['*', /^\/orders\/[0-9a-f]{24}\/dispatch(\/done|\/files\/(weight_slip|lr_copy))?$/],
  ['*', /^\/orders\/[0-9a-f]{24}\/invoice(\/(document|pdf|send))?(\?paper=letterhead)?$/],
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
  ['*', /^\/quotes\/[0-9a-f]{24}\/revisions\/\d+\/(pdf|render|send|document)(\?|$)/],
  // status change, follow-up date, activity log, the dashboard, the team list and the Buyer CRM numbers (routes confirmed in api/src/routes)
  ['PATCH', /^\/quotes\/[0-9a-f]{24}\/(status|followup)$/],
  ['POST', /^\/quotes\/[0-9a-f]{24}\/activities$/],
  ['GET', /^\/dashboard$/],
  ['GET', /^\/team$/],
  ['GET', /^\/buyers\/summary$/],
  ['POST', /^\/buyers\/[0-9a-f]{24}\/activities$/],
];

/** Path of the one-time administrator set-up screen (public). AuthProvider must not auto-request access while it is open. */
export const CREATE_ADMIN_PATH = '/jm-masala-crm-create-admin-user';

/** True when the app talks to the real API (VITE_API_URL set). False = sample-data mode (dev / the explicit demo build). */
export const LIVE_MODE = API_URL !== '';

/** Whether this call is answered by the real API (API_URL is set and the route is live). */
export const isLive = (method: string, path: string): boolean => LIVE_MODE && LIVE_ROUTES.some(([m, rx]) => (m === '*' || m === method) && rx.test(path));

/** A well-formed id that matches the id patterns above; used to ask hasRoute about routes that carry an id. */
export const PROBE_ID = '000000000000000000000000';

/**
 * Whether a screen may offer a feature that calls this route: always in sample-data mode, and in live mode only when the route is
 * in LIVE_ROUTES. Screens use it to hide controls whose API route does not exist yet; adding the route to LIVE_ROUTES turns them on.
 * @example hasRoute('PATCH', `/quotes/${PROBE_ID}/status`)
 */
export const hasRoute = (method: string, path: string): boolean => !LIVE_MODE || isLive(method, path);
