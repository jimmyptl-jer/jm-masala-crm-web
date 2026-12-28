/**
 * Who may do what in the app (the owner's split, 22 Dec 2026). The API decides (jm-masala-crm-api src/auth/roles.ts holds the real
 * table and removes money from warehouse answers); this file only mirrors it so screens hide what a role cannot use.
 *   admin      everything.
 *   sales      buyers, inquiries, quotes, samples, follow-ups, campaigns; orders / PIs, payments it reports, stock and dispatch as before.
 *   accounts   payments (record and confirm), outstanding, tax invoices, receipts, statements, commission payouts; reads buyers and orders.
 *   warehouse  stock and lots (no purchase rate), lab reports, dispatch, delivery challans; reads the orders it dispatches. No money at all.
 *   auditor    the CA (owner, 23 Dec 2026): reads the books and accounting reports, cost included; changes nothing; sees only Accounting.
 * Never write `role !== 'admin'` to mean "sales": ask a function below.
 * Used by lib/config.ts (hasRoute), auth/AuthProvider.tsx (RequireRole), router.tsx and components/settings/UsersPanel.tsx.
 */
import type { Role } from '@/lib/types';

/** Every role, in the order the users screen offers them. */
export const ROLES: readonly Role[] = ['admin', 'sales', 'accounts', 'warehouse', 'auditor'];

/** Groups of roles that share a right (each includes admin). Same names as the API's. */
export const G = {
  all: ['admin', 'sales', 'accounts', 'warehouse'],
  admin: ['admin'],
  sales: ['admin', 'sales'],
  office: ['admin', 'sales', 'accounts'],
  accounts: ['admin', 'accounts'],
  warehouse: ['admin', 'sales', 'warehouse'],
  challan: ['admin', 'accounts', 'warehouse'],
  /** reading the books and accounting reports, cost included (admin, accounts, the CA's read-only auditor) */
  books: ['admin', 'accounts', 'auditor'],
  /** keeping the books: vouchers, manual journals, period checklist (the auditor only reads) */
  bookkeeping: ['admin', 'accounts'],
  /** every signed-in role, the auditor included: only the person's own profile, sign-out and password */
  everyone: ['admin', 'sales', 'accounts', 'warehouse', 'auditor'],
} as const satisfies Record<string, readonly Role[]>;

const has = (group: readonly Role[], role: Role | null | undefined): boolean => !!role && group.includes(role);

/** Display name of each role. */
export const ROLE_LABEL: Record<Role, string> = { admin: 'Admin', sales: 'Sales', accounts: 'Accounts', warehouse: 'Warehouse', auditor: 'Auditor (CA, read-only)' };
/** One line on what each role may do (the users screen shows it under the role picker). */
export const ROLE_DESCRIPTION: Record<Role, string> = {
  admin: 'Everything: settings, users, approvals, purchase cost and margin.',
  sales: 'Buyers, inquiries, quotes, samples, follow-ups and campaigns. No cost, margin or settings.',
  accounts: 'Payments, outstanding, tax invoices, statements and commission payouts. Reads buyers and orders.',
  warehouse: 'Stock, purchases, lab reports, dispatch and delivery challans. Sees no prices or amounts.',
  auditor: 'The CA: reads the books, ledgers and accounting reports, cost included. Changes nothing and sees nothing outside Accounting.',
};

