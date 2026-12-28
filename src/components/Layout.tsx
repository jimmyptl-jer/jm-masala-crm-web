/**
 * App shell for all private screens (design system v4 "Paprika", DESIGN_SYSTEM.md): a white sidebar ("desk") with the JM Masala
 * logo and "JM MASALA / TRADE DESK" wordmark, a light top bar and, on phones, a paprika header and a white bottom bar. Mounted by
 * router.tsx inside RequireAuth; the page renders in the <Outlet />.
 *
 *  - Desktop sidebar: 248 px expanded, 64 px icon rail. It collapses automatically under 1280 px and by the collapse button;
 *    the choice is remembered in localStorage ('jm.nav'). Main entries: Today, Inbox & approvals (paprika count of quotes and e-mails
 *    waiting), then the sales order of 23 Dec 2026: Buyers, Inquiries, Quotations, Proforma Invoices (/pis, not warehouse), Deals, Payments,
 *    Dispatch; then Price list and Stock; then a "More" group with the
 *    other pages (Documents, the stored document PDFs, for every role /documents allows; 28 Dec 2026); Settings (admin only), the Assistant note and the signed-in person at the bottom; a Search button (Ctrl/Cmd + K).
 *    The active item is a paprika pill (light paprika background, paprika text).
 *  - Top bar (md and up): breadcrumb, the bell (dot when follow-ups are due) and a "+ New" menu.
 *  - Phone: paprika header with the wordmark (a Back button and the page title inside a section), search and the bell; and a bottom
 *    bar per role: admin and sales Today, Inbox (/approvals, with the count), Deals (/orders), Buyers, More; accounts Payments, Deals,
 *    Dispatch, Buyers, More; warehouse Dispatch, Stock, Deals, More. More opens a sheet with the Create actions (sales work only), every
 *    other page as a tile (Price list among them) and Sign out.
 *  - Accounting (23 Dec 2026): a group "Accounting" for admin, accounts and the CA's auditor, its entries from ONE list (lib/accountingNav.ts).
 *    Outside /accounting only its Dashboard entry shows (the dashboard links to every page); inside /accounting, and always for the auditor,
 *    every entry. The auditor sees only Accounting and Documents (and their profile); their phone bar: Dashboard, Journals, Trial balance, Ledger, More.
 *  - Roles (lib/roles.ts, 22 Dec 2026): an entry the signed-in role cannot use is left out altogether (`hidden`); the greyed "Soon" state
 *    is only for a screen whose API route is not live yet. "+ New", the Create sheet, the follow-ups bell and the Assistant note are
 *    sales work (canSell). Home and the breadcrumb's first link go to the role's start screen (homePath: Today, Payments or Dispatch).
 *    Every count query asks hasRoute first, so accounts and warehouse never call a route that would answer 403.
 *  - Connection banner: "Not saved, no connection" under the header while the device is offline (navigator.onLine) or after a save
 *    (a react-query mutation) failed because the request never reached the API (fetch threw). It clears when the connection is back
 *    or a later save succeeds, and can be hidden.
 * API: GET /buyers/summary (follow-ups due), GET /quotes?status=draft&limit=1 (draft count), GET /approvals and GET /emails (waiting counts),
 * each only when hasRoute allows it. Sign out is hidden in AUTH_BYPASS mode.
 */
