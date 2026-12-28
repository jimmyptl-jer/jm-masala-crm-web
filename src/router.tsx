/**
 * Route table for the whole SPA, built with react-router's createBrowserRouter (see `router` below).
 * Maps URLs to screens in src/pages and wraps them in the auth guards (RequireAuth, RequireAdmin) and
 * Layout from auth/AuthProvider.tsx and components/Layout.tsx. Implements the navigation map of SRS section 8 and
 * the admin-only rule of FR-04. Calls no API itself. In AUTH_BYPASS mode (lib/config.ts, sample-data mode only) /login simply
 * redirects to / and RequireAuth lets everyone in. The private screens are lazy-loaded (code splitting); Layout shows a
 * spinner in the content area while a screen's code loads.
 */

import { lazy } from 'react';
import { createBrowserRouter, Navigate, Outlet } from 'react-router-dom';
import { RequireAdmin, RequireAuth, RequireRole } from '@/auth/AuthProvider';
import { Layout } from '@/components/Layout';
import { CREATE_ADMIN_PATH } from '@/lib/config';
import { G } from '@/lib/roles';
import CreateAdmin from '@/pages/CreateAdmin';
import Login from '@/pages/Login';
import SignUp from '@/pages/SignUp';
import ResetPassword from '@/pages/ResetPassword';