export const isAdmin = (role: Role | null | undefined): boolean => role === 'admin';
/** Purchase cost and margin: administrators only. */
export const canSeeCost = isAdmin;
/** Prices, rates, PI and invoice values, payments: everyone but warehouse. */
export const canSeeMoney = (role: Role | null | undefined): boolean => has(G.office, role);
/** Create and change buyers, inquiries, quotes, samples, campaigns, e-mails. */
export const canSell = (role: Role | null | undefined): boolean => has(G.sales, role);
/** Same as canSell: quotes are sales work. */
export const canEditQuotes = canSell;
/** Read buyers. */
export const canReadBuyers = (role: Role | null | undefined): boolean => has(G.office, role);
/** Record a payment (sales reports it, accounts records it). */
export const canRecordPayments = (role: Role | null | undefined): boolean => has(G.office, role);
/** Mark a payment received or reject it. */
export const canConfirmPayments = (role: Role | null | undefined): boolean => has(G.accounts, role);
/** Make the GST tax invoice. */
export const canIssueInvoice = (role: Role | null | undefined): boolean => has(G.accounts, role);
/** See commission and record payouts (setting it stays admin-only). */
export const canSeeCommission = (role: Role | null | undefined): boolean => has(G.accounts, role);
/** Fill in dispatch details (truck, driver, LR, e-way bill, weight, files) and mark dispatched. */
export const canDispatch = (role: Role | null | undefined): boolean => has(G.warehouse, role);
/** Stock and lots. */
export const canHandleStock = (role: Role | null | undefined): boolean => has(G.warehouse, role);
/** Print the delivery challan. */
export const canPrintChallan = (role: Role | null | undefined): boolean => has(G.challan, role);
/** Print the receipt of a received payment. */
export const canPrintReceipt = (role: Role | null | undefined): boolean => has(G.accounts, role);
/** Print a buyer's statement of account. */
export const canPrintStatement = (role: Role | null | undefined): boolean => has(G.accounts, role);
/** Read the books and accounting reports (admin, accounts, auditor). */
export const canReadBooks = (role: Role | null | undefined): boolean => has(G.books, role);
/** Enter manual journals and tick the month-end checklist (admin, accounts). */
export const canKeepBooks = (role: Role | null | undefined): boolean => has(G.bookkeeping, role);

/** The screen a role lands on (the Today screen is sales work). */
export const homePath = (role: Role | null | undefined): string => (role === 'accounts' ? '/payments' : role === 'warehouse' ? '/dispatch' : role === 'auditor' ? '/accounting' : '/');

// ---- the API route table, mirrored for hasRoute ---------------------------------------------------------------------------------------

type Row = readonly [method: string, path: string, roles: readonly Role[]];

