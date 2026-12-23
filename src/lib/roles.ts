/**
 * Who may do what in the app (the owner's split, 22 Dec 2026). The API decides (jm-masala-crm-api src/auth/roles.ts holds the real
 * table and removes money from warehouse answers); this file only mirrors it so screens hide what a role cannot use.
 *   admin      everything.
 *   sales      buyers, inquiries, quotes, samples, follow-ups, campaigns; orders / PIs, payments it reports, stock and dispatch as before.
 *   accounts   payments (record and confirm), outstanding, tax invoices, receipts, statements, commission payouts; reads buyers and orders.
 *   warehouse  stock and lots (no purchase rate), lab reports, dispatch, delivery challans; reads the orders it dispatches. No money at all.
 * Never write `role !== 'admin'` to mean "sales": ask a function below.
 * Used by lib/config.ts (hasRoute), auth/AuthProvider.tsx (RequireRole), router.tsx and components/settings/UsersPanel.tsx.
 */
import type { Role } from '@/lib/types';

/** Every role, in the order the users screen offers them. */
export const ROLES: readonly Role[] = ['admin', 'sales', 'accounts', 'warehouse'];

/** Groups of roles that share a right (each includes admin). Same names as the API's. */
export const G = {
  all: ['admin', 'sales', 'accounts', 'warehouse'],
  admin: ['admin'],
  sales: ['admin', 'sales'],
  office: ['admin', 'sales', 'accounts'],
  accounts: ['admin', 'accounts'],
  warehouse: ['admin', 'sales', 'warehouse'],
  challan: ['admin', 'accounts', 'warehouse'],
} as const satisfies Record<string, readonly Role[]>;

const has = (group: readonly Role[], role: Role | null | undefined): boolean => !!role && group.includes(role);

/** Display name of each role. */
export const ROLE_LABEL: Record<Role, string> = { admin: 'Admin', sales: 'Sales', accounts: 'Accounts', warehouse: 'Warehouse' };
/** One line on what each role may do (the users screen shows it under the role picker). */
export const ROLE_DESCRIPTION: Record<Role, string> = {
  admin: 'Everything: settings, users, approvals, purchase cost and margin.',
  sales: 'Buyers, inquiries, quotes, samples, follow-ups and campaigns. No cost, margin or settings.',
  accounts: 'Payments, outstanding, tax invoices, statements and commission payouts. Reads buyers and orders.',
  warehouse: 'Stock, purchases, lab reports, dispatch and delivery challans. Sees no prices or amounts.',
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

/** The screen a role lands on (the Today screen is sales work). */
export const homePath = (role: Role | null | undefined): string => (role === 'accounts' ? '/payments' : role === 'warehouse' ? '/dispatch' : '/');

// ---- the API route table, mirrored for hasRoute ---------------------------------------------------------------------------------------

type Row = readonly [method: string, path: string, roles: readonly Role[]];

/** Same rows and order as ROUTE_POLICY in the API (first match wins; `:x` one segment; trailing `/*` = anything below). */
const ROUTES: readonly Row[] = [
  ['GET', '/me', G.all], ['POST', '/auth/logout', G.all], ['POST', '/auth/password', G.all],
  ['GET', '/team', G.all], ['GET', '/send-channels', G.all], ['GET', '/settings', G.all],
  ['GET', '/fx-rate', G.office],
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
  ['*', '/quotes', G.sales], ['*', '/quotes/*', G.sales],
  ['GET', '/approvals', G.sales],
  ['GET', '/dashboard', G.sales],
  ['GET', '/price-list', G.sales],
  ['GET', '/reminders', G.office],
  ['GET', '/products', G.all], ['GET', '/products/:id', G.all],
  ['GET', '/products/:id/rate-history', G.sales], ['GET', '/products/:id/price-hints', G.sales],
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
  ['POST', '/orders/:id/pi/issue', G.admin],
  // revisions of an issued PI (revisions only since 23 Dec 2026): administrators open, issue and discard them
  ['POST', '/orders/:id/pi/revise', G.admin], ['DELETE', '/orders/:id/pi/draft', G.admin],
  // the hand-set PI status (Processing, Ready for dispatch): the stock roles too
  ['PATCH', '/orders/:id/pi/stage', G.warehouse],
  ['GET', '/orders', G.all], ['GET', '/orders/:id', G.all],
  ['*', '/orders', G.sales], ['*', '/orders/*', G.sales],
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
