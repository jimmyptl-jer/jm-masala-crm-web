/**
 * Products & Pricing screen (route /products): the catalogue as a card grid (one card per product name, its
 * grades grouped inside) or a flat table. Clicking a product opens its own page (/products/:name, see
 * pages/ProductDetail.tsx); Add and Edit are full pages too (/products/new, /products/:name/edit).
 * API: GET /products via useProducts (react-query key ['products', { q, archived }]). Everyone signed in can
 * read the list; only admins see Add and Edit (the API also enforces this with a 403). Products are archived,
 * never deleted (BR-12). Counts and the "last updated" date are worked out from the loaded rows (no money is
 * added up). Mounted by router.tsx. Three tabs: Products (this list), Daily rates (components/products/DailyRates.tsx, the per-kg
 * rate of every grade; `/products?tab=daily-rates` opens it directly) and, for administrators only, Price calculator
 * (components/products/PriceCalculator.tsx, the export price sheet; `/products?tab=calculator`).
 * Roles (lib/roles.ts): everyone reads the catalogue; warehouse gets no rates or GST from the API, so the rate and GST columns and the
 * "priced" count are left out for it (canSeeMoney); the Daily rates tab only for roles that may call GET /price-list (admin and sales).
 * Local state: q (search), status (active / all) and view (grid / table).
 */
