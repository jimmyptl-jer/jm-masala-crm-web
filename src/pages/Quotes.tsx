/**
 * Quotations list, route `/quotes` (alias `/quotations`; see web/src/router.tsx). See everything at a glance,
 * filter, and open a quotation. Layout follows DESIGN_SYSTEM.md and docs/UI-SCREENS.md.
 *
 * Tiles: waiting for approval (GET /approvals), sent and open with the API's open value, expiring in 3 days and won this month
 * (GET /dashboard). Status chips with counts filter the list; the table has a Product column. The chips, the Status dropdown and the
 * tiles filter on the status as shown (API `display_status`, owner 23 Dec 2026): the URL keeps `?status=`, the API gets `display_status`.
 * API: GET /quotes (paged, react-query infinite key ['quotes', filters]); one GET /quotes?display_status=&limit=1 per status chip for
 * the counts (key ['quotes', 'count', ...], so any quote change refreshes them); GET /quotes/export.xlsx (download); GET /buyers and GET /products for the
 * Country and Product filters; GET /quotes/:id (to duplicate) and the PDF link (useful for "Download PDF").
 * Filters live in the URL: ?status=&period=&from=&to=&product_id=&country=&q=. Period defaults to the current Indian
 * financial year (Apr to Mar). Money on a row is a decimal string formatted by `money`; nothing is added up here, so
 * the status cards show counts only (value totals need the API). The Quantity (MT) column and the item count under
 * the quote number need the API to return them.
 * The Country filter is not an API filter yet: while a country is chosen the list loads up to 500 quotes and is
 * filtered in the browser (the cards then count from those rows).
 */
import clsx from 'clsx';
import { useInfiniteQuery, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Download, FilePlus2, MoreHorizontal, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ApiError, api, qs } from '@/lib/api';
import { date, dateTime, moneyShort, todayIST } from '@/lib/format';
import { validityLapsed } from '@/lib/chase';
import { useBuyers, useDebounced, useProducts } from '@/lib/hooks';
import type { Dashboard, QuoteDetail, QuoteDisplayStatus, QuoteList, QuoteListRow } from '@/lib/types';
import { Button, EmptyState, ErrorNote, PageHeader, StatusBadge, errorMessage, useToast } from '@/components/ui';
import { BulkDelete } from '@/components/record/BulkDelete';
import { DuplicateSheet } from '@/components/quote/DuplicateSheet';
import { Chips, Tile, Tiles } from '@/components/today/DeskBits';
import { QuoteDashboardTiles } from '@/components/analytics/DashboardTiles';
import { hasRoute, PROBE_ID } from '@/lib/config';
import { QuoteRow } from '@/components/quote/QuoteRow';
import { RouterButton, usePdfFetcher } from '@/components/quote/shared';
import { t } from '@/strings';
import { useAuth } from '@/auth/AuthProvider';
import { ViewedEye } from '@/components/extras/ViewedMarker';
import { QuoteStepChip } from '@/components/quote/QuoteSteps';

const s = t.quotes;
const PAGE = 50;
/** Rows loaded at once while the browser-side country filter is on. */
const COUNTRY_LIMIT = 500;

/** The statuses as shown (API `display_status`), in the order of the Status dropdown and the chips. */
const STATUS_OPTIONS: QuoteDisplayStatus[] = ['draft', 'sent', 'under_negotiation', 'revised', 'accepted', 'converted_to_pi', 'rejected', 'expired'];
/** Chips left off a phone unless chosen (the dropdown still has them), so the row stays short. */
const PHONE_HIDDEN: QuoteDisplayStatus[] = ['revised', 'rejected'];
/** The status chips. `value` is the API `display_status` filter ('' = all). */
const CARDS: { value: QuoteDisplayStatus | ''; label: string }[] = [
  { value: '', label: s.cardAll },
  ...STATUS_OPTIONS.map((v) => ({ value: v, label: t.common.displayStatus[v] ?? v })),
];
/** Older links name a stored status (?status=won / lost / negotiating): the shown status they mean. */
const LEGACY_STATUS: Record<string, QuoteDisplayStatus> = { won: 'accepted', lost: 'rejected', negotiating: 'under_negotiation' };
/** The `status` URL param as a shown status ('' when it names none). */
function shownStatus(raw: string): QuoteDisplayStatus | '' {
  const v = LEGACY_STATUS[raw] ?? raw;
  return (STATUS_OPTIONS as string[]).includes(v) ? (v as QuoteDisplayStatus) : '';
}