import clsx from 'clsx';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BarChart3, Banknote, Percent, BadgeCheck, Bell, WifiOff, X, Megaphone, ChevronLeft, ClipboardList, Columns3, FileCheck2, FileText, Files, FlaskConical, Handshake, Home, IndianRupee, Inbox, LayoutDashboard, LogOut, MoreHorizontal, Package, PackageCheck, PanelLeftClose, PanelLeftOpen, Plus, Search, Settings as SettingsIcon, Truck, Users, Warehouse, Workflow } from 'lucide-react';
import { Suspense, useEffect, useMemo, useState, type ElementType, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { CommandPalette } from '@/components/CommandPalette';
import { useMediaQuery } from '@/components/quote/shared';
import { Sheet, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { AUTH_BYPASS, LIVE_MODE, hasRoute } from '@/lib/config';
import { canSeeMoney, canSell, G, homePath, ROLE_LABEL, roleMayCall } from '@/lib/roles';
import { ACCOUNTING_NAV } from '@/lib/accountingNav';
import { acc } from '@/strings/accounting';
import { useBuyerSummary } from '@/lib/hooks';
import type { QuoteList } from '@/lib/types';
import { t } from '@/strings';
import { shell } from '@/strings/shell';
// Business Memory menu entry (administrators only)
import { Brain } from 'lucide-react';
import { journalAllowed } from '@/lib/journal';
import { journal } from '@/strings/journal';

const n = t.nav;

/** One menu entry. `count` shows a badge (red when `alert`); `end` matches the path exactly. */
interface Item {
  to: string; label: string; icon: ElementType; end?: boolean; count?: number; alert?: boolean;
  /** Screen whose API route is not live yet: shown greyed out, no link. */ soon?: boolean;
  /** The signed-in role cannot use this screen: not shown at all. */ hidden?: boolean;
}

/** Breadcrumb label of the first path segment. */
const SECTION: Record<string, string> = {
  payments: n.payments, commissions: n.commissions, dispatch: n.dispatch, stock: n.stock, '': n.today, pipeline: n.pipeline, buyers: n.buyers, inquiries: n.inquiries, samples: n.samples, quotes: n.quotes, quotations: n.quotes, pis: n.pis, approvals: n.approvals, campaigns: n.campaigns, 'follow-ups': n.followups,
  products: n.products, 'daily-rates': n.dailyRates, partners: n.partners, orders: n.orders, settings: n.settings, reports: n.reports, search: n.search,
  accounting: acc.section,
  memory: journal.nav,
};

/** Shell around every signed-in screen. Local state: sidebar preference, palette, the "+ New" and More menus, the Create sheet. */
export function Layout() {
  const { me, signOut, isAdmin, role } = useAuth();
  const home = homePath(role);
  // sales work: "+ New", the Create sheet, the follow-ups bell and the Assistant note (admin and sales)
  const sells = canSell(role);
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const wide = useMediaQuery('(min-width: 1280px)');
  const [pref, setPref] = useState<'collapsed' | 'expanded' | null>(() => {
    try { const v = localStorage.getItem('jm.nav'); return v === 'collapsed' || v === 'expanded' ? v : null; } catch { return null; }
  });
  const collapsed = pref ? pref === 'collapsed' : !wide;
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  // the follow-ups-due badge needs GET /buyers/summary; until that route is live there is no badge (not a made-up 0)
  const summary = useBuyerSummary().data;
  const due = sells ? summary?.totals.followups_due ?? 0 : 0;
  // drafts waiting on the approval queue (GET /approvals); hidden until that route is live
  const waitingQuotes = useQuery({ queryKey: ['approvals', 'count'], queryFn: () => api.get<{ total: number }>('/approvals').then((r) => r.total), staleTime: 60_000, enabled: hasRoute('GET', '/approvals') }).data ?? 0;
  const waitingEmails = useQuery({ queryKey: ['emails', 'count'], queryFn: () => api.get<{ total: number }>('/emails').then((r) => r.total), staleTime: 60_000, enabled: hasRoute('GET', '/emails') }).data ?? 0;
  const waiting = waitingQuotes + waitingEmails;
  // new mail from buyers and unknown senders in the copied business mailbox
  const drafts = useQuery({ queryKey: ['quotes', 'nav-drafts'], queryFn: () => api.get<QuoteList>('/quotes?status=draft&limit=1').then((r) => r.total), staleTime: 60_000, enabled: hasRoute('GET', '/quotes') }).data ?? 0;

  const toggle = () => {
    const next = collapsed ? 'expanded' : 'collapsed';
    setPref(next);
    try { localStorage.setItem('jm.nav', next); } catch { /* the choice just is not remembered */ }
  };

  // Ctrl/Cmd + K opens the search palette from anywhere
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPaletteOpen(true); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  // menus close when the page or its query string changes ("Add buyer" only changes the query string when you are already on Buyers)
  useEffect(() => { setNewOpen(false); setMoreOpen(false); }, [pathname, search]);

  /** Hidden when the role may not call the screen's main API route (lib/roles.ts); with `soon`, greyed while the route is not live yet. */
  const may = (path: string) => !roleMayCall(role, 'GET', path);
  const gate = (path: string) => ({ hidden: may(path), soon: !hasRoute('GET', path) });
  const groups: { label?: string; items: Item[] }[] = [
    { items: [
      { to: '/', label: n.today, icon: LayoutDashboard, end: true, hidden: may('/dashboard') },
      { to: '/approvals', label: n.approvals, icon: BadgeCheck, count: waiting || undefined, alert: waiting > 0, hidden: may('/approvals') },
      // the sales and commercial order (owner, 23 Dec 2026): Buyers, Enquiries, Quotations, Proforma Invoices, Deals, Payments, Dispatch
      { to: '/buyers', label: n.buyers, icon: Users, hidden: may('/buyers') },
      { to: '/inquiries', label: n.inquiries, icon: Inbox, hidden: may('/inquiries') },
      { to: '/quotes', label: n.quotes, icon: FileText, count: drafts || undefined, hidden: may('/quotes') },
      // Proforma Invoices: every role that sees money (not warehouse); the list is GET /orders?has_pi=1
      { to: '/pis', label: n.pis, icon: FileCheck2, hidden: !canSeeMoney(role) || may('/orders') },
      { to: '/orders', label: n.orders, icon: PackageCheck, hidden: may('/orders') },
      { to: '/payments', label: n.payments, icon: Banknote, ...gate('/payments/outstanding') },
      { to: '/dispatch', label: n.dispatch, icon: Truck, ...gate('/dispatch') },
      { to: '/daily-rates', label: n.dailyRates, icon: IndianRupee, hidden: may('/price-list') },
      { to: '/stock', label: n.stock, icon: Warehouse, ...gate('/lots') },
    ] },
    { label: n.groupMore, items: [
      { to: '/pipeline', label: n.pipeline, icon: Columns3, hidden: may('/quotes') },
      { to: '/follow-ups', label: n.followups, icon: Workflow, count: due || undefined, alert: true, hidden: may('/quotes') },
      { to: '/samples', label: n.samples, icon: FlaskConical, hidden: may('/samples') },
      { to: '/campaigns', label: n.campaigns, icon: Megaphone, hidden: may('/campaigns') },
      { to: '/products', label: n.products, icon: Package, hidden: may('/products') },
      { to: '/partners', label: n.partners, icon: Handshake, hidden: may('/partners') },
      { to: '/commissions', label: n.commissions, icon: Percent, ...gate('/commissions') },
      { to: '/reports', label: n.reports, icon: BarChart3, ...gate('/reports/sales') },
      // every stored document PDF (28 Dec 2026): shown to each role the route allows
      { to: '/documents', label: n.documents, icon: Files, hidden: !hasRoute('GET', '/documents') },
      // Business Memory: administrators only, with the real API (lib/journal.ts journalAllowed)
      { to: '/memory', label: journal.nav, icon: Brain, hidden: !journalAllowed() },
    ] },
    // the books (lib/accountingNav.ts): every entry inside /accounting (and always for the auditor), only the dashboard elsewhere
    { label: acc.section, items: ACCOUNTING_NAV
      .filter((i) => !!role && (i.roles ?? G.books).includes(role) && (role === 'auditor' || pathname.startsWith('/accounting') || i.to === '/accounting'))
      .map((i): Item => ({ to: i.to, label: i.label, icon: i.icon, end: i.end })) },
  ].map((g) => ({ ...g, items: g.items.filter((i) => !i.hidden) })).filter((g) => g.items.length > 0);
  /** Entries that lead somewhere (the greyed "soon" ones are left out of search and the phone menu). */
  const live = groups.flatMap((g) => g.items).filter((i) => !i.soon);
  const liveKey = live.map((i) => i.to).join('|');
  const pages = useMemo(() => [...live.map((i) => ({ label: i.label, to: i.to })), ...(isAdmin ? [{ label: n.settings, to: '/settings' }] : []), ...(sells ? [{ label: n.quoteTemplate, to: '/quotes/template' }] : [])],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isAdmin, sells, liveKey]);
  /** Phone bottom bar for this role (at most four tabs and More); a tab whose screen the role cannot open or that is not live is left out. */
  const tabDefs: { to: string; label: string; icon: ElementType; end?: boolean; count?: number }[] =
    role === 'auditor' ? [
      { to: '/accounting', label: acc.nav.dashboard, icon: LayoutDashboard, end: true },
      { to: '/accounting/journals', label: acc.nav.journals, icon: ClipboardList },
      { to: '/accounting/trial-balance', label: acc.nav.trialBalance, icon: BarChart3 },
      { to: '/accounting/ledger', label: acc.nav.ledger, icon: FileText },
    ] : role === 'accounts' ? [
      { to: '/payments', label: n.navPayments, icon: Banknote },
      { to: '/orders', label: n.navDeals, icon: ClipboardList },
      { to: '/dispatch', label: n.navDispatch, icon: Truck },
      { to: '/buyers', label: n.buyers, icon: Users },
    ] : role === 'warehouse' ? [
      { to: '/dispatch', label: n.navDispatch, icon: Truck },
      { to: '/stock', label: n.navStock, icon: Warehouse },
      { to: '/orders', label: n.navDeals, icon: ClipboardList },
    ] : [
      { to: '/', label: n.today, icon: Home, end: true },
      { to: '/approvals', label: shell.navInbox, icon: Inbox, count: waiting || undefined },
      { to: '/orders', label: n.navDeals, icon: ClipboardList },
      { to: '/buyers', label: n.buyers, icon: Users },
    ];
  const phoneTabs = tabDefs.filter((d) => live.some((i) => i.to === d.to));
  const phoneBar = phoneTabs.map((d) => d.to);

  // breadcrumb: Home > section [> New / Edit / Details]
  const segs = pathname.split('/').filter(Boolean);
  const accPage = segs[0] === 'accounting' && segs.length > 1 ? ACCOUNTING_NAV.find((i) => i.to === `/accounting/${segs[1]}`) : undefined;
  const crumbs = [SECTION[segs[0] ?? ''] ?? segs[0] ?? n.today, ...(segs.length > 1 ? [accPage && segs.length === 2 ? accPage.label : segs[segs.length - 1] === 'new' ? n.pageNew : segs[segs.length - 1] === 'edit' ? n.pageEdit : n.pageDetails] : [])];
  const initials = (me?.full_name ?? 'JM').slice(0, 2).toUpperCase();
  const roleLabel = role === 'admin' ? n.roleOwner : role === 'accounts' ? n.roleAccounts : role === 'warehouse' ? n.roleWarehouse : role === 'sales' ? n.roleSales : role ? ROLE_LABEL[role] : '';

  /** Sidebar entry on the white desk: 40 px, paprika pill when active; icon only in the rail. Counts are paprika pills. */
  const entry = (i: Item) => i.soon ? (
    <div key={i.to} aria-disabled="true" title={collapsed ? `${i.label} (${n.soon})` : n.soonHint}
      className={clsx('flex min-h-11 cursor-not-allowed items-center gap-2.5 rounded-lg text-sm text-ink-placeholder', collapsed ? 'justify-center px-0' : 'px-3')}>
      <i.icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
      {!collapsed && <span className="min-w-0 flex-1 truncate">{i.label}</span>}
      {!collapsed && <span className="rounded-full bg-desk-raised px-1.5 text-[10px] font-bold uppercase tracking-[0.05em] text-desk-muted">{n.soon}</span>}
    </div>
  ) : (
    <NavLink key={i.to} to={i.to} end={i.end} title={collapsed ? i.label : undefined}
      className={({ isActive }) => clsx(
        'relative flex min-h-11 items-center gap-2.5 rounded-lg text-sm transition-colors', collapsed ? 'justify-center px-0' : 'px-3',
        isActive ? 'bg-desk-hover font-bold text-paprika [&>svg]:text-paprika' : 'text-desk-text hover:bg-desk-hover hover:text-paprika [&>svg]:text-desk-muted hover:[&>svg]:text-paprika',
      )}>
      <i.icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
      {!collapsed && <span className="min-w-0 flex-1 truncate">{i.label}</span>}
      {i.count != null && !collapsed && (
        <span className="rounded-full bg-paprika px-2 text-xs font-bold leading-5 text-white">{i.count}</span>
      )}
      {i.count != null && collapsed && i.alert && <span className="absolute right-3 top-2 h-2 w-2 rounded-full bg-paprika" aria-hidden />}
    </NavLink>
  );

  return (
    <div className="min-h-dvh md:flex">
      {/* Desktop sidebar (hidden below md): the white desk with a right border */}
      <aside className={clsx('sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-desk text-desk-text transition-[width] md:flex', collapsed ? 'w-16' : 'w-[248px]')}>
        <div className={clsx('flex h-[76px] items-center gap-2.5', collapsed ? 'justify-center' : 'pl-4 pr-2')}>
          <img src="/mark.png" alt={collapsed ? t.common.companyName : ''} title={collapsed ? t.common.companyName : undefined} className="h-9 w-9 shrink-0 rounded-md object-contain" />
          {!collapsed && (
            <div className="min-w-0 flex-1 leading-tight">
              <p className="whitespace-nowrap font-display text-xl font-bold tracking-[0.02em] text-wordmark">{n.wordmark}</p>
              <p className="text-[11px] tracking-[0.14em] text-desk-muted">{n.wordmarkSub}</p>
            </div>
          )}
          {!collapsed && <button type="button" onClick={toggle} aria-label={n.collapse} title={n.collapse} className="tap grid place-items-center rounded-md text-desk-muted hover:bg-desk-hover hover:text-paprika"><PanelLeftClose className="h-4 w-4" strokeWidth={1.75} /></button>}
        </div>

        {collapsed ? (
          <button type="button" onClick={() => setPaletteOpen(true)} aria-label={n.search} title={`${n.search} (${n.searchKey})`} className="tap mx-auto mb-2 grid h-11 w-11 place-items-center rounded-md text-desk-muted hover:bg-desk-hover hover:text-paprika"><Search className="h-4 w-4" strokeWidth={1.75} /></button>
        ) : (
          <button type="button" onClick={() => setPaletteOpen(true)} className="mx-3 mb-3 flex h-11 items-center gap-2 rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink-placeholder hover:border-line-input">
            <Search className="h-4 w-4" aria-hidden /><span className="flex-1 text-left">{n.search}</span><kbd className="rounded border border-line px-1 text-[10px]">{n.searchKey}</kbd>
          </button>
        )}

        <nav className="flex-1 overflow-y-auto px-2" aria-label={n.mainNav}>
          {groups.map((g, gi) => (
            <div key={gi} className={clsx('space-y-0.5', gi ? 'mt-5' : '')}>
              {g.label && !collapsed && <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-[0.08em] text-desk-muted">{g.label}</p>}
              {g.items.map(entry)}
            </div>
          ))}
          {!LIVE_MODE && !collapsed && <div className="mt-4 rounded-lg bg-desk-raised px-3 py-2 text-xs text-desk-soft">{AUTH_BYPASS ? n.demoWorkspace : n.sampleWorkspace}</div>}
        </nav>

        <div className="space-y-1 p-2">
          {isAdmin && entry({ to: '/settings', label: n.settings, icon: SettingsIcon })}
          {!collapsed && sells && <div className="mx-1 rounded-[10px] bg-desk-raised p-3 text-xs leading-relaxed text-desk-soft"><b className="text-ink">{n.assistantTitle}</b><br />{n.assistantText}</div>}
          {collapsed && <button type="button" onClick={toggle} aria-label={n.expand} title={n.expand} className="tap grid h-11 w-full place-items-center rounded-md text-desk-muted hover:bg-desk-hover hover:text-paprika"><PanelLeftOpen className="h-4 w-4" strokeWidth={1.75} /></button>}
          <div className={clsx('flex items-center gap-2 border-t border-line-soft pt-2', collapsed ? 'justify-center' : 'px-2')}>
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-paprika-50 text-[11px] font-bold text-paprika" title={collapsed ? (me?.full_name ?? n.fallbackName) : undefined}>{initials}</div>
            {!collapsed && <div className="min-w-0 flex-1 leading-tight"><p className="truncate text-sm font-bold text-ink">{me?.full_name ?? n.fallbackName}</p><p className="text-xs text-desk-muted">{roleLabel}</p></div>}
            {!collapsed && !AUTH_BYPASS && <button onClick={() => void signOut()} aria-label={n.signOut} title={n.signOut} className="tap grid place-items-center rounded-md text-desk-muted hover:bg-desk-hover hover:text-paprika"><LogOut className="h-4 w-4" /></button>}
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Desktop top bar: breadcrumb, bell, "+ New" */}
        <div className="sticky top-0 z-30 hidden h-14 items-center gap-3 border-b border-line bg-bg/95 px-8 backdrop-blur md:flex">
          <nav aria-label={n.breadcrumb} className="flex min-w-0 flex-1 items-center gap-2 text-sm">
            <Link to={home} className="text-ink-muted hover:text-ink">{n.home}</Link>
            {crumbs.map((c, i) => (
              <span key={`${c}-${i}`} className="flex items-center gap-2">
                <span className="text-ink-placeholder" aria-hidden>/</span>
                <span className={clsx('truncate', i === crumbs.length - 1 ? 'font-bold text-ink' : 'text-ink-muted')} aria-current={i === crumbs.length - 1 ? 'page' : undefined}>{c}</span>
              </span>
            ))}
          </nav>
          {sells && <Link to="/follow-ups" aria-label={due ? n.followupsDue(due) : n.followups} className="tap relative grid place-items-center rounded-md text-ink-secondary hover:bg-surface-hover">
            <Bell className="h-4 w-4" strokeWidth={1.75} />{due > 0 && <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-paprika ring-2 ring-bg" />}
          </Link>}
          {sells && <div className="relative">
            <button type="button" aria-haspopup="menu" aria-expanded={newOpen} onClick={() => setNewOpen((v) => !v)} className="tap rounded-lg bg-paprika px-4 text-sm font-bold text-white hover:bg-paprika-700 active:bg-paprika-800">{n.newMenu}</button>
            {newOpen && (
              <>
                <button type="button" aria-label={n.close} className="fixed inset-0 z-10 cursor-default" onClick={() => setNewOpen(false)} />
                <div role="menu" className="absolute right-0 z-20 mt-1 w-48 rounded-lg border border-line bg-surface p-1 shadow-pop">
                  <button type="button" role="menuitem" onClick={() => navigate('/quotes/new')} className="flex min-h-11 w-full items-center rounded-md px-3 text-left text-sm text-ink-secondary hover:bg-paprika-50 hover:text-paprika">{n.newQuotation}</button>
                  <button type="button" role="menuitem" onClick={() => navigate('/buyers?new=1')} className="flex min-h-11 w-full items-center rounded-md px-3 text-left text-sm text-ink-secondary hover:bg-paprika-50 hover:text-paprika">{n.addBuyer}</button>
                  <button type="button" role="menuitem" onClick={() => navigate('/inquiries/new')} className="flex min-h-11 w-full items-center rounded-md px-3 text-left text-sm text-ink-secondary hover:bg-paprika-50 hover:text-paprika">{n.newInquiry}</button>
                  <button type="button" role="menuitem" onClick={() => navigate('/partners?new=1')} className="flex min-h-11 w-full items-center rounded-md px-3 text-left text-sm text-ink-secondary hover:bg-paprika-50 hover:text-paprika">{n.addPartner}</button>
                </div>
              </>
            )}
          </div>}
        </div>

        {/* Phone header (hidden from md up): paprika; the wordmark, or Back and the page title inside a section; search and the follow-ups bell */}
        <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-2 bg-paprika pl-2 pr-1 text-onpaprika md:hidden">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            {segs.length > 1 && <button type="button" onClick={() => navigate(-1)} aria-label={n.back} className="tap grid shrink-0 place-items-center rounded-md hover:bg-paprika-700"><ChevronLeft className="h-6 w-6" strokeWidth={1.8} /></button>}
            {segs.length === 0
              ? <span className="flex min-w-0 items-center gap-2 pl-2"><span className="inline-flex shrink-0 rounded-lg bg-onpaprika px-1 py-0.5"><img src="/mark.png" alt="" className="h-7 w-7 object-contain" /></span><span className="truncate font-display text-[19px] font-bold tracking-[0.05em]">{n.wordmark}</span></span>
              : <span className={clsx('min-w-0 truncate text-[17px] font-bold leading-tight', segs.length === 1 && 'pl-2')}>{crumbs.join(' · ')}</span>}
            {!LIVE_MODE && segs.length === 0 && <span className="shrink-0 rounded-full bg-onpaprika px-2 py-0.5 text-[10px] font-bold text-paprika">{n.sampleBadge}</span>}
          </div>
          <div className="flex shrink-0 items-center">
            <button type="button" onClick={() => setPaletteOpen(true)} aria-label={n.search} className="tap grid place-items-center rounded-md hover:bg-paprika-700"><Search className="h-[22px] w-[22px]" strokeWidth={1.8} /></button>
            {sells && <Link to="/follow-ups" aria-label={due ? n.followupsDue(due) : n.followups} className="tap relative grid place-items-center rounded-md hover:bg-paprika-700">
              <Bell className="h-[22px] w-[22px]" strokeWidth={1.8} />
              {due > 0 && <span aria-hidden className="absolute right-1 top-1.5 rounded-full bg-onpaprika px-[5px] text-[10px] font-black leading-4 text-paprika">{due}</span>}
            </Link>}
          </div>
        </header>

        <ConnectionBanner />

        <main className="has-tabbar mx-auto w-full min-w-0 max-w-[1440px] flex-1 px-4 py-4 md:px-8 md:py-7"><Suspense fallback={<Spinner />}><Outlet /></Suspense></main>

        {/* Phone bottom bar, per role (see phoneTabs): up to four screens and More (Create, the other pages and Sign out open in a sheet) */}
        <nav aria-label={n.mainNav} className={clsx('phone-bar safe-bottom fixed inset-x-0 bottom-0 z-40 grid min-h-[var(--tabbar-h)] border-t border-line bg-surface md:hidden', ['grid-cols-1', 'grid-cols-2', 'grid-cols-3', 'grid-cols-4', 'grid-cols-5'][phoneTabs.length])}>
          {phoneTabs.map((d) => <Tab key={d.to} to={d.to} end={d.end} icon={<d.icon className="h-[22px] w-[22px]" strokeWidth={1.8} />} label={d.label} count={d.count} />)}
          <button type="button" aria-expanded={moreOpen} aria-haspopup="dialog" aria-label={n.moreNav} onClick={() => setMoreOpen((o) => !o)} className={clsx('tap relative flex flex-col items-center justify-center gap-[3px] px-0.5 pb-2 pt-2.5 text-[11.5px] font-bold', moreOpen ? 'text-paprika' : 'text-ink-placeholder')}><MoreHorizontal className="h-[22px] w-[22px]" strokeWidth={1.8} />{n.more}{due > 0 && <span aria-hidden className="absolute left-1/2 top-2 ml-2 h-2 w-2 rounded-full bg-paprika" />}</button>
        </nav>
      </div>

      {/* Phone "More": every other page as a large tile, grouped, in a sheet that closes on tap-outside, Escape or choosing a page */}
      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title={n.moreTitle}>
        <div className="space-y-5">
          {sells && <button type="button" onClick={() => { setMoreOpen(false); setCreateOpen(true); }} className="tap flex w-full items-center justify-center gap-2 rounded-[10px] bg-paprika px-4 text-[15px] font-bold text-white hover:bg-paprika-700"><Plus className="h-4 w-4" aria-hidden />{n.create}</button>}
          {groups.map((g, gi) => {
            const items = g.items.filter((i) => !i.soon && !phoneBar.includes(i.to));
            return items.length === 0 ? null : (
              <div key={gi}>
                <p className="px-1 pb-2 text-[11px] font-bold uppercase tracking-[0.05em] text-ink-muted">{g.label ?? n.groupMain}</p>
                <div className="grid grid-cols-2 gap-2">
                  {items.map((i) => (
                    <NavLink key={i.to} to={i.to} end={i.end} onClick={() => setMoreOpen(false)}
                      className={({ isActive }) => clsx('relative flex min-h-14 items-center gap-3 rounded-xl border px-3 py-2 text-sm font-bold', isActive ? 'border-paprika-200 bg-paprika-50 text-paprika' : 'border-line bg-surface text-ink hover:bg-surface-hover')}>
                      <i.icon className="h-5 w-5 shrink-0 text-paprika" strokeWidth={1.75} aria-hidden />
                      <span className="min-w-0 flex-1 leading-tight">{i.label}</span>
                      {i.count != null && <span className={clsx('shrink-0 rounded-full px-1.5 text-[11px] font-bold', i.alert ? 'bg-paprika text-white' : 'bg-surface-muted text-ink-secondary')}>{i.count}</span>}
                    </NavLink>
                  ))}
                </div>
              </div>
            );
          })}
          {isAdmin && (
            <NavLink to="/settings" onClick={() => setMoreOpen(false)} className={({ isActive }) => clsx('flex min-h-14 items-center gap-3 rounded-xl border px-3 text-sm font-bold', isActive ? 'border-paprika-200 bg-paprika-50 text-paprika' : 'border-line bg-surface text-ink hover:bg-surface-hover')}>
              <SettingsIcon className="h-5 w-5 shrink-0 text-paprika" strokeWidth={1.75} aria-hidden />{n.settings}
            </NavLink>
          )}
          {/* the signed-in person and Sign out (on a phone they live here, not in the header) */}
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line px-3 py-2">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-paprika-50 text-xs font-bold text-paprika" aria-hidden>{initials}</div>
            <div className="min-w-0 flex-1 leading-tight"><p className="break-words text-sm font-bold text-ink">{me?.full_name ?? n.fallbackName}</p><p className="text-xs text-ink-muted">{roleLabel}</p></div>
            {!AUTH_BYPASS && <button type="button" onClick={() => { setMoreOpen(false); void signOut(); }} className="tap inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-paprika px-3 text-sm font-bold text-paprika hover:bg-paprika-50"><LogOut className="h-4 w-4" aria-hidden />{n.signOut}</button>}
          </div>
        </div>
      </Sheet>

      <Sheet open={createOpen && sells} onClose={() => setCreateOpen(false)} title={n.create}>
        <div className="space-y-2">
          <Link to="/quotes/new" onClick={() => setCreateOpen(false)} className="tap flex items-center gap-3 rounded-xl border border-line px-4 py-3 text-sm font-bold text-ink hover:bg-surface-hover"><FileText className="h-4 w-4 text-paprika" aria-hidden />{n.newQuotation}</Link>
          <Link to="/buyers?new=1" onClick={() => setCreateOpen(false)} className="tap flex items-center gap-3 rounded-xl border border-line px-4 py-3 text-sm font-bold text-ink hover:bg-surface-hover"><Users className="h-4 w-4 text-paprika" aria-hidden />{n.addBuyer}</Link>
          <Link to="/inquiries/new" onClick={() => setCreateOpen(false)} className="tap flex items-center gap-3 rounded-xl border border-line px-4 py-3 text-sm font-bold text-ink hover:bg-surface-hover"><Inbox className="h-4 w-4 text-paprika" aria-hidden />{n.newInquiry}</Link>
          <Link to="/partners?new=1" onClick={() => setCreateOpen(false)} className="tap flex items-center gap-3 rounded-xl border border-line px-4 py-3 text-sm font-bold text-ink hover:bg-surface-hover"><Handshake className="h-4 w-4 text-paprika" aria-hidden />{n.addPartner}</Link>
        </div>
      </Sheet>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} pages={pages} />
    </div>
  );
}

/**
 * One item of the phone bottom bar: 22 px icon above an 11.5 px bold label, paprika when its route is active (brown-grey otherwise),
 * with an optional paprika count.
 * @param props.to — route path. @param props.end — match the path exactly. @param props.icon — icon element. @param props.label — text under the icon. @param props.count — badge number.
 */
function Tab({ to, end, icon, label, count }: { to: string; end?: boolean; icon: ReactNode; label: string; count?: number }) {
  return (
    <NavLink to={to} end={end} className={({ isActive }) => clsx('tap relative flex min-w-0 flex-col items-center justify-center gap-[3px] px-0.5 pb-2 pt-2.5 text-[11.5px] font-bold', isActive ? 'text-paprika' : 'text-ink-placeholder')}>
      {icon}<span className="max-w-full truncate">{label}</span>
      {count != null && <span className="absolute left-1/2 top-1.5 ml-1.5 rounded-full bg-paprika px-[5px] text-[10px] font-black leading-4 text-white">{count}</span>}
    </NavLink>
  );
}

/**
 * "Not saved, no connection" banner (owner's UI rules: every screen warns when a save did not reach the CRM). Shown while the
 * browser reports it is offline, or after a react-query mutation failed with a network error (fetch throws a TypeError before any
 * answer; an answer from the API, even an error, is an ApiError and does not count). A later successful save or the `online` event
 * clears it; Hide dismisses it until the next problem.
 */
function ConnectionBanner() {
  const qc = useQueryClient();
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false);
  const [failed, setFailed] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const on = () => { setOffline(false); setFailed(false); setHidden(false); };
    const off = () => { setOffline(true); setHidden(false); };
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  useEffect(() => qc.getMutationCache().subscribe((e) => {
    if (e.type !== 'updated') return;
    const { status, error } = e.mutation.state;
    if (status === 'error' && error instanceof TypeError) { setFailed(true); setHidden(false); }
    else if (status === 'success') setFailed(false);
  }), [qc]);

  if ((!offline && !failed) || hidden) return null;
  return (
    <div role="alert" className="sticky top-14 z-20 flex items-start gap-3 border-b border-warning-bg bg-warning-bg px-4 py-2.5 text-warning-ink md:top-14 md:px-8">
      <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <p className="min-w-0 flex-1 break-words text-sm"><b>{shell.offlineTitle}</b> {shell.offlineText}</p>
      <button type="button" onClick={() => setHidden(true)} aria-label={shell.offlineDismiss} title={shell.offlineDismiss} className="tap -my-2 -mr-2 grid shrink-0 place-items-center rounded-md hover:bg-harvest-200"><X className="h-4 w-4" aria-hidden /></button>
    </div>
  );
}
