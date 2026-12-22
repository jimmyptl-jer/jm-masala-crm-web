/**
 * App shell for all private screens (design system v3 "Trade Desk", DESIGN_SYSTEM.md): a dark green sidebar ("desk") with the
 * JM Masala logo, a cream top bar and, on phones, a bottom bar. Mounted by router.tsx inside RequireAuth; the page renders in the <Outlet />.
 *
 *  - Desktop sidebar: 248 px expanded, 64 px icon rail. It collapses automatically under 1280 px and by the collapse button;
 *    the choice is remembered in localStorage ('jm.nav'). Main entries in the design's order: Today, Inbox & approvals (gold count of
 *    quotes and e-mails waiting), Deals (orders and their PI), Buyers, Quotes & PIs, Price list, Payments, Dispatch, Stock; then a "More" group with the
 *    other pages; Settings (admin only), the Assistant note and the signed-in person at the bottom; a Search button (Ctrl/Cmd + K).
 *  - Top bar (md and up): breadcrumb, the bell (dot when follow-ups are due) and a "+ New" menu.
 *  - Phone: header with the page title (a Back button instead of the logo inside a section), search and sign-out, and a bottom bar:
 *    Today, Approvals (with the count), Rates, Buyers, More. More opens a sheet with the Create actions and every other page as a tile.
 * API: GET /buyers/summary (follow-ups due), GET /quotes?status=draft&limit=1 (draft count), GET /approvals and GET /emails (waiting counts).
 * Stock & lots, Dispatch and Reports from the design are not built yet, so they are not in the menu. Sign out is hidden in AUTH_BYPASS mode.
 */
