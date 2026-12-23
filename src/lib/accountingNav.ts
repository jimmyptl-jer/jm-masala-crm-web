/**
 * The Accounting menu (owner, 23 Dec 2026; jm-masala-crm/docs/ACCOUNTING.md): ONE list of the pages under /accounting. Layout.tsx shows it as
 * the "Accounting" group of the sidebar (and as tiles in the phone's More sheet); the Accounting dashboard links to the same pages.
 * Each accounting part adds its page with ONE line here (and one route line in router.tsx under the /accounting group).
 *   to     the full path, under /accounting
 *   roles  who sees the entry (default G.books: admin, accounts and the CA's read-only auditor); the API decides what each may do
 *   end    match the path exactly (only the dashboard needs it)
 * Calls no API.
 */
import type { LucideIcon } from 'lucide-react';
import { BookOpen, BookText, CalendarCheck, ClipboardCheck, LayoutDashboard, ListTree, NotebookPen, Scale, Sunrise } from 'lucide-react';
import type { Role } from '@/lib/types';
import { TrendingUp } from 'lucide-react';
import { profitability as prof } from '@/strings/profitability';
import { acc } from '@/strings/accounting';
import { rcv } from '@/strings/receivables';
import { HandCoins, Wallet } from 'lucide-react';
import { ArrowLeftRight, CalendarX2, FileSpreadsheet, Landmark, Percent, Receipt, TrendingUpDown, Waves } from 'lucide-react';
import { fin } from '@/strings/finreports';
import { BookCopy, Building2, Coins, HandHelping, Repeat, Wallet2 } from 'lucide-react';
import { banking as bankingStr } from '@/strings/banking';
import { expenses as expensesStr } from '@/strings/expenses';
import { Boxes, ClipboardList, FileInput, PackageMinus, Send, Timer, Truck } from 'lucide-react';
import { pur } from '@/strings/purchases';

export interface AccountingNavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  roles?: readonly Role[];
  end?: boolean;
}

export const ACCOUNTING_NAV: AccountingNavItem[] = [
  { to: '/accounting', label: acc.nav.dashboard, icon: LayoutDashboard, end: true },
  { to: '/accounting/accounts', label: acc.nav.accounts, icon: ListTree },
  { to: '/accounting/journals', label: acc.nav.journals, icon: NotebookPen },
  { to: '/accounting/ledger', label: acc.nav.ledger, icon: BookText },
  { to: '/accounting/trial-balance', label: acc.nav.trialBalance, icon: Scale },
  { to: '/accounting/day-book', label: acc.nav.dayBook, icon: BookOpen },
  { to: '/accounting/periods', label: acc.nav.periods, icon: CalendarCheck },
  { to: '/accounting/opening-balances', label: acc.nav.opening, icon: Sunrise },
  { to: '/accounting/checks', label: acc.nav.checks, icon: ClipboardCheck },
  // parts B to E: one line each below this one
  { to: '/accounting/receivables', label: rcv.nav.receivables, icon: HandCoins },
  { to: '/accounting/advances', label: rcv.nav.advances, icon: Wallet },
  // part E: statements, GST, TDS, FX, Tally export, year-end close
  { to: '/accounting/pnl', label: fin.nav.pnl, icon: TrendingUpDown },
  { to: '/accounting/balance-sheet', label: fin.nav.balanceSheet, icon: Landmark },
  { to: '/accounting/cash-flow', label: fin.nav.cashFlow, icon: Waves },
  { to: '/accounting/gst', label: fin.nav.gst, icon: Receipt },
  { to: '/accounting/tds', label: fin.nav.tds, icon: Percent },
  { to: '/accounting/fx', label: fin.nav.fx, icon: ArrowLeftRight },
  { to: '/accounting/tally', label: fin.nav.tally, icon: FileSpreadsheet },
  { to: '/accounting/year-end', label: fin.nav.yearEnd, icon: CalendarX2 },
  // part D: banking, transfers, bank and cash book, expenses, employee advances, fixed assets
  { to: '/accounting/banking', label: bankingStr.nav.banking, icon: Building2 },
  { to: '/accounting/transfers', label: bankingStr.nav.transfers, icon: Repeat },
  { to: '/accounting/bank-book', label: bankingStr.nav.bankBook, icon: BookCopy },
  { to: '/accounting/cash-book', label: bankingStr.nav.cashBook, icon: Coins },
  { to: '/accounting/expenses', label: expensesStr.nav.expenses, icon: Wallet2 },
  { to: '/accounting/employee-advances', label: expensesStr.nav.advances, icon: HandHelping },
  { to: '/accounting/assets', label: expensesStr.nav.assets, icon: Landmark },
  // part F: order costing and profitability
  { to: '/accounting/profitability', label: prof.nav, icon: TrendingUp },
  // part C: purchases and payables, inventory
  { to: '/accounting/suppliers', label: pur.nav.suppliers, icon: Truck },
  { to: '/accounting/purchase-bills', label: pur.nav.bills, icon: FileInput },
  { to: '/accounting/supplier-payments', label: pur.nav.payments, icon: Send },
  { to: '/accounting/payables', label: pur.nav.payables, icon: Timer },
  { to: '/accounting/purchase-register', label: pur.nav.register, icon: ClipboardList },
  { to: '/accounting/inventory', label: pur.nav.valuation, icon: Boxes },
  { to: '/accounting/stock-adjustments', label: pur.nav.adjustments, icon: PackageMinus },
];