import clsx from 'clsx';
import { CalendarClock, Layers, Package, Pencil, Plus, Search, Table2, LayoutGrid, Tag, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { DailyRates } from '@/components/products/DailyRates';
import { PriceCalculator } from '@/components/products/PriceCalculator';
import { Stat, Thumb, group } from '@/components/products/shared';
import { Button, EmptyState, ErrorNote, PageHeader, Spinner, StatGrid } from '@/components/ui';
import { hasRoute } from '@/lib/config';
import { date, money, qty } from '@/lib/format';
import { canSeeMoney } from '@/lib/roles';
import { useDebounced, useProducts } from '@/lib/hooks';
import { isApprovedProduct } from '@/lib/products';
import { SpecStatusChip } from '@/components/products/spec';
import { t } from '@/strings';
import { spec as ss } from '@/strings/spec';

const s = t.products;

/** Products & Pricing screen (route /products). */
export default function Products() {
  const { isAdmin, role } = useAuth();
  const seeMoney = canSeeMoney(role);
  const ratesTab = hasRoute('GET', '/price-list');
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  type Tab = 'products' | 'daily-rates' | 'calculator';
  const wanted = params.get('tab');
  // the price calculator shows cost and margin, so it is for administrators only (the API refuses everyone else)
  const tab: Tab = wanted === 'daily-rates' && ratesTab ? 'daily-rates' : wanted === 'calculator' && isAdmin ? 'calculator' : 'products';
  const setTab = (next: Tab) => setParams(next === 'products' ? {} : { tab: next }, { replace: true });
  const tabs: (readonly [Tab, string])[] = [['products', s.tabProducts], ...(ratesTab ? [['daily-rates', s.tabDaily] as const] : []), ...(isAdmin ? [['calculator', s.tabCalculator] as const] : [])];
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'active' | 'all'>('active');
  const [view, setView] = useState<'grid' | 'table'>('grid');
  // the quality specification filter (owner, 23 Dec 2026): Verified or Pending grades only, worked out from the loaded list
  const [specFilter, setSpecFilter] = useState<'all' | 'verified' | 'pending'>('all');
  const dq = useDebounced(q.trim(), 300);

  const query = useProducts({ q: dq || undefined, archived: status === 'all' ? 'all' : 'false' });
  const all = useProducts({ archived: 'false' });
  const rows = useMemo(() => (query.data ?? []).filter((p) => isApprovedProduct(p.name) && (specFilter === 'all' || (p.spec_status === 'verified') === (specFilter === 'verified'))), [query.data, specFilter]);
  const groups = useMemo(() => group(rows), [rows]);
  const activeRows = useMemo(() => (all.data ?? []).filter((p) => isApprovedProduct(p.name)), [all.data]);
  const draftCount = new Set(activeRows.filter((p) => p.status === 'draft').map((p) => p.name)).size;
  const lastUpdated = activeRows.map((p) => p.updated_at).filter(Boolean).sort().at(-1);
  const open = (name: string) => navigate(`/products/${encodeURIComponent(name)}`);
  const edit = (name: string) => navigate(`/products/${encodeURIComponent(name)}/edit`);

  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader
        title={s.title}
        subtitle={isAdmin ? s.subtitle : `${s.subtitle} ${s.readOnlyNote}`}
        actions={isAdmin ? <Button onClick={() => navigate('/products/new')}><Plus className="h-5 w-5" aria-hidden />{s.add}</Button> : undefined}
      />

      <StatGrid long label={s.title}>
        <Stat icon={<Package />} label={s.statProducts} value={all.isPending ? '—' : new Set(activeRows.filter((p) => p.status !== 'draft').map((p) => p.name)).size} sub={draftCount ? s.statDraftsSub(draftCount) : s.statProductsSub} tint="bg-surface-muted text-ink-muted" />
        <Stat icon={<Layers />} label={s.statGrades} value={all.isPending ? '—' : activeRows.length} sub={s.statGradesSub} tint="bg-surface-muted text-ink-muted" />
        {seeMoney && <Stat icon={<Tag />} label={s.statPriced} value={all.isPending ? '—' : activeRows.filter((p) => p.ref_rate_usd || p.ref_rate_inr).length} sub={s.statPricedSub} tint="bg-surface-muted text-ink-muted" />}
        <Stat icon={<CalendarClock />} label={s.statUpdated} value={lastUpdated ? date(lastUpdated) : '—'} sub={s.statUpdatedSub} tint="bg-surface-muted text-ink-muted" />
      </StatGrid>

      {tabs.length > 1 && <div role="tablist" aria-label={s.tabsLabel} className="flex flex-wrap gap-1 border-b border-line">
        {tabs.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={clsx('tap -mb-px whitespace-nowrap border-b-2 px-4 text-sm font-semibold', tab === key ? 'border-paprika text-paprika' : 'border-transparent text-ink-secondary hover:text-ink')}>{label}</button>
        ))}
      </div>}

      {tab === 'daily-rates' && <DailyRates />}
      {tab === 'calculator' && <PriceCalculator />}

      <div className={tab === 'products' ? undefined : 'hidden'}>
        <section className="card min-w-0 p-4 md:px-5 md:py-[18px]" aria-label={s.title}>
          <div className="mb-4 flex flex-wrap items-end gap-2">
            <label className="relative block min-w-0 basis-full flex-1 sm:basis-52">
              <span className="sr-only">{s.searchLabel}</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
              <input type="search" inputMode="search" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} placeholder={s.searchPlaceholder}
                className="h-11 w-full rounded-lg border border-line-input bg-surface pl-10 pr-3 text-sm text-ink placeholder:text-ink-placeholder focus:border-paprika focus:outline-none focus:ring-2 focus:ring-paprika/20" />
            </label>
            <label className="block">
              <span className="sr-only">{s.statusLabel}</span>
              <select value={status} onChange={(e) => setStatus(e.target.value as 'active' | 'all')} className="h-11 rounded-lg border border-line-input bg-surface px-3 text-sm text-ink">
                <option value="active">{s.statusActive}</option><option value="all">{s.statusAll}</option>
              </select>
            </label>
            <label className="block">
              <span className="sr-only">{ss.filterLabel}</span>
              <select value={specFilter} onChange={(e) => setSpecFilter(e.target.value as 'all' | 'verified' | 'pending')} className="h-11 rounded-lg border border-line-input bg-surface px-3 text-sm text-ink">
                <option value="all">{ss.filterAll}</option><option value="verified">{ss.filterVerified}</option><option value="pending">{ss.filterPending}</option>
              </select>
            </label>
            <div role="group" aria-label={s.viewLabel} className="inline-flex rounded-lg border border-line-input bg-surface p-1">
              {([['grid', s.viewGrid, <LayoutGrid key="g" className="h-4 w-4" />], ['table', s.viewTable, <Table2 key="t" className="h-4 w-4" />]] as const).map(([key, label, icon]) => (
                <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}
                  className={clsx('tap inline-flex items-center gap-1.5 rounded-md px-3 text-sm font-semibold', view === key ? 'bg-paprika text-onpaprika' : 'text-ink-secondary hover:bg-surface-hover')}>{icon}{label}</button>
              ))}
            </div>
          </div>

          {query.isPending ? <Spinner /> : query.isError ? <ErrorNote error={query.error} onRetry={() => void query.refetch()} /> : groups.length === 0 ? (
            <EmptyState title={dq || status === 'all' || specFilter !== 'all' ? s.noMatch : s.empty}>{!dq && status === 'active' && specFilter === 'all' && (isAdmin ? s.emptyAdmin : s.emptySales)}</EmptyState>
          ) : view === 'grid' ? (
            <ul className={clsx('grid gap-3 sm:grid-cols-2', 'xl:grid-cols-3 2xl:grid-cols-4')}>
              {groups.map((g) => (
                <li key={g.name}>
                  <button type="button" onClick={() => open(g.name)} aria-label={s.openProduct(g.name)}
                    className="block h-full w-full overflow-hidden rounded-xl border border-line bg-surface text-left transition-colors hover:border-paprika-200 hover:bg-paprika-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-paprika/40">
                    <Thumb src={g.image} name={g.name} className="h-32 w-full" />
                    <span className="block p-3">
                      <span className="flex items-start justify-between gap-2">
                        <span className="min-w-0 break-words text-[15px] font-bold text-ink">{g.name}</span>
                        <span className={clsx('shrink-0 rounded-md px-2 py-0.5 text-[11.5px] font-bold', g.archived ? 'bg-surface-muted text-ink-secondary' : g.rows.every((r) => r.status === 'draft') ? 'bg-warning-bg text-warning-ink' : 'bg-success-bg text-success-ink')}>{g.archived ? s.archivedBadge : g.rows.every((r) => r.status === 'draft') ? s.draftBadge : s.statusActive}</span>
                      </span>
                      <span className="mt-2 block space-y-1 text-xs text-ink-muted">
                        <span className="flex items-center gap-1.5"><Layers className="h-3.5 w-3.5" aria-hidden />{s.grades(g.rows.length)}<SpecStatusChip className="ml-1" status={g.rows.every((r) => r.spec_status === 'verified') ? 'verified' : 'pending'} /></span>
                        <span className="flex items-center gap-1.5"><Package className="h-3.5 w-3.5" aria-hidden />{g.packing.length ? s.packagings(g.packing.length) : s.noPackaging}</span>
                        {g.updated && <span className="flex items-center gap-1.5"><TrendingUp className="h-3.5 w-3.5" aria-hidden />{s.updatedOn(date(g.updated))}</span>}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="overflow-x-auto">
              <table className="rt w-full text-left text-[13.5px] md:min-w-[720px]">
                <thead><tr className="border-b-[1.5px] border-line-strong text-xs text-ink-muted">
                  <th className="px-2 py-2 font-semibold">{s.colProduct}</th><th className="px-2 py-2 font-semibold">{s.colGrade}</th><th className="px-2 py-2 font-semibold">{s.fUnit}</th>
                  {seeMoney && <th className="px-2 py-2 font-semibold">{s.fGst}</th>}<th className="px-2 py-2 font-semibold">{s.fHs}</th>
                  {seeMoney && <><th className="px-2 py-2 text-right font-semibold">{s.colRefUsd}</th><th className="px-2 py-2 text-right font-semibold">{s.colRefInr}</th></>}
                  <th className="px-2 py-2 font-semibold">{s.colUpdated}</th><th className="px-2 py-2 text-right font-semibold">{s.colActions}</th>
                </tr></thead>
                <tbody>
                  {rows.map((p) => (
                    <tr key={p.id} onClick={() => open(p.name)} className="cursor-pointer border-b border-line-soft hover:bg-surface-hover">
                      <td className="px-2 py-2.5 font-bold text-ink">{p.name}{!p.archived && p.status === 'draft' && <span className="ml-2 rounded-md bg-warning-bg px-2 py-0.5 text-xs font-semibold text-warning-ink">{s.draftBadge}</span>}{p.archived && <span className="ml-2 rounded-md bg-surface-muted px-2 py-0.5 text-xs font-semibold text-ink-secondary">{s.archivedBadge}</span>}</td>
                      <td className="px-2 py-2.5 text-ink-secondary">{p.grade ?? '—'} <SpecStatusChip className="ml-1" status={p.spec_status} /></td>
                      <td className="px-2 py-2.5 text-ink-secondary">{t.common.unit[p.unit]}</td>
                      {seeMoney && <td className="px-2 py-2.5 tabular-nums text-ink-secondary">{p.gst_rate == null ? '—' : `${qty(p.gst_rate)}%`}</td>}
                      <td className="px-2 py-2.5 text-ink-secondary">{p.hs_code ?? '—'}</td>
                      {seeMoney && <>
                        <td className="px-2 py-2.5 text-right tabular-nums">{p.ref_rate_usd ? money(p.ref_rate_usd, 'USD') : '—'}</td>
                        <td className="px-2 py-2.5 text-right tabular-nums">{p.ref_rate_inr ? money(p.ref_rate_inr, 'INR') : '—'}</td>
                      </>}
                      <td className="whitespace-nowrap px-2 py-2.5 text-ink-secondary">{p.updated_at ? date(p.updated_at) : '—'}</td>
                      <td className="px-2 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                        {isAdmin && <Button variant="secondary" aria-label={s.editAria(p.name)} onClick={() => edit(p.name)}><Pencil className="h-4 w-4" aria-hidden />{s.edit}</Button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

      </div>
    </div>
  );
}