/** Screens are loaded on first visit (code splitting), so the first page load only carries the shell and the sign-in screens. */
const QuoteForm = lazy(() => import('@/pages/QuoteForm'));
const QuoteTemplate = lazy(() => import('@/pages/QuoteTemplate'));
const Settings = lazy(() => import('@/pages/Settings'));
const Payments = lazy(() => import('@/pages/Payments'));
const ProformaInvoices = lazy(() => import('@/pages/ProformaInvoices'));
const Commissions = lazy(() => import('@/pages/Commissions'));
const Dispatch = lazy(() => import('@/pages/Dispatch'));
const Stock = lazy(() => import('@/pages/Stock'));
const LotDetail = lazy(() => import('@/pages/LotDetail'));
const AuditLog = lazy(() => import('@/pages/AuditLog'));
const PartnerDetail = lazy(() => import('@/pages/PartnerDetail'));
const ProductEdit = lazy(() => import('@/pages/ProductEdit'));
const QuoteDetail = lazy(() => import('@/pages/QuoteDetail'));
const Quotes = lazy(() => import('@/pages/Quotes'));
const Approvals = lazy(() => import('@/pages/Approvals'));
const Campaigns = lazy(() => import('@/pages/Campaigns'));
const Pipeline = lazy(() => import('@/pages/Pipeline'));
const Buyers = lazy(() => import('@/pages/Buyers'));
const BuyerDetail = lazy(() => import('@/pages/BuyerDetail'));
const Products = lazy(() => import('@/pages/Products'));
const ProductDetail = lazy(() => import('@/pages/ProductDetail'));
const DailyRatesPage = lazy(() => import('@/pages/DailyRatesPage'));
const Partners = lazy(() => import('@/pages/Partners'));
const Inquiries = lazy(() => import('@/pages/Inquiries'));
const InquiryDetail = lazy(() => import('@/pages/InquiryDetail'));
const InquiryEdit = lazy(() => import('@/pages/InquiryEdit'));
const Samples = lazy(() => import('@/pages/Samples'));
const SampleDetail = lazy(() => import('@/pages/SampleDetail'));
const SampleEdit = lazy(() => import('@/pages/SampleEdit'));
const Followups = lazy(() => import('@/pages/Followups'));
const Orders = lazy(() => import('@/pages/Orders'));
const OrderDetail = lazy(() => import('@/pages/OrderDetail'));
const Today = lazy(() => import('@/pages/Today'));
const Reports = lazy(() => import('@/pages/Reports'));
const Search = lazy(() => import('@/pages/Search'));
const RecordExisting = lazy(() => import('@/pages/RecordExisting'));
// the Documents page: every document PDF kept in S3 (28 Dec 2026)
const Documents = lazy(() => import('@/pages/Documents'));
// Business Memory, the owner's daily notes (23 Dec 2026): administrators only
const BusinessMemory = lazy(() => import('@/pages/BusinessMemory'));
// the books (owner, 23 Dec 2026): pages under /accounting; each accounting part adds its own lazy page here
const AccountingDashboard = lazy(() => import('@/pages/accounting/AccountingDashboard'));
const ChartOfAccounts = lazy(() => import('@/pages/accounting/ChartOfAccounts'));
const Journals = lazy(() => import('@/pages/accounting/Journals'));
const JournalNew = lazy(() => import('@/pages/accounting/JournalNew'));
const JournalDetail = lazy(() => import('@/pages/accounting/JournalDetail'));
const Ledger = lazy(() => import('@/pages/accounting/Ledger'));
const TrialBalance = lazy(() => import('@/pages/accounting/TrialBalance'));
const DayBook = lazy(() => import('@/pages/accounting/DayBook'));
const Periods = lazy(() => import('@/pages/accounting/Periods'));
const OpeningBalances = lazy(() => import('@/pages/accounting/OpeningBalances'));
const AccountingChecks = lazy(() => import('@/pages/accounting/Checks'));
// part B: receivables
const Receivables = lazy(() => import('@/pages/accounting/Receivables'));
const Advances = lazy(() => import('@/pages/accounting/Advances'));
const CustomerLedger = lazy(() => import('@/pages/accounting/CustomerLedger'));
// order costing and profitability (part F)
const ProfitabilityPage = lazy(() => import('@/pages/accounting/Profitability'));
const ProfitabilityOrder = lazy(() => import('@/pages/accounting/ProfitabilityOrder'));
// part E: the financial statements, GST, TDS, FX, the Tally export and the year-end close (the dashboard is AccountingDashboard above)
const ProfitLoss = lazy(() => import('@/pages/accounting/ProfitLoss'));
const BalanceSheet = lazy(() => import('@/pages/accounting/BalanceSheet'));
const CashFlow = lazy(() => import('@/pages/accounting/CashFlow'));
const Gst = lazy(() => import('@/pages/accounting/Gst'));
const Tds = lazy(() => import('@/pages/accounting/Tds'));
const FxReport = lazy(() => import('@/pages/accounting/FxReport'));
const TallyExport = lazy(() => import('@/pages/accounting/TallyExport'));
const YearEnd = lazy(() => import('@/pages/accounting/YearEnd'));
// part D: banking, transfers, bank and cash book, expenses, employee advances, fixed assets
const Banking = lazy(() => import('@/pages/accounting/Banking'));
const BankAccount = lazy(() => import('@/pages/accounting/BankAccount'));
const Transfers = lazy(() => import('@/pages/accounting/Transfers'));
const MoneyBook = lazy(() => import('@/pages/accounting/MoneyBook'));
const Expenses = lazy(() => import('@/pages/accounting/Expenses'));
const EmployeeAdvances = lazy(() => import('@/pages/accounting/EmployeeAdvances'));
const FixedAssets = lazy(() => import('@/pages/accounting/FixedAssets'));
// part C: suppliers, purchase bills, supplier payments, payables, purchase register, inventory valuation, stock adjustments
const Suppliers = lazy(() => import('@/pages/accounting/Suppliers'));
const SupplierDetail = lazy(() => import('@/pages/accounting/SupplierDetail'));
const PurchaseBills = lazy(() => import('@/pages/accounting/PurchaseBills'));
const PurchaseBillForm = lazy(() => import('@/pages/accounting/PurchaseBillForm'));
const PurchaseBillDetail = lazy(() => import('@/pages/accounting/PurchaseBillDetail'));
const SupplierPayments = lazy(() => import('@/pages/accounting/SupplierPayments'));
const Payables = lazy(() => import('@/pages/accounting/Payables'));
const PurchaseRegister = lazy(() => import('@/pages/accounting/PurchaseRegister'));
const InventoryValuation = lazy(() => import('@/pages/accounting/InventoryValuation'));
const StockAdjustments = lazy(() => import('@/pages/accounting/StockAdjustments'));

/** Top-level route element: renders whichever child route matched. Has no UI of its own. */
const Root = () => <Outlet />;