/** Indian financial year (April to March) containing `ymd`: its dates and a label like '2026-27'. */
function fyOf(ymd: string, back = 0) {
  const [y = 0, m = 1] = ymd.split('-').map(Number);
  const start = (m >= 4 ? y : y - 1) - back;
  return { from: `${start}-04-01`, to: `${start + 1}-03-31`, label: `${start}-${String(start + 1).slice(2)}` };
}

/** Whole days from `a` to `b` (both 'YYYY-MM-DD'). */
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** The row's "..." menu: Duplicate, Download PDF, and the two actions that wait for later features. */
function RowMenu({ q }: { q: QuoteListRow }) {
  const [open, setOpen] = useState(false);
  const [dup, setDup] = useState<QuoteDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const fetchPdf = usePdfFetcher();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const label = q.number ?? s.draftNumber;
  const item = 'flex w-full items-center rounded-md px-3 py-2 text-left text-sm hover:bg-surface-hover disabled:cursor-not-allowed disabled:text-ink-placeholder disabled:hover:bg-transparent';

  const duplicate = async () => {
    setOpen(false);
    setBusy(true);
    try { setDup(await api.get<QuoteDetail>(`/quotes/${q.id}`)); } catch { toast(s.loadFailedDetail, 'error'); } finally { setBusy(false); }
  };
  const pdf = async () => {
    setOpen(false);
    if (q.current_revision === null) return;
    // the link is fetched first, so a pop-up blocker may stop the new tab: then open the PDF in this tab instead
    try {
      const { url } = await fetchPdf(q.id, q.current_revision);
      const w = window.open(url, '_blank');
      if (w) w.opener = null; else window.location.assign(url);
    } catch (e) { toast(errorMessage(e) || s.pdfFailed, 'error'); }
  };
  // Convert to PI: a Won quote becomes an order with its Proforma Invoice draft (POST /orders); an existing order is opened instead
  const toPi = async () => {
    setOpen(false);
    setBusy(true);
    try {
      const r = await api.post<{ id: string; order_no: string }>('/orders', { quote_id: q.id });
      void qc.invalidateQueries({ queryKey: ['orders'] });
      void qc.invalidateQueries({ queryKey: ['quote', q.id] });
      toast(t.orders.orderCreated(r.order_no));
      navigate(`/orders/${r.id}`);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'order_exists') {
        const found = await api.get<{ data: { id: string }[] }>(`/orders?quote_id=${q.id}`).catch(() => null);
        const id = found?.data.find(Boolean)?.id;
        if (id) { navigate(`/orders/${id}`); return; }
      }
      toast(errorMessage(e), 'error');
    } finally { setBusy(false); }
  };

  return (
    <div className="relative" onClick={(e) => e.stopPropagation()}>
      <button type="button" aria-label={s.menuLabel(label)} aria-expanded={open} disabled={busy} onClick={() => setOpen((v) => !v)}
        className="tap grid place-items-center rounded-lg text-ink-muted hover:bg-surface-muted"><MoreHorizontal className="h-4 w-4" /></button>
      {open && (
        <>
          <button type="button" aria-label="Close menu" className="fixed inset-0 z-10 cursor-default" onClick={() => setOpen(false)} />
          <div role="menu" className="absolute right-0 z-20 mt-1 w-52 rounded-xl border border-line-strong bg-surface p-1 shadow-pop">
            {hasRoute('POST', `/quotes/${PROBE_ID}/duplicate`) && <button type="button" role="menuitem" className={item} onClick={() => void duplicate()}>{s.menuDuplicate}</button>}
            <button type="button" role="menuitem" className={item} disabled={q.current_revision === null} title={q.current_revision === null ? s.menuNoPdf : undefined} onClick={() => void pdf()}>{s.menuPdf}</button>
            {hasRoute('POST', '/orders') && <button type="button" role="menuitem" className={item} disabled={q.status !== 'won'} title={q.status !== 'won' ? s.menuPiNote : undefined} onClick={() => void toPi()}>{s.menuPi}</button>}
            <button type="button" role="menuitem" className={item} disabled title={s.menuArchiveNote}>{s.menuArchive}</button>
          </div>
        </>
      )}
      {dup && <DuplicateSheet open onClose={() => setDup(null)} quote={dup} />}
    </div>
  );
}

