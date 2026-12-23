/**
 * Proforma Invoices (route `/pis`): its own module in the menu, right after Quotations (owner, 23 Dec 2026: Quotations and Proforma
 * Invoices are two separate modules). One row per order whose PI has a number (issued or recorded): PI number, buyer, PI date, grand
 * total, the PI's own status (`pi_status` from the API: Draft … Completed, Cancelled; the deal status while an older API leaves it out)
 * and a "Recorded" chip for one recorded from an existing document. A row opens the deal page `/orders/:id`, which shows the PI with
 * Print (letterhead paper included), Send and its edit history. Administrators also get "Record existing PI" (`/orders/record`).
 * API: GET /orders?has_pi=1&q&limit&offset (react-query infinite key ['orders', 'pis', filters], so any order change refreshes it).
 * Filters live in the URL: ?q= (PI, order or quote number, or the buyer's name; matched by the API) and ?status= (a `pi_status`, sent to
 * the API as `pi_status=`, which works it out and pages the result).
 * Roles: admin, sales and accounts (router.tsx, G.office); warehouse sees no money and does not get this page. The grand total is the
 * API's decimal string shown with `moneyShort`; nothing is added up here.
 */
import clsx from 'clsx';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, qs } from '@/lib/api';
import { date, moneyShort } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { hasRoute } from '@/lib/config';
import { canSeeMoney } from '@/lib/roles';
import type { OrderRow, PiStatus } from '@/lib/types';
import { Button, EmptyState, ErrorNote, PageHeader } from '@/components/ui';
import { RouterButton } from '@/components/quote/shared';
import { PiDashboardTiles } from '@/components/analytics/DashboardTiles';
import { useAuth } from '@/auth/AuthProvider';
import { t } from '@/strings';
import { piList as s } from '@/strings/piList';

const PAGE = 50;
/** The PI's own statuses, in lifecycle order (PiStatus). */
const STATUSES: PiStatus[] = ['draft', 'issued', 'sent', 'awaiting_advance', 'partially_paid', 'advance_received', 'processing', 'ready_for_dispatch', 'dispatched', 'completed', 'cancelled'];
const TONE: Partial<Record<string, string>> = {
  awaiting_advance: 'bg-warning-bg text-warning-ink', partially_paid: 'bg-warning-bg text-warning-ink', advance_received: 'bg-info-bg text-info-ink',
  dispatched: 'bg-success-bg text-success-ink', completed: 'bg-success-bg text-success-ink', cancelled: 'bg-danger-bg text-danger-ink',
};

function RecordedChip() {
  return <span title={s.recordedTitle} className="whitespace-nowrap rounded-md bg-info-bg px-2 py-0.5 text-xs font-semibold text-info-ink">{s.recorded}</span>;
}

/** The PI's own status when the API sends it, else the deal status (older answers). */
function PiStatusPill({ r }: { r: OrderRow }) {
  const label = r.pi_status ? s.status[r.pi_status] ?? r.pi_status : t.orders.status[r.status] ?? r.status;
  const tone = (r.pi_status && TONE[r.pi_status]) || 'border border-line bg-surface text-ink-secondary';
  return <span className={clsx('inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-[11.5px] font-bold', tone)}>{label}</span>;
}