/**
 * The app's route table (SRS section 8). A DATA router (createBrowserRouter) is required, because
 * useUnsavedChanges (lib/hooks.ts) uses useBlocker, which only works with data routers. Structure:
 * - /login, /reset-password: public (no Layout, no auth check).
 * - RequireAuth: everything below needs a signed-in user with a profile (see auth/AuthProvider.tsx; in
 *   AUTH_BYPASS mode the sign-in check is skipped).
 * - Layout: sidebar (desktop) / tab bar (phone) around the screen.
 * - Private screens: / (Today), /pipeline, /buyers, /buyers/:id, /inquiries (+ new, :id, :id/edit), /samples (+ new, :id, :id/edit), /quotes (+ new, template, :id,
 *   :id/edit), /follow-ups, /products (+ new, :name, :name/edit), /daily-rates, /partners (+ :id), /pis (Proforma Invoices), /orders, /payments, /dispatch, /stock,
 *   /reports, /search, /documents (every stored document PDF, every role), /commissions, /settings and /accounting/* (the books: admin, accounts, auditor). /quotes/record and /orders/record (record a quotation or PI made outside the CRM) are admin only. Each group is wrapped in RequireRole / RequireAdmin by role (lib/roles.ts, 22 Dec 2026):
 *   sales work for admin and sales; buyers, payments and reports also for accounts; stock also for warehouse; commissions for admin and
 *   accounts; settings admin only. A role that cannot open a screen lands on its own start screen (Today, Payments or Dispatch).
 *   /quotations redirects to /quotes; any unknown URL redirects to / (replace, so Back does not loop).
 * - Marketing and Trade intelligence are not part of the app (removed); there is no /marketing route.
 */