/** Valid-until cell: the date (with the time for a quote issued from 23 Dec 2026), orange when 3 days or fewer remain, red when expired. */
function Valid({ q, today }: { q: QuoteListRow; today: string }) {
  if (!q.valid_until) return <span className="text-ink-placeholder">{'—'}</span>;
  const left = daysBetween(today, q.valid_until);
  // lapsed: after the exact time `valid_until_at` when there is one, else after the day
  const expired = q.status === 'expired' || validityLapsed(q, today);
  const soon = !expired && left <= 3 && (q.status === 'sent' || q.status === 'negotiating');
  return (
    <div className={clsx(expired ? 'text-danger-ink' : soon ? 'text-warning-ink' : 'text-ink-secondary')}>
      <div className={clsx((expired || soon) && 'font-bold')}>{q.valid_until_at ? dateTime(q.valid_until_at) : date(q.valid_until)}</div>
      {expired ? <div className="text-xs">{s.expiredWord}</div> : soon ? <div className="text-xs">{s.inDays(left)}</div> : null}
    </div>
  );
}

/** Quotations screen. Local state: the search box text, which mirrors the `q` URL param. */
export default function Quotes() {
  const [params, setParams] = useSearchParams();
  const toast = useToast();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const today = todayIST();
  // drafts for every open inquiry that has no quote yet, at today's Daily rates; nothing is issued or sent
  const draftAll = useMutation({
    mutationFn: () => api.post<{ created: unknown[]; skipped: { inquiry_code: string; reason: string }[]; remaining: number }>('/inquiries/draft-quotes', {}),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['quotes'] });
      void qc.invalidateQueries({ queryKey: ['inquiries'] });
      toast(s.draftsMade(r.created.length, r.skipped.length, r.remaining), r.created.length ? 'ok' : undefined);
      if (r.created.length) setParams({ status: 'draft' }, { replace: true });
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  // the tiles: GET /dashboard (open, expiring, won this month) and GET /approvals (waiting for an OK), each only when its route is live
  const dashOn = hasRoute('GET', '/dashboard');
  const approvalsOn = hasRoute('GET', '/approvals');
  const dash = useQuery({ queryKey: ['dashboard'], queryFn: () => api.get<Dashboard>('/dashboard'), enabled: dashOn });
  const approvals = useQuery({ queryKey: ['approvals'], queryFn: () => api.get<{ data: unknown[]; total: number }>('/approvals'), enabled: approvalsOn });
  const status = shownStatus(params.get('status') ?? '');
  const productId = params.get('product_id') ?? '';
  const country = params.get('country') ?? '';
  const urlQ = params.get('q') ?? '';
  const period = params.get('period') ?? 'fy';
  const [exporting, setExporting] = useState(false);

  const setParam = (changes: Record<string, string>) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(changes)) { if (v) next.set(k, v); else next.delete(k); }
      return next;
    }, { replace: true });

  // search box <-> URL (same two-effect pattern as before: typing is debounced, outside changes are copied in)
  const [search, setSearch] = useState(urlQ);
  const debounced = useDebounced(search, 300);
  const written = useRef(urlQ);
  useEffect(() => {
    const v = debounced.trim();
    if (v !== urlQ) { written.current = v; setParam({ q: v }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);
  useEffect(() => {
    if (urlQ !== written.current) { written.current = urlQ; setSearch(urlQ); }
  }, [urlQ]);

  // period -> from/to
  const fy = fyOf(today);
  const lastFy = fyOf(today, 1);
  const range = period === 'all' ? { from: '', to: '' }
    : period === 'lfy' ? { from: lastFy.from, to: lastFy.to }
    : period === 'custom' ? { from: params.get('from') ?? '', to: params.get('to') ?? '' }
    : { from: fy.from, to: fy.to };

  const buyers = useBuyers({ archived: 'all' });
  const products = useProducts({ archived: 'all' });
  const countries = useMemo(() => [...new Set((buyers.data ?? []).map((b) => b.country).filter((c): c is string => !!c))].sort(), [buyers.data]);
  const countryOf = useMemo(() => new Map((buyers.data ?? []).map((b) => [b.id, b.country ?? b.state ?? ''])), [buyers.data]);

  // everything except the status goes to the API; with a country chosen the status is applied in the browser too (the shown status)
  const clientMode = !!country;
  const base = { product_id: productId, from: range.from, to: range.to, q: urlQ };
  const filters = useMemo(() => ({ ...base, display_status: clientMode ? '' : status }), [productId, range.from, range.to, urlQ, status, clientMode]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useInfiniteQuery({
    queryKey: ['quotes', filters, clientMode],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api.get<QuoteList>(`/quotes${qs({ ...filters, limit: clientMode ? COUNTRY_LIMIT : PAGE, offset: pageParam })}`),
    getNextPageParam: (last) => (last.offset + last.data.length < last.total ? last.offset + last.limit : undefined),
  });
  const loaded = list.data?.pages.flatMap((p) => p.data) ?? [];
  const rows = clientMode
    ? loaded.filter((r) => countryOf.get(r.buyer_id) === country && (!status || r.display_status === status))
    : loaded;
  const total = clientMode ? rows.length : (list.data?.pages[0]?.total ?? 0);

  // card counts: one tiny request per status (same filters), or counted from the loaded rows in country mode
  const counts = useQueries({
    queries: CARDS.map((c) => ({
      queryKey: ['quotes', 'count', { ...base, display_status: c.value }],
      queryFn: () => api.get<QuoteList>(`/quotes${qs({ ...base, display_status: c.value, limit: 1, offset: 0 })}`).then((r) => r.total),
      enabled: !clientMode,
    })),
  });
  const countOf = (i: number): string => {
    const c = CARDS[i]!;
    if (clientMode) {
      const inCountry = loaded.filter((r) => countryOf.get(r.buyer_id) === country);
      return String(c.value ? inCountry.filter((r) => r.display_status === c.value).length : inCountry.length);
    }
    return counts[i]?.data === undefined ? '—' : String(counts[i]!.data);
  };

  const anyFilter = Boolean(status || urlQ || productId || country || period !== 'fy');
  const clearAll = () => { setSearch(''); setParams({}, { replace: true }); };

  const exportXlsx = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await api.download(`/quotes/export.xlsx${qs(filters)}`, 'quotes.xlsx');
      toast(s.exported);
    } catch (e) {
      toast(errorMessage(e) || s.exportFailed, 'error');
    } finally {
      setExporting(false);
    }
  };

  // administrators: record an existing quotation with its own printed number (POST /quotes/record-existing)
  const { isAdmin: admin } = useAuth();
  const canRecord = admin && hasRoute('POST', '/quotes/record-existing');
  const open = (q: QuoteListRow) => navigate(q.latest_state === 'draft' && q.quote_no === null ? `/quotes/${q.id}/edit` : `/quotes/${q.id}`);
  // on a phone two filters share a row and a long option never makes the page wider than the screen
  const ctl = 'h-11 min-w-0 max-w-full basis-[calc(50%-0.25rem)] grow sm:grow-0 sm:basis-auto rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink hover:border-line-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25';

  return (
    <div className="space-y-4">
      <PageHeader
        title={s.pageTitle}
        subtitle={s.pageSubtitle}
        actions={(
          <>
            {hasRoute('POST', '/inquiries/draft-quotes') && <Button variant="secondary" onClick={() => draftAll.mutate()} loading={draftAll.isPending}>{!draftAll.isPending && <FilePlus2 className="h-4 w-4" aria-hidden />}{s.draftFromInquiries}</Button>}
            {canRecord && <RouterButton variant="secondary" to="/quotes/record">{t.recordExisting.quoteButton}</RouterButton>}
            {hasRoute('GET', '/quotes/export.xlsx') && <Button variant="secondary" onClick={() => void exportXlsx()} loading={exporting} disabled={exporting}>{!exporting && <Download className="h-4 w-4" aria-hidden />}{s.export}</Button>}
            <BulkDelete kind="quote" items={rows.map((q) => ({ id: q.id, label: q.number ?? s.draftLabel, sub: [q.buyer_name, q.products].filter(Boolean).join(' · ') }))} />
          </>
        )}
        action={<RouterButton to="/quotes/new">{s.newQuotation}</RouterButton>}
      />

      {/* the financial year's quotation dashboard (GET /reports/quotations; admin and sales) */}
      <QuoteDashboardTiles />

      {/* figures from GET /dashboard and GET /approvals (counts and the API's own totals; nothing is added up here) */}
      <Tiles label={s.tilesLabel}>
        <Tile to="/approvals" label={s.tileWaiting} value={approvals.data ? String(approvals.data.total) : '—'} sub={approvalsOn ? s.tileWaitingSub : s.notLive} accent={!!approvals.data?.total} />
        <Tile onClick={() => setParam({ status: 'sent' })} pressed={status === 'sent'} label={s.tileOpen} value={dash.data ? String(dash.data.counts.awaiting_reply + dash.data.counts.negotiating) : '—'}
          sub={dash.data ? (dash.data.open_value?.length ? dash.data.open_value.map((r) => moneyShort(r.total, r.currency)).join(' · ') : s.tileOpenSub(dash.data.counts.negotiating)) : s.notLive} />
        <Tile label={s.tileExpiring} value={dash.data ? String(dash.data.expiring.length) : '—'} to={dash.data?.expiring[0] ? `/quotes/${dash.data.expiring[0].id}` : undefined}
          sub={dash.data ? (dash.data.expiring[0] ? `${dash.data.expiring[0].buyer_name}, ${dash.data.expiring[0].valid_until_at ? dateTime(dash.data.expiring[0].valid_until_at) : date(dash.data.expiring[0].valid_until)}` : s.tileExpiringNone) : s.notLive} subTone={dash.data?.expiring.length ? 'warn' : undefined} />
        <Tile onClick={() => setParam({ status: 'accepted' })} pressed={status === 'accepted'} label={s.tileWon} value={dash.data ? String(dash.data.counts.won_this_month) : '—'} sub={dash.data ? s.tileWonSub(dash.data.counts.lost_this_month) : s.notLive} />
      </Tiles>

      {/* status chips with counts (the same filter as the Status dropdown) */}
      <Chips label={s.cardsLabel} value={status} onChange={(v) => setParam({ status: v })}
        items={CARDS.map((c, i) => ({ value: c.value, label: c.label, count: countOf(i), className: c.value && c.value !== status && PHONE_HIDDEN.includes(c.value) ? 'hidden sm:inline-flex' : undefined }))} />

      {/* filter bar */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative block min-w-[220px] flex-1">
          <span className="sr-only">{s.searchLabel}</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={s.searchPlaceholder} className={clsx(ctl, 'w-full pl-9')} />
        </label>
        <select aria-label={s.statusFilter2} value={status} onChange={(e) => setParam({ status: e.target.value })} className={ctl}>
          <option value="">{s.allStatuses}</option>
          {STATUS_OPTIONS.map((v) => <option key={v} value={v}>{t.common.displayStatus[v] ?? v}</option>)}
        </select>
        <select aria-label={s.country} value={country} onChange={(e) => setParam({ country: e.target.value })} className={ctl}>
          <option value="">{s.allCountries}</option>
          {countries.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select aria-label={s.productFilter} value={productId} onChange={(e) => setParam({ product_id: e.target.value })} className={ctl}>
          <option value="">{s.allProducts}</option>
          {(products.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}{p.grade ? ` – ${p.grade}` : ''}</option>)}
        </select>
        <label className="relative">
          <span className="sr-only">{s.period}</span>
          <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
          <select value={period} onChange={(e) => setParam({ period: e.target.value === 'fy' ? '' : e.target.value, from: '', to: '' })} className={clsx(ctl, 'pl-9')}>
            <option value="fy">{s.periodFy(fy.label)}</option>
            <option value="lfy">{s.periodLastFy(lastFy.label)}</option>
            <option value="all">{s.periodAll}</option>
            <option value="custom">{s.periodCustom}</option>
          </select>
        </label>
        {period === 'custom' && (
          <>
            <input type="date" aria-label={t.quotes.dateFrom} value={range.from} max={range.to || undefined} onChange={(e) => setParam({ from: e.target.value })} className={ctl} />
            <input type="date" aria-label={t.quotes.dateTo} value={range.to} min={range.from || undefined} onChange={(e) => setParam({ to: e.target.value })} className={ctl} />
          </>
        )}
        {anyFilter && <Button variant="ghost" onClick={clearAll}>{s.clearAllFilters}</Button>}
      </div>

      {list.isError && <ErrorNote error={list.error} onRetry={() => void list.refetch()} />}

      {list.isLoading && (
        <div className="space-y-2" role="status" aria-label={t.common.loading}>
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl border border-line-strong bg-surface-muted" />)}
        </div>
      )}

      {list.isSuccess && rows.length === 0 && (
        <div className="glass-panel p-6">
          {anyFilter ? (
            <EmptyState title={s.filteredEmpty}>{s.filteredEmptyHint}</EmptyState>
          ) : (
            <EmptyState title={s.emptyTitle}>{s.emptyHint}</EmptyState>
          )}
        </div>
      )}

      {rows.length > 0 && (
        <>
          {/* wide screens: a table; click a row to open it */}
          <div className="card hidden overflow-x-auto md:block">
            <table className="w-full min-w-[880px] text-left text-[13.5px]">
              <thead className="bg-surface-muted">
                <tr className="text-[11px] font-bold uppercase tracking-[0.06em] text-ink-muted">
                  <th className="px-4 py-2.5">{s.colQuoteNo}</th><th className="px-4 py-2.5">{s.colBuyer}</th><th className="px-4 py-2.5">{s.colProduct}</th>
                  <th className="px-4 py-2.5 text-right">{s.colValue}</th><th className="px-4 py-2.5">{s.colValid}</th><th className="px-4 py-2.5">{s.colStatus}</th><th className="w-10 px-2 py-2.5"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((q) => (
                  <tr key={q.id} tabIndex={0} onClick={() => open(q)} onKeyDown={(e) => { if (e.key === 'Enter') open(q); }}
                    aria-label={s.rowAria(q.number ?? s.draftNumber, q.buyer_name)} className="cursor-pointer align-top hover:bg-surface-hover focus-visible:bg-surface-hover">
                    <td className="px-4 py-3"><div className="flex items-center gap-1.5 whitespace-nowrap font-bold text-ink">{q.number ?? s.draftNumber}<ViewedEye views={q.views} /></div>{q.latest_state === 'draft' && q.quote_no ? <div className="text-xs text-warning-ink">{s.revisionDraft}</div> : null}</td>
                    <td className="px-4 py-3"><Link to={`/buyers/${q.buyer_id}`} onClick={(e) => e.stopPropagation()} className="font-bold text-ink hover:text-paprika hover:underline">{q.buyer_name}</Link><div className="text-xs text-ink-muted">{countryOf.get(q.buyer_id) || '—'}</div></td>
                    <td className="px-4 py-3 text-ink-secondary">{q.products || <span className="text-ink-muted">{s.noProducts}</span>}</td>
                    <td className="num whitespace-nowrap px-4 py-3 font-bold text-ink">{moneyShort(q.grand_total, q.currency)}{q.show_total === false && q.grand_total && <span className="block text-xs font-normal text-ink-muted">{t.quoteDetail.fromOptions}</span>}</td>
                    <td className="px-4 py-3"><Valid q={q} today={today} /></td>
                    <td className="px-4 py-3"><StatusBadge status={q.status} display={q.display_status} /><QuoteStepChip progress={q.progress} className="mt-1 block whitespace-nowrap" /></td>
                    <td className="px-2 py-2"><RowMenu q={q} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* phones: one card per quotation */}
          <ul className="grid gap-3 md:hidden">{rows.map((q) => <li key={q.id}><QuoteRow q={q} /></li>)}</ul>

          <div className="flex flex-col items-center gap-2">
            <p className="text-sm text-ink-muted" aria-live="polite">{s.showing(rows.length, total)}{clientMode && ` · ${s.countryNote}`}</p>
            {!clientMode && list.hasNextPage && (
              <Button variant="secondary" className="w-full max-w-xs" onClick={() => void list.fetchNextPage()} loading={list.isFetchingNextPage}>{s.loadMore}</Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