import clsx from 'clsx';
import { useQuery } from '@tanstack/react-query';
import { Banknote, Percent, BadgeCheck, Bell, Megaphone, ChevronLeft, Columns3, FileText, FlaskConical, Handshake, IndianRupee, Inbox, LayoutDashboard, LogOut, MoreHorizontal, Package, PackageCheck, PanelLeftClose, PanelLeftOpen, Plus, Search, Settings as SettingsIcon, Truck, Users, Warehouse, Workflow } from 'lucide-react';
import { Suspense, useEffect, useMemo, useState, type ElementType, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { CommandPalette } from '@/components/CommandPalette';
import { useMediaQuery } from '@/components/quote/shared';
import { Sheet, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { AUTH_BYPASS, LIVE_MODE, hasRoute } from '@/lib/config';
import { useBuyerSummary } from '@/lib/hooks';
import type { QuoteList } from '@/lib/types';
import { t } from '@/strings';

const n = t.nav;

/** One menu entry. `count` shows a badge (red when `alert`); `end` matches the path exactly. */
interface Item { to: string; label: string; icon: ElementType; end?: boolean; count?: number; alert?: boolean; /** Screen not built yet: shown greyed out, no link. */ soon?: boolean }

/** Breadcrumb label of the first path segment. */
const SECTION: Record<string, string> = {
  payments: n.payments, commissions: n.commissions, dispatch: n.dispatch, stock: n.stock, '': n.today, pipeline: n.pipeline, buyers: n.buyers, inquiries: n.inquiries, samples: n.samples, quotes: n.quotes, quotations: n.quotes, approvals: n.approvals, campaigns: n.campaigns, 'follow-ups': n.followups,
  products: n.products, 'daily-rates': n.dailyRates, partners: n.partners, orders: n.orders, settings: n.settings,
};

/** Shell around every signed-in screen. Local state: sidebar preference, palette, the "+ New" and More menus, the Create sheet. */
export function Layout() {
  const { me, signOut, isAdmin } = useAuth();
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
  const due = useBuyerSummary().data?.totals.followups_due ?? 0;
  // drafts waiting on the approval queue (GET /approvals); hidden until that route is live
  const waitingQuotes = useQuery({ queryKey: ['approvals', 'count'], queryFn: () => api.get<{ total: number }>('/approvals').then((r) => r.total), staleTime: 60_000, enabled: hasRoute('GET', '/approvals') }).data ?? 0;
  const waitingEmails = useQuery({ queryKey: ['emails', 'count'], queryFn: () => api.get<{ total: number }>('/emails').then((r) => r.total), staleTime: 60_000, enabled: hasRoute('GET', '/emails') }).data ?? 0;
  const waiting = waitingQuotes + waitingEmails;
  // new mail from buyers and unknown senders in the copied business mailbox
  const drafts = useQuery({ queryKey: ['quotes', 'nav-drafts'], queryFn: () => api.get<QuoteList>('/quotes?status=draft&limit=1').then((r) => r.total), staleTime: 60_000 }).data ?? 0;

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

  const groups: { label?: string; items: Item[] }[] = [
    { items: [
      { to: '/', label: n.today, icon: LayoutDashboard, end: true },
      { to: '/approvals', label: n.approvals, icon: BadgeCheck, count: waiting || undefined, alert: waiting > 0 },
      { to: '/orders', label: n.orders, icon: PackageCheck },
      { to: '/buyers', label: n.buyers, icon: Users },
      { to: '/quotes', label: n.quotes, icon: FileText, count: drafts || undefined },
      { to: '/daily-rates', label: n.dailyRates, icon: IndianRupee },
      { to: '/payments', label: n.payments, icon: Banknote, soon: !hasRoute('GET', '/payments/outstanding') },
      { to: '/dispatch', label: n.dispatch, icon: Truck, soon: !hasRoute('GET', '/dispatch') },
      { to: '/stock', label: n.stock, icon: Warehouse, soon: !hasRoute('GET', '/lots') },
    ] },
    { label: n.groupMore, items: [
      { to: '/pipeline', label: n.pipeline, icon: Columns3 },
      { to: '/inquiries', label: n.inquiries, icon: Inbox },
      { to: '/follow-ups', label: n.followups, icon: Workflow, count: due || undefined, alert: true },
      { to: '/samples', label: n.samples, icon: FlaskConical },
      { to: '/campaigns', label: n.campaigns, icon: Megaphone },
      { to: '/products', label: n.products, icon: Package },
      { to: '/partners', label: n.partners, icon: Handshake },
      ...(isAdmin ? [{ to: '/commissions', label: n.commissions, icon: Percent, soon: !hasRoute('GET', '/commissions') }] : []),
    ] },
  ];
  /** Entries that lead somewhere (the greyed "soon" ones are left out of search and the phone menu). */
  const live = groups.flatMap((g) => g.items).filter((i) => !i.soon);
  const pages = useMemo(() => [...live.map((i) => ({ label: i.label, to: i.to })), ...(isAdmin ? [{ label: n.settings, to: '/settings' }] : []), { label: n.quoteTemplate, to: '/quotes/template' }],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isAdmin]);

  // breadcrumb: Home > section [> New / Edit / Details]
  const segs = pathname.split('/').filter(Boolean);
  const crumbs = [SECTION[segs[0] ?? ''] ?? segs[0] ?? n.today, ...(segs.length > 1 ? [segs[1] === 'new' ? n.pageNew : segs[segs.length - 1] === 'edit' ? n.pageEdit : n.pageDetails] : [])];
  const initials = (me?.full_name ?? 'JM').slice(0, 2).toUpperCase();
  const role = me?.role === 'admin' ? n.roleOwner : n.roleSales;

  /** Sidebar entry on the dark desk: 40 px, raised green when active; icon only in the rail. Counts are gold (red-tinted when `alert`). */
  const entry = (i: Item) => i.soon ? (
    <div key={i.to} aria-disabled="true" title={collapsed ? `${i.label} (${n.soon})` : n.soonHint}
      className={clsx('flex h-10 cursor-not-allowed items-center gap-2.5 rounded-lg text-sm text-desk-muted/70', collapsed ? 'justify-center px-0' : 'px-3')}>
      <i.icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
      {!collapsed && <span className="flex-1 truncate">{i.label}</span>}
      {!collapsed && <span className="rounded-full bg-desk-raised px-1.5 text-[10px] font-bold uppercase tracking-[0.05em] text-desk-muted">{n.soon}</span>}
    </div>
  ) : (
    <NavLink key={i.to} to={i.to} end={i.end} title={collapsed ? i.label : undefined}
      className={({ isActive }) => clsx(
        'relative flex h-10 items-center gap-2.5 rounded-lg text-sm transition-colors', collapsed ? 'justify-center px-0' : 'px-3',
        isActive ? 'bg-desk-hover font-semibold text-white [&>svg]:text-white' : 'text-desk-text hover:bg-desk-hover hover:text-white [&>svg]:text-desk-muted',
      )}>
      <i.icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
      {!collapsed && <span className="flex-1 truncate">{i.label}</span>}
      {i.count != null && !collapsed && (
        <span className="rounded-full bg-harvest px-2 text-xs font-bold text-desk">{i.count}</span>
      )}
      {i.count != null && collapsed && i.alert && <span className="absolute right-3 top-2 h-2 w-2 rounded-full bg-harvest" aria-hidden />}
    </NavLink>
  );

  return (
    <div className="min-h-dvh md:flex">
      {/* Desktop sidebar (hidden below md): the dark green desk */}
      <aside className={clsx('sticky top-0 hidden h-dvh shrink-0 flex-col bg-desk text-desk-text transition-[width] md:flex', collapsed ? 'w-16' : 'w-[248px]')}>
        <div className={clsx('flex h-[72px] items-center gap-2.5', collapsed ? 'justify-center' : 'px-4')}>
          <img src="/logo.png" alt={collapsed ? t.common.companyName : ''} title={collapsed ? t.common.companyName : undefined} className="h-10 w-10 shrink-0 rounded-md bg-surface object-contain p-0.5" />
          {!collapsed && (
            <div className="min-w-0 flex-1 leading-tight">
              <p className="font-display text-[22px] font-bold tracking-[0.03em] text-surface">{n.wordmark}</p>
              <p className="text-[11px] tracking-[0.12em] text-desk-muted">{n.wordmarkSub}</p>
            </div>
          )}
          {!collapsed && <button type="button" onClick={toggle} aria-label={n.collapse} title={n.collapse} className="tap grid place-items-center rounded-md text-desk-muted hover:bg-desk-hover hover:text-white"><PanelLeftClose className="h-4 w-4" strokeWidth={1.75} /></button>}
        </div>

        {collapsed ? (
          <button type="button" onClick={() => setPaletteOpen(true)} aria-label={n.search} title={`${n.search} (${n.searchKey})`} className="tap mx-auto mb-2 grid h-8 w-10 place-items-center rounded-md text-desk-muted hover:bg-desk-hover hover:text-white"><Search className="h-4 w-4" strokeWidth={1.75} /></button>
        ) : (
          <button type="button" onClick={() => setPaletteOpen(true)} className="mx-3 mb-3 flex h-9 items-center gap-2 rounded-lg bg-desk-raised px-3 text-sm text-desk-muted hover:text-white">
            <Search className="h-4 w-4" aria-hidden /><span className="flex-1 text-left">{n.search}</span><kbd className="rounded border border-desk-hover px-1 text-[10px]">{n.searchKey}</kbd>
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
          {!collapsed && <div className="mx-1 rounded-[10px] bg-desk-raised p-3 text-xs leading-relaxed text-desk-soft"><b className="text-white">{n.assistantTitle}</b><br />{n.assistantText}</div>}
          {collapsed && <button type="button" onClick={toggle} aria-label={n.expand} title={n.expand} className="tap grid h-9 w-full place-items-center rounded-md text-desk-muted hover:bg-desk-hover hover:text-white"><PanelLeftOpen className="h-4 w-4" strokeWidth={1.75} /></button>}
          <div className={clsx('flex items-center gap-2 rounded-md py-1.5', collapsed ? 'justify-center' : 'px-2')}>
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-harvest text-[11px] font-bold text-desk" title={collapsed ? (me?.full_name ?? n.fallbackName) : undefined}>{initials}</div>
            {!collapsed && <div className="min-w-0 flex-1 leading-tight"><p className="truncate text-sm font-semibold text-white">{me?.full_name ?? n.fallbackName}</p><p className="text-xs text-desk-muted">{role}</p></div>}
            {!collapsed && !AUTH_BYPASS && <button onClick={() => void signOut()} aria-label={n.signOut} className="tap grid place-items-center rounded-md text-desk-muted hover:bg-desk-hover hover:text-white"><LogOut className="h-4 w-4" /></button>}
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Desktop top bar: breadcrumb, bell, "+ New" */}
        <div className="sticky top-0 z-30 hidden h-14 items-center gap-3 border-b border-line bg-bg/95 px-8 backdrop-blur md:flex">
          <nav aria-label={n.breadcrumb} className="flex min-w-0 flex-1 items-center gap-2 text-sm">
            <Link to="/" className="text-ink-muted hover:text-ink">{n.home}</Link>
            {crumbs.map((c, i) => (
              <span key={`${c}-${i}`} className="flex items-center gap-2">
                <span className="text-ink-placeholder" aria-hidden>/</span>
                <span className={clsx('truncate', i === crumbs.length - 1 ? 'font-bold text-ink' : 'text-ink-muted')} aria-current={i === crumbs.length - 1 ? 'page' : undefined}>{c}</span>
              </span>
            ))}
          </nav>
          <Link to="/follow-ups" aria-label={due ? n.followupsDue(due) : n.followups} className="tap relative grid place-items-center rounded-md text-ink-secondary hover:bg-surface-hover">
            <Bell className="h-4 w-4" strokeWidth={1.75} />{due > 0 && <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-harvest ring-2 ring-bg" />}
          </Link>
          <div className="relative">
            <button type="button" aria-haspopup="menu" aria-expanded={newOpen} onClick={() => setNewOpen((v) => !v)} className="tap h-9 rounded-lg bg-brandgreen px-4 text-sm font-semibold text-white hover:bg-brandgreen-700 active:bg-brandgreen-800">{n.newMenu}</button>
            {newOpen && (
              <>
                <button type="button" aria-label={n.close} className="fixed inset-0 z-10 cursor-default" onClick={() => setNewOpen(false)} />
                <div role="menu" className="absolute right-0 z-20 mt-1 w-48 rounded-lg border border-line bg-surface p-1 shadow-pop">
                  <button type="button" role="menuitem" onClick={() => navigate('/quotes/new')} className="flex w-full rounded-md px-3 py-2 text-left text-sm text-ink-secondary hover:bg-surface-hover hover:text-ink">{n.newQuotation}</button>
                  <button type="button" role="menuitem" onClick={() => navigate('/buyers?new=1')} className="flex w-full rounded-md px-3 py-2 text-left text-sm text-ink-secondary hover:bg-surface-hover hover:text-ink">{n.addBuyer}</button>
                  <button type="button" role="menuitem" onClick={() => navigate('/inquiries/new')} className="flex w-full rounded-md px-3 py-2 text-left text-sm text-ink-secondary hover:bg-surface-hover hover:text-ink">{n.newInquiry}</button>
                  <button type="button" role="menuitem" onClick={() => navigate('/partners?new=1')} className="flex w-full rounded-md px-3 py-2 text-left text-sm text-ink-secondary hover:bg-surface-hover hover:text-ink">{n.addPartner}</button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Phone header (hidden from md up) */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 bg-desk pl-2 pr-3 text-white md:hidden">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            {/* inside a section (a detail, a form) the logo gives way to a Back button; the title says which page this is */}
            {segs.length > 1
              ? <button type="button" onClick={() => navigate(-1)} aria-label={n.back} className="tap grid shrink-0 place-items-center rounded-md text-desk-text hover:bg-desk-hover"><ChevronLeft className="h-6 w-6" strokeWidth={1.75} /></button>
              : <img src="/logo.png" alt="" className="ml-2 h-9 w-9 shrink-0 rounded-md bg-surface object-contain p-0.5" />}
            {segs.length === 0
              ? <span className="truncate font-display text-lg font-bold leading-tight tracking-[0.03em]">{n.wordmark}</span>
              : <span className="truncate text-[17px] font-semibold leading-tight text-white">{crumbs.join(' · ')}</span>}
            {!LIVE_MODE && segs.length === 0 && <span className="shrink-0 rounded-full bg-desk-raised px-2 py-0.5 text-[10px] font-bold text-desk-soft">{n.sampleBadge}</span>}
          </div>
          <div className="flex shrink-0 items-center">
            <button type="button" onClick={() => setPaletteOpen(true)} aria-label={n.search} className="tap grid place-items-center rounded-md text-desk-text hover:bg-desk-hover"><Search className="h-5 w-5" /></button>
            {!AUTH_BYPASS && <button onClick={() => void signOut()} aria-label={n.signOut} className="tap grid place-items-center rounded-md text-desk-text hover:bg-desk-hover"><LogOut className="h-5 w-5" /></button>}
          </div>
        </header>

        <main className="has-tabbar mx-auto w-full max-w-[1440px] flex-1 px-4 py-4 md:px-8 md:py-7"><Suspense fallback={<Spinner />}><Outlet /></Suspense></main>

        {/* Phone bottom bar: Today, Approvals (with the count), Rates, Buyers, More (Create and the other pages open in a sheet) */}
        <nav aria-label={n.mainNav} className="phone-bar safe-bottom fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 items-end border-t border-line bg-surface md:hidden">
          <Tab to="/" end icon={<LayoutDashboard className="h-5 w-5" strokeWidth={1.75} />} label={n.today} />
          <Tab to="/approvals" icon={<BadgeCheck className="h-5 w-5" strokeWidth={1.75} />} label={n.navApprovals} count={waiting || undefined} />
          <Tab to="/daily-rates" icon={<IndianRupee className="h-5 w-5" strokeWidth={1.75} />} label={n.navRates} />
          <Tab to="/buyers" icon={<Users className="h-5 w-5" strokeWidth={1.75} />} label={n.buyers} />
          <button type="button" aria-expanded={moreOpen} aria-haspopup="dialog" aria-label={n.moreNav} onClick={() => setMoreOpen((o) => !o)} className={clsx('tap relative flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold', moreOpen ? 'text-brandgreen' : 'text-ink-muted')}><MoreHorizontal className="h-5 w-5" strokeWidth={1.75} />{n.more}{due > 0 && <span aria-hidden className="absolute right-4 top-2 h-2 w-2 rounded-full bg-danger" />}</button>
        </nav>
      </div>

      {/* Phone "More": every other page as a large tile, grouped, in a sheet that closes on tap-outside, Escape or choosing a page */}
      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title={n.moreTitle}>
        <div className="space-y-5">
          <button type="button" onClick={() => { setMoreOpen(false); setCreateOpen(true); }} className="tap flex w-full items-center justify-center gap-2 rounded-lg bg-brandgreen px-4 text-sm font-semibold text-white hover:bg-brandgreen-700"><Plus className="h-4 w-4" aria-hidden />{n.create}</button>
          {groups.map((g, gi) => {
            const items = g.items.filter((i) => !i.soon && !['/', '/approvals', '/daily-rates', '/buyers'].includes(i.to));
            return items.length === 0 ? null : (
              <div key={gi}>
                <p className="px-1 pb-2 text-[11px] font-bold uppercase tracking-[0.05em] text-ink-muted">{g.label ?? n.groupMain}</p>
                <div className="grid grid-cols-2 gap-2">
                  {items.map((i) => (
                    <NavLink key={i.to} to={i.to} end={i.end} onClick={() => setMoreOpen(false)}
                      className={({ isActive }) => clsx('relative flex min-h-14 items-center gap-3 rounded-lg border px-3 text-sm font-bold', isActive ? 'border-brandgreen-200 bg-brandgreen-50 text-brandgreen' : 'border-line bg-surface text-ink hover:bg-surface-hover')}>
                      <i.icon className="h-5 w-5 shrink-0 text-ink-muted" strokeWidth={1.75} aria-hidden />
                      <span className="min-w-0 flex-1 leading-tight">{i.label}</span>
                      {i.count != null && <span className={clsx('rounded-full px-1.5 text-[11px] font-bold', i.alert ? 'bg-danger-bg text-danger-ink' : 'bg-surface-muted text-ink-secondary')}>{i.count}</span>}
                    </NavLink>
                  ))}
                </div>
              </div>
            );
          })}
          {isAdmin && (
            <NavLink to="/settings" onClick={() => setMoreOpen(false)} className={({ isActive }) => clsx('flex min-h-14 items-center gap-3 rounded-lg border px-3 text-sm font-bold', isActive ? 'border-brandgreen-200 bg-brandgreen-50 text-brandgreen' : 'border-line bg-surface text-ink hover:bg-surface-hover')}>
              <SettingsIcon className="h-5 w-5 shrink-0 text-ink-muted" strokeWidth={1.75} aria-hidden />{n.settings}
            </NavLink>
          )}
        </div>
      </Sheet>

      <Sheet open={createOpen} onClose={() => setCreateOpen(false)} title={n.create}>
        <div className="space-y-2">
          <Link to="/quotes/new" onClick={() => setCreateOpen(false)} className="tap flex items-center gap-3 rounded-lg border border-line px-4 py-3 text-sm font-bold text-ink hover:bg-surface-hover"><FileText className="h-4 w-4 text-ink-muted" aria-hidden />{n.newQuotation}</Link>
          <Link to="/buyers?new=1" onClick={() => setCreateOpen(false)} className="tap flex items-center gap-3 rounded-lg border border-line px-4 py-3 text-sm font-bold text-ink hover:bg-surface-hover"><Users className="h-4 w-4 text-ink-muted" aria-hidden />{n.addBuyer}</Link>
          <Link to="/inquiries/new" onClick={() => setCreateOpen(false)} className="tap flex items-center gap-3 rounded-lg border border-line px-4 py-3 text-sm font-bold text-ink hover:bg-surface-hover"><Inbox className="h-4 w-4 text-ink-muted" aria-hidden />{n.newInquiry}</Link>
          <Link to="/partners?new=1" onClick={() => setCreateOpen(false)} className="tap flex items-center gap-3 rounded-lg border border-line px-4 py-3 text-sm font-bold text-ink hover:bg-surface-hover"><Handshake className="h-4 w-4 text-ink-muted" aria-hidden />{n.addPartner}</Link>
        </div>
      </Sheet>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} pages={pages} />
    </div>
  );
}

/**
 * One item of the phone bottom bar: icon above a small label, forest green when its route is active, with an optional gold count.
 * @param props.to — route path. @param props.end — match the path exactly. @param props.icon — icon element. @param props.label — text under the icon. @param props.count — badge number.
 */
function Tab({ to, end, icon, label, count }: { to: string; end?: boolean; icon: ReactNode; label: string; count?: number }) {
  return (
    <NavLink to={to} end={end} className={({ isActive }) => clsx('tap relative flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold', isActive ? 'text-brandgreen' : 'text-ink-muted')}>
      {icon}{label}
      {count != null && <span className="absolute left-1/2 top-1 ml-1.5 rounded-full bg-harvest px-1.5 text-[10px] font-bold leading-4 text-desk">{count}</span>}
    </NavLink>
  );
}