export const router = createBrowserRouter([
  {
    element: <Root />,
    children: [
      { path: '/login', element: <Login /> },
      { path: '/sign-up', element: <SignUp /> },
      // first-time setup of the administrator: public, works once (the API decides); see pages/CreateAdmin.tsx
      { path: CREATE_ADMIN_PATH, element: <CreateAdmin /> },
      { path: '/reset-password', element: <ResetPassword /> },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <Layout />,
            children: [
              // who may open which screen (lib/roles.ts; the API enforces the same): anyone else lands on their own start screen
              { element: <RequireRole roles={G.sales} />, children: [
                { path: '/', element: <Today /> },
                { path: '/quotes', element: <Quotes /> },
                { path: '/approvals', element: <Approvals /> },
                { path: '/campaigns', element: <Campaigns /> },
                { path: '/quotes/template', element: <QuoteTemplate /> },
                { path: '/quotes/new', element: <QuoteForm /> },
                { path: '/quotes/:id/edit', element: <QuoteForm /> },
                { path: '/quotes/:id', element: <QuoteDetail /> },
                { path: '/pipeline', element: <Pipeline /> },
                { path: '/inquiries', element: <Inquiries /> },
                { path: '/inquiries/new', element: <InquiryEdit /> },
                { path: '/inquiries/:id/edit', element: <InquiryEdit /> },
                { path: '/inquiries/:id', element: <InquiryDetail /> },
                { path: '/samples', element: <Samples /> },
                { path: '/samples/new', element: <SampleEdit /> },
                { path: '/samples/:id/edit', element: <SampleEdit /> },
                { path: '/samples/:id', element: <SampleDetail /> },
                { path: '/follow-ups', element: <Followups /> },
                { path: '/daily-rates', element: <DailyRatesPage /> },
              ] },
              // the Mailbox was removed (14 Dec 2026): the CRM no longer copies the business mailbox
              { path: '/inbox', element: <Navigate to="/" replace /> },
              { path: '/quotations', element: <Navigate to="/quotes" replace /> },
              // buyers, Proforma Invoices, payments and reports: admin, sales, accounts (selling amounts)
              { element: <RequireRole roles={G.office} />, children: [
                { path: '/buyers', element: <Buyers /> },
                { path: '/buyers/:id', element: <BuyerDetail /> },
                { path: '/payments', element: <Payments /> },
                { path: '/reports', element: <Reports /> },
                // Proforma Invoices, its own module after Quotations (owner, 23 Dec 2026)
                { path: '/pis', element: <ProformaInvoices /> },
              ] },
              // every role (warehouse gets no amounts from the API)
              { path: '/search', element: <Search /> },
              { path: '/products', element: <Products /> },
              { path: '/products/:name', element: <ProductDetail /> },
              { path: '/partners', element: <Partners /> },
              { path: '/partners/:id', element: <PartnerDetail /> },
              { path: '/orders', element: <Orders /> },
              { path: '/orders/:id', element: <OrderDetail /> },
              { path: '/dispatch', element: <Dispatch /> },
              // the stored document PDFs (28 Dec 2026): the API lists only the kinds the role may open
              { path: '/documents', element: <Documents /> },
              // stock: admin, sales (as before), warehouse
              { element: <RequireRole roles={G.warehouse} />, children: [
                { path: '/stock', element: <Stock /> },
                { path: '/stock/:id', element: <LotDetail /> },
              ] },
              // commission payouts: admin, accounts
              { element: <RequireRole roles={G.accounts} />, children: [{ path: '/commissions', element: <Commissions /> }] },
              { element: <RequireAdmin />, children: [{ path: '/quotes/record', element: <RecordExisting kind="quote" /> }, { path: '/orders/record', element: <RecordExisting kind="pi" /> }, { path: '/settings', element: <Settings /> }, { path: '/settings/audit', element: <AuditLog /> }, { path: '/products/new', element: <ProductEdit /> }, { path: '/products/:name/edit', element: <ProductEdit /> }] },
              // Business Memory: administrators only (no other role, not even the auditor)
              { element: <RequireAdmin />, children: [{ path: '/memory', element: <BusinessMemory /> }] },
              // the books: admin, accounts and the CA's read-only auditor (G.books; the API decides each action). One route line per page,
              // paths relative to /accounting; the menu is lib/accountingNav.ts
              { path: '/accounting', element: <RequireRole roles={G.books} />, children: [
                { index: true, element: <AccountingDashboard /> },
                { path: 'accounts', element: <ChartOfAccounts /> },
                { path: 'journals', element: <Journals /> },
                { path: 'journals/new', element: <JournalNew /> },
                { path: 'journals/:id', element: <JournalDetail /> },
                { path: 'ledger', element: <Ledger /> },
                { path: 'ledger/:accountId', element: <Ledger /> },
                { path: 'trial-balance', element: <TrialBalance /> },
                { path: 'day-book', element: <DayBook /> },
                { path: 'periods', element: <Periods /> },
                { path: 'opening-balances', element: <OpeningBalances /> },
                { path: 'checks', element: <AccountingChecks /> },
                { path: 'receivables', element: <Receivables /> },
                { path: 'advances', element: <Advances /> },
                { path: 'customers/:buyerId', element: <CustomerLedger /> },
                { path: 'pnl', element: <ProfitLoss /> },
                { path: 'balance-sheet', element: <BalanceSheet /> },
                { path: 'cash-flow', element: <CashFlow /> },
                { path: 'gst', element: <Gst /> },
                { path: 'tds', element: <Tds /> },
                { path: 'fx', element: <FxReport /> },
                { path: 'tally', element: <TallyExport /> },
                { path: 'year-end', element: <YearEnd /> },
                { path: 'banking', element: <Banking /> },
                { path: 'banking/:accountId', element: <BankAccount /> },
                { path: 'transfers', element: <Transfers /> },
                { path: 'bank-book', element: <MoneyBook kind="bank" /> },
                { path: 'cash-book', element: <MoneyBook kind="cash" /> },
                { path: 'expenses', element: <Expenses /> },
                { path: 'employee-advances', element: <EmployeeAdvances /> },
                { path: 'assets', element: <FixedAssets /> },
                { path: 'profitability', element: <ProfitabilityPage /> },
                { path: 'profitability/orders/:id', element: <ProfitabilityOrder /> },
                { path: 'suppliers', element: <Suppliers /> },
                { path: 'suppliers/:id', element: <SupplierDetail /> },
                { path: 'purchase-bills', element: <PurchaseBills /> },
                { path: 'purchase-bills/new', element: <PurchaseBillForm /> },
                { path: 'purchase-bills/:id', element: <PurchaseBillDetail /> },
                { path: 'purchase-bills/:id/edit', element: <PurchaseBillForm /> },
                { path: 'supplier-payments', element: <SupplierPayments /> },
                { path: 'payables', element: <Payables /> },
                { path: 'purchase-register', element: <PurchaseRegister /> },
                { path: 'inventory', element: <InventoryValuation /> },
                { path: 'stock-adjustments', element: <StockAdjustments /> },
              ] },
              { path: '*', element: <Navigate to="/" replace /> },
            ],
          },
        ],
      },
    ],
  },
]);