export default function ProformaInvoices() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { role, isAdmin } = useAuth();
  const seeMoney = canSeeMoney(role);
  // administrators: record a PI made outside the CRM with its own number (POST /orders/record-existing)
  const canRecord = isAdmin && hasRoute('POST', '/orders/record-existing');
  const status = params.get('status') ?? '';
  const urlQ = params.get('q') ?? '';

  const setParam = (changes: Record<string, string>) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(changes)) { if (v) next.set(k, v); else next.delete(k); }
      return next;
    }, { replace: true });

  // search box <-> URL (the same two-effect pattern as Quotations: typing is debounced, outside changes are copied in)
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

  // the PI status is filtered by the API (pi_status=)
  const filters = { has_pi: '1', q: urlQ, pi_status: status };
  const list = useInfiniteQuery({
    queryKey: ['orders', 'pis', filters],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api.get<{ data: OrderRow[]; total: number }>(`/orders${qs({ ...filters, limit: PAGE, offset: pageParam })}`),
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + p.data.length, 0);
      return last.data.length > 0 && loaded < last.total ? loaded : undefined;
    },
  });
  // only numbered PIs (should an older API ignore has_pi, drafts are left out here too)
  const all = (list.data?.pages.flatMap((p) => p.data) ?? []).filter((r) => !!r.pi_no);
  const rows = all;
  const total = list.data?.pages[0]?.total ?? 0;
  const anyFilter = Boolean(urlQ || status);
  const clear = () => { setSearch(''); setParam({ q: '', status: '' }); };
  const open = (r: OrderRow) => navigate(`/orders/${r.id}`);

  return (
    <div className="space-y-4">
      <PageHeader title={s.title} subtitle={s.subtitle}
        actions={canRecord ? <RouterButton variant="secondary" to="/orders/record">{t.recordExisting.piButton}</RouterButton> : undefined} />

      {/* the financial year's PI dashboard (GET /reports/pis; admin, sales, accounts) */}
      <PiDashboardTiles />

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative block min-w-0 flex-1 basis-[220px]">
          <span className="sr-only">{s.searchLabel}</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={s.searchPlaceholder}
            className="h-11 w-full min-w-0 rounded-lg border border-line-strong bg-surface pl-9 pr-3 text-base text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25 md:text-sm" />
        </label>
        <select aria-label={s.statusFilter} value={status} onChange={(e) => setParam({ status: e.target.value })}
          className="h-11 min-w-0 max-w-full rounded-lg border border-line-strong bg-surface px-3 text-base text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25 md:text-sm">
          <option value="">{`${s.statusFilter}: ${s.allStatuses}`}</option>
          {STATUSES.map((v) => <option key={v} value={v}>{s.status[v]}</option>)}
        </select>
        {anyFilter && <Button variant="ghost" onClick={clear}>{s.clearFilters}</Button>}
      </div>

      {list.isError && <ErrorNote error={list.error} onRetry={() => void list.refetch()} />}

      {list.isLoading && (
        <div className="space-y-2" role="status" aria-label={t.common.loading}>
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl border border-line-strong bg-surface-muted" />)}
        </div>
      )}

      {list.isSuccess && rows.length === 0 && (
        <div className="glass-panel p-6">
          {anyFilter ? <EmptyState title={s.filteredEmpty}>{s.filteredEmptyHint}</EmptyState> : <EmptyState title={s.emptyTitle}>{s.emptyHint}</EmptyState>}
        </div>
      )}

      {rows.length > 0 && (
        <>
          {/* wide screens: a table; click a row to open the PI */}
          <div className="card hidden overflow-x-auto md:block">
            <table className="w-full min-w-[760px] text-left text-[13.5px]">
              <thead className="bg-surface-muted">
                <tr className="text-[11px] font-bold uppercase tracking-[0.06em] text-ink-muted">
                  <th className="px-4 py-2.5">{s.colPi}</th><th className="px-4 py-2.5">{s.colBuyer}</th><th className="px-4 py-2.5">{s.colDate}</th>
                  {seeMoney && <th className="px-4 py-2.5 text-right">{s.colValue}</th>}<th className="px-4 py-2.5">{s.colStatus}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr key={r.id} tabIndex={0} onClick={() => open(r)} onKeyDown={(e) => { if (e.key === 'Enter') open(r); }}
                    aria-label={s.rowAria(r.pi_no ?? '', r.buyer_name ?? '')} className="cursor-pointer align-top hover:bg-surface-hover focus-visible:bg-surface-hover">
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5"><span className="whitespace-nowrap font-bold text-paprika">{r.pi_no}</span>{r.external && <RecordedChip />}</div>
                      <div className="text-xs text-ink-muted">{s.order(r.order_no)}</div>
                    </td>
                    <td className="px-4 py-3 font-bold text-ink">{r.buyer_name || '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-ink-secondary">{date(r.pi_issued_at ?? null)}</td>
                    {seeMoney && <td className="num whitespace-nowrap px-4 py-3 text-right font-bold text-ink">{moneyShort(r.grand_total, r.currency)}</td>}
                    <td className="px-4 py-3"><PiStatusPill r={r} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* phones: one card per PI */}
          <ul className="grid gap-3 md:hidden">
            {rows.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => open(r)} aria-label={s.rowAria(r.pi_no ?? '', r.buyer_name ?? '')}
                  className="card block min-h-tap w-full p-4 text-left transition-colors hover:bg-surface-hover active:bg-surface-hover">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2"><span className="break-all text-base font-bold text-paprika">{r.pi_no}</span>{r.external && <RecordedChip />}</div>
                      <div className="break-words text-base text-ink">{r.buyer_name || '—'}</div>
                    </div>
                    <PiStatusPill r={r} />
                  </div>
                  <div className="mt-1 break-words text-sm text-ink-muted">{date(r.pi_issued_at ?? null)} · {s.order(r.order_no)}</div>
                  {seeMoney && <div className="mt-2 text-base font-bold tabular-nums text-ink">{moneyShort(r.grand_total, r.currency)}</div>}
                </button>
              </li>
            ))}
          </ul>

          <div className="flex flex-col items-center gap-2">
            <p className="text-sm text-ink-muted" aria-live="polite">{s.showing(rows.length, total)}</p>
            {list.hasNextPage && <Button variant="secondary" className="w-full max-w-xs" onClick={() => void list.fetchNextPage()} loading={list.isFetchingNextPage}>{s.loadMore}</Button>}
          </div>
        </>
      )}
    </div>
  );
}