/** Same rows and order as ROUTE_POLICY in the API (first match wins; `:x` one segment; trailing `/*` = anything below). */
const ROUTES: readonly Row[] = [
  // deleting a record for good: administrators only, before the wider rows of the same paths
  ['DELETE', '/quotes/:id/permanent', G.admin], ['DELETE', '/orders/:id/permanent', G.admin], ['DELETE', '/inquiries/:id/permanent', G.admin],
  ['DELETE', '/samples/:id/permanent', G.admin], ['DELETE', '/buyers/:id/permanent', G.admin],
  ['DELETE', '/partners/:id/permanent', G.admin], ['DELETE', '/accounting/suppliers/:id/permanent', G.admin],
  ['GET', '/me', G.everyone], ['POST', '/auth/logout', G.everyone], ['POST', '/auth/password', G.everyone],
  ['GET', '/team', G.all], ['GET', '/send-channels', G.all], ['GET', '/settings', G.all],
  ['GET', '/fx-rate', G.office], ['POST', '/fx-rate/convert', G.office],
  ['PUT', '/fx-rate', G.admin], ['PUT', '/settings', G.admin], ['PUT', '/settings/letterhead-print', G.admin],
  ['*', '/settings/letterhead', G.admin], ['*', '/settings/letterhead/*', G.admin],
  ['*', '/settings/company-images', G.admin], ['*', '/settings/company-images/*', G.admin],
  ['*', '/users/*', G.admin], ['*', '/users', G.admin],
  ['*', '/audit/*', G.admin], ['*', '/audit', G.admin], ['*', '/backups/*', G.admin],
  ['*', '/price-calculator/*', G.admin], ['*', '/price-calculator', G.admin],
  ['GET', '/search', G.all],
  ['GET', '/reports/quotations', G.sales], ['GET', '/exports/quotations.csv', G.sales],
  ['GET', '/exports/pis.csv', G.office], ['GET', '/exports/payments.csv', G.office], ['GET', '/exports/buyers.csv', G.office],
  ['GET', '/reports/*', G.office],
  ['GET', '/orders/export.xlsx', G.office],
  ['*', '/buyers/:id/statement/*', G.accounts], ['*', '/buyers/:id/statement', G.accounts],
  ['GET', '/buyers/:id/payment-stats', G.office],
  ['GET', '/buyers/summary', G.office],
  ['GET', '/buyers', G.office], ['GET', '/buyers/:id', G.office],
  ['*', '/buyers', G.sales], ['*', '/buyers/*', G.sales],
  ['*', '/statements/*', G.accounts], ['*', '/statements', G.accounts],
  ['GET', '/partners', G.all], ['GET', '/partners/:id', G.all],
  ['*', '/partners', G.sales], ['*', '/partners/*', G.sales],
  ['*', '/inquiries', G.sales], ['*', '/inquiries/*', G.sales],
  ['*', '/samples', G.sales], ['*', '/samples/*', G.sales],
  ['*', '/emails', G.sales], ['*', '/emails/*', G.sales],
  ['*', '/inbox', G.sales], ['*', '/inbox/*', G.sales],
  ['*', '/campaigns', G.sales], ['*', '/campaigns/*', G.sales],
  ['GET', '/terms-templates', G.sales], ['*', '/terms-templates', G.admin], ['*', '/terms-templates/*', G.admin],
  // recording a quotation made outside the CRM, keeping its printed number: administrators only
  // a quotation's internal files: only an administrator deletes (23 Dec 2026)
  ['DELETE', '/quotes/:id/attachments/:aid', G.admin],
  ['POST', '/quotes/record-existing', G.admin],
  // the preview as the real PDF (28 Dec 2026): who reads the revision's page
  ['GET', '/quotes/:id/revisions/:rev/preview-pdf', G.sales],
  ['*', '/quotes', G.sales], ['*', '/quotes/*', G.sales],
  // the Documents page (28 Dec 2026): every role; the API lists only the kinds of document the role may open
  ['GET', '/documents', G.everyone], ['GET', '/documents/:id/pdf', G.everyone],
  ['GET', '/approvals', G.sales],
  ['GET', '/dashboard', G.sales],
  ['GET', '/price-list', G.sales],
  ['GET', '/reminders', G.office],
  // Business Memory, the owner's daily notes (23 Dec 2026): administrators only
  ['*', '/journal', G.admin], ['*', '/journal/*', G.admin],
  ['GET', '/products', G.all], ['GET', '/products/:id', G.all],
  ['GET', '/products/:id/rate-history', G.sales], ['GET', '/products/:id/price-hints', G.sales],
  ['GET', '/products/:id/history', G.all],
  ['*', '/products', G.admin], ['*', '/products/*', G.admin], ['PUT', '/daily-rates', G.admin],
  // recording a PI made outside the CRM, keeping its printed number: administrators only
  ['POST', '/orders/record-existing', G.admin],
  ['GET', '/commissions', G.accounts],
  ['GET', '/orders/:id/commission', G.accounts],
  ['POST', '/orders/:id/commission/payouts', G.accounts], ['DELETE', '/orders/:id/commission/payouts/:pid', G.accounts],
  ['*', '/orders/:id/commission/*', G.admin], ['*', '/orders/:id/commission', G.admin],
  ['GET', '/payments/outstanding', G.office],
  ['POST', '/orders/:id/payments/:pid/receive', G.accounts], ['POST', '/orders/:id/payments/:pid/reject', G.accounts], ['POST', '/orders/:id/payments/:pid/correct', G.accounts],
  ['*', '/orders/:id/payments/:pid/receipt/*', G.accounts], ['*', '/orders/:id/payments/:pid/receipt', G.accounts],
  ['*', '/receipts/*', G.accounts], ['*', '/receipts', G.accounts],
  ['*', '/orders/:id/payments', G.office], ['*', '/orders/:id/payments/*', G.office],
  ['POST', '/orders/:id/invoice', G.accounts],
  ['*', '/orders/:id/invoice/*', G.office],
  // credit and debit notes to the customer against the tax invoice (part B, 23 Dec 2026)
  ['POST', '/orders/:id/credit-notes', G.bookkeeping],
  ['GET', '/orders/:id/credit-notes', G.books], ['GET', '/orders/:id/credit-notes/*', G.books],
  // the export (commercial) invoice and its packing list (23 Dec 2026)
  // order costing and profitability (part F, 23 Dec 2026): cost and profit for the books roles only; reopen, categories, settings, margin check admin
  ['POST', '/orders/:id/profitability/reopen', G.admin],
  ['GET', '/orders/:id/profitability', G.books], ['GET', '/orders/:id/profitability/*', G.books],
  ['*', '/orders/:id/profitability', G.bookkeeping], ['*', '/orders/:id/profitability/*', G.bookkeeping],
  ['GET', '/profitability/margin-check', G.admin],
  ['GET', '/profitability/categories', G.books], ['*', '/profitability/categories', G.admin], ['*', '/profitability/categories/*', G.admin],
  ['PUT', '/profitability/settings', G.admin],
  ['GET', '/profitability/*', G.books], ['*', '/profitability/*', G.bookkeeping],
  // the simple deal margin (24 Dec 2026): read the books roles, change admin and accounts
  ['GET', '/orders/:id/deal-margin', G.books], ['*', '/orders/:id/deal-margin', G.bookkeeping],
  ['POST', '/orders/:id/export-invoice', G.accounts], ['POST', '/orders/:id/export-invoice/shipment', G.accounts],
  ['GET', '/orders/:id/export-invoice', G.all],
  ['*', '/orders/:id/export-invoice/*', G.office],
  ['GET', '/orders/:id/packing-list/*', G.all],
  // the Bill of Lading and the release of the original (24 Dec 2026): admin and accounts; the schedule preview: whoever edits a PI
  ['POST', '/orders/:id/bl/release/undo', G.admin],
  ['*', '/orders/:id/bl', G.accounts], ['*', '/orders/:id/bl/*', G.accounts],
  ['POST', '/orders/:id/pi/schedule/preview', G.sales],
  ['*', '/orders/:id/challan/*', G.challan], ['*', '/orders/:id/challan', G.challan],
  ['GET', '/dispatch', G.all],
  ['GET', '/orders/:id/dispatch', G.all], ['GET', '/orders/:id/dispatch/files/:kind', G.all],
  ['*', '/orders/:id/dispatch', G.warehouse], ['*', '/orders/:id/dispatch/*', G.warehouse],
  ['GET', '/orders/:id/lots', G.warehouse],
  ['*', '/lots', G.warehouse], ['*', '/lots/*', G.warehouse],
  // a PI's internal files (warehouse: COA and specification only) and its internal notes (never warehouse)
  ['GET', '/orders/:id/attachments', G.all], ['GET', '/orders/:id/attachments/:aid', G.all],
  ['POST', '/orders/:id/attachments', G.sales], ['DELETE', '/orders/:id/attachments/:aid', G.admin],
  ['*', '/orders/:id/notes', G.office],
  ['GET', '/orders/:id/pi/document', G.office], ['GET', '/orders/:id/pi/pdf', G.office],
  ['GET', '/orders/:id/pi/revisions/:rev/document', G.office], ['GET', '/orders/:id/pi/revisions/:rev/pdf', G.office],
  ['GET', '/orders/:id/pi/preview-pdf', G.office], ['GET', '/orders/:id/pi/revisions/:rev/preview-pdf', G.office],
  ['POST', '/orders/:id/pi/issue', G.admin],
  // revisions of an issued PI (revisions only since 23 Dec 2026): administrators open, issue and discard them
  ['POST', '/orders/:id/pi/revise', G.admin], ['DELETE', '/orders/:id/pi/draft', G.admin],
  // the hand-set PI status (Processing, Ready for dispatch): the stock roles too
  ['PATCH', '/orders/:id/pi/stage', G.warehouse],
  ['GET', '/orders', G.all], ['GET', '/orders/:id', G.all],
  ['*', '/orders', G.sales], ['*', '/orders/*', G.sales],

  // the books (23 Dec 2026): reads for admin, accounts and the auditor; writes as listed
  ['POST', '/accounting/accounts', G.admin], ['PATCH', '/accounting/accounts/:id', G.admin],
  ['POST', '/accounting/journals', G.bookkeeping], ['POST', '/accounting/journals/check', G.bookkeeping],
  ['POST', '/accounting/journals/:id/approve', G.admin], ['POST', '/accounting/journals/:id/reject', G.admin], ['POST', '/accounting/journals/:id/reverse', G.admin],
  ['POST', '/accounting/opening-balances', G.admin],
  ['POST', '/accounting/periods/:ym/lock', G.admin], ['POST', '/accounting/periods/:ym/unlock', G.admin], ['PUT', '/accounting/periods/:ym/checklist', G.bookkeeping],
  ['POST', '/accounting/catch-up', G.admin],
  ['GET', '/accounting/accounts', G.books], ['GET', '/accounting/journals', G.books], ['GET', '/accounting/journals/:id', G.books],
  ['GET', '/accounting/opening-balances', G.books], ['GET', '/accounting/periods', G.books],
  ['GET', '/accounting/trial-balance', G.books], ['GET', '/accounting/ledger/:accountId', G.books], ['GET', '/accounting/day-book', G.books], ['GET', '/accounting/checks', G.books],
  // part B, receivables (23 Dec 2026)
  ['GET', '/accounting/customers/:buyerId/ledger', G.books], ['GET', '/accounting/receivables', G.books], ['GET', '/accounting/advances', G.books],
  ['GET', '/accounting/receipts/checks', G.books], ['GET', '/accounting/receipts/bank-accounts', G.bookkeeping],
  ['POST', '/accounting/receipts/:orderId/:paymentId/allocate', G.bookkeeping], ['POST', '/accounting/receipts/:orderId/:paymentId/bank', G.bookkeeping],
  // part E: reports read by the books roles; the GST payment is bookkeeping; the year-end close administrators only
  ['GET', '/accounting/reports/dashboard', G.books], ['GET', '/accounting/reports/pnl', G.books], ['GET', '/accounting/reports/balance-sheet', G.books],
  ['GET', '/accounting/reports/cash-flow', G.books], ['GET', '/accounting/reports/gst/*', G.books], ['GET', '/accounting/reports/tds', G.books],
  ['GET', '/accounting/reports/fx', G.books], ['GET', '/accounting/export/tally', G.books],
  ['GET', '/accounting/gst-payments', G.books], ['POST', '/accounting/gst-payments', G.bookkeeping],
  ['GET', '/accounting/year-end', G.books], ['POST', '/accounting/year-end', G.admin],
  // part D, banking, expenses, employee advances, fixed assets (same rows as the API)
  ['POST', '/accounting/bank/lines/:id/undo', G.admin],
  ['POST', '/accounting/expenses/:id/approve', G.admin], ['POST', '/accounting/expenses/:id/reject', G.admin], ['POST', '/accounting/expenses/:id/post', G.admin], ['POST', '/accounting/expenses/:id/reverse', G.admin],
  ['PUT', '/accounting/expense-settings', G.admin], ['POST', '/accounting/assets/depreciation', G.admin], ['POST', '/accounting/assets/:id/dispose', G.admin],
  ['GET', '/accounting/bank/*', G.books], ['*', '/accounting/bank/*', G.bookkeeping], ['GET', '/accounting/cash-book', G.books],
  ['GET', '/accounting/expenses', G.books], ['GET', '/accounting/expenses/*', G.books], ['*', '/accounting/expenses', G.bookkeeping], ['*', '/accounting/expenses/*', G.bookkeeping],
  ['GET', '/accounting/expense-settings', G.books],
  ['GET', '/accounting/expense-templates', G.books], ['*', '/accounting/expense-templates', G.bookkeeping], ['*', '/accounting/expense-templates/*', G.bookkeeping],
  ['GET', '/accounting/employee-advances', G.books], ['GET', '/accounting/employee-advances/*', G.books], ['*', '/accounting/employee-advances', G.bookkeeping], ['*', '/accounting/employee-advances/*', G.bookkeeping],
  ['GET', '/accounting/assets', G.books], ['GET', '/accounting/assets/*', G.books], ['*', '/accounting/assets', G.bookkeeping], ['*', '/accounting/assets/*', G.bookkeeping],
  // part C: suppliers, purchase bills and debit notes, supplier payments (approve / reject / cancel: admin), payables, purchase register,
  // price history, inventory valuation, stock adjustments, a lot's books and supplier
  ['POST', '/accounting/supplier-payments/:id/approve', G.admin], ['POST', '/accounting/supplier-payments/:id/reject', G.admin], ['POST', '/accounting/supplier-payments/:id/cancel', G.admin],
  // the supplier payment approval limit (24 Dec 2026): administrators only
  ['*', '/accounting/payment-settings', G.admin],
  ['GET', '/accounting/suppliers', G.books], ['GET', '/accounting/suppliers/*', G.books], ['*', '/accounting/suppliers', G.bookkeeping], ['*', '/accounting/suppliers/*', G.bookkeeping],
  ['GET', '/accounting/lots/:id/books', G.books], ['PUT', '/accounting/lots/:id/supplier', G.bookkeeping],
  ['GET', '/accounting/purchase-bills', G.books], ['GET', '/accounting/purchase-bills/*', G.books], ['*', '/accounting/purchase-bills', G.bookkeeping], ['*', '/accounting/purchase-bills/*', G.bookkeeping],
  ['GET', '/accounting/purchase-debit-notes', G.books], ['GET', '/accounting/purchase-debit-notes/*', G.books], ['POST', '/accounting/purchase-debit-notes', G.bookkeeping],
  ['GET', '/accounting/supplier-payments', G.books], ['GET', '/accounting/supplier-payments/*', G.books], ['POST', '/accounting/supplier-payments', G.bookkeeping], ['POST', '/accounting/supplier-payments/:id/apply-advance', G.bookkeeping],
  ['GET', '/accounting/payables', G.books], ['GET', '/accounting/purchase-register', G.books], ['GET', '/accounting/purchase-price-history', G.books],
  ['GET', '/accounting/inventory/valuation', G.books], ['GET', '/accounting/stock-adjustments', G.books], ['POST', '/accounting/stock-adjustments', G.bookkeeping],
  // KEEP LAST. Any other /accounting route (list yours ABOVE this line): reads for the books roles, every write administrators only
  ['GET', '/accounting/*', G.books], ['*', '/accounting/*', G.admin],
];

const compiled = ROUTES.map(([method, path, roles]) => {
  const wild = path.endsWith('/*');
  const body = (wild ? path.slice(0, -2) : path).split('/').map((s) => (s.startsWith(':') ? '[^/]+' : s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('/');
  return { method, rx: new RegExp(`^${body}${wild ? '/.+' : ''}/?$`), roles };
});

/** Whether this role may call this API route (path may carry a query string). Unknown routes: admin and sales, as the API. */
export function roleMayCall(role: Role | null | undefined, method: string, path: string): boolean {
  const p = path.split('?')[0]!;
  const m = method.toUpperCase();
  const hit = compiled.find((r) => (r.method === '*' || m === '*' || r.method === m) && r.rx.test(p));
  return has(hit ? hit.roles : G.sales, role);
}
