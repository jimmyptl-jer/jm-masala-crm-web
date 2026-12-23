/**
 * One product's own page, route /products/:name (reached by clicking a product on /products).
 * Shows the product (image, status, key highlights, counts) and tabs for its grades, packaging and reference
 * pricing, as a read view; admins get "Edit product" which opens the full edit page (/products/:name/edit).
 * API: GET /products?archived=all via useProducts (key ['products', { archived: 'all' }]); the rows with this
 * name are its grades. Counts and the last-updated date are worked out from those rows (no money is added up).
 * Reference rates are guidance only. Not in the data yet: product code, category, origin, several images,
 * documents (see docs/PRODUCT-MODEL-PROPOSAL.md).
 * Roles (lib/roles.ts): warehouse gets no rates or GST from the API, so the rate and GST columns, the rates count and the Pricing tab are
 * left out for it (canSeeMoney).
 * Quality specification tab (owner, 23 Dec 2026): each grade's parameters, internal source standard and Verified / Pending status (only a
 * Verified grade prints them on quotations and PIs). Edit history tab: GET /products/:id/history per grade (ProductHistory).
 * Local state: the selected tab.
 */
import clsx from 'clsx';
import { CalendarClock, ChevronLeft, Layers, Package, Pencil, Tag } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { Fact, Stat, Thumb, group, refLine, uniq } from '@/components/products/shared';
import { RouterButton } from '@/components/quote/shared';
import { EmptyState, ErrorNote, Spinner } from '@/components/ui';
import { date, money, qty } from '@/lib/format';
import { useProducts } from '@/lib/hooks';
import { canSeeMoney } from '@/lib/roles';
import { hasRoute, PROBE_ID } from '@/lib/config';
import { ProductHistory } from '@/components/products/ProductHistory';
import { keySpecText, SpecList, sortedSpecs, SpecStatusChip, specStatusText } from '@/components/products/spec';
import { t } from '@/strings';
import { spec as ss } from '@/strings/spec';

const s = t.products;
type Tab = 'overview' | 'grades' | 'quality' | 'packaging' | 'pricing' | 'history';
const TABS: { key: Tab; label: string }[] = [
  { key: 'overview', label: s.tabOverview }, { key: 'grades', label: s.tabGrades }, { key: 'quality', label: ss.tabQuality },
  { key: 'packaging', label: s.tabPackaging }, { key: 'pricing', label: s.tabPricing }, { key: 'history', label: ss.tabHistory },
];

/** A titled card of the page. */
const Panel = ({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) => (
  <section className="card min-w-0 p-4">
    <h2 className="text-base font-bold leading-6 text-ink">{title}</h2>
    {sub && <p className="text-sm text-ink-muted">{sub}</p>}
    <div className="mt-3">{children}</div>
  </section>
);

/** Product page. */
export default function ProductDetail() {
  const { name: param } = useParams();
  const name = param ? decodeURIComponent(param) : '';
  const { isAdmin, role } = useAuth();
  const seeMoney = canSeeMoney(role);
  const canHistory = hasRoute('GET', `/products/${PROBE_ID}/history`);
  const tabs = TABS.filter((x) => (seeMoney || x.key !== 'pricing') && (canHistory || x.key !== 'history'));
  const [tab, setTab] = useState<Tab>('overview');
  const query = useProducts({ archived: 'all' });
  const g = useMemo(() => group((query.data ?? []).filter((p) => p.name === name))[0], [query.data, name]);

  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorNote error={query.error} onRetry={() => void query.refetch()} />;
  if (!g) {
    return (
      <div className="space-y-4">
        <Link to="/products" className="tap inline-flex items-center gap-1 text-sm text-ink-secondary hover:underline"><ChevronLeft className="h-4 w-4" aria-hidden />{s.backToList}</Link>
        <div className="card p-6"><EmptyState title={s.notFound}>{s.notFoundHint}</EmptyState></div>
      </div>
    );
  }

  const live = g.rows.filter((p) => !p.archived);
  const single = g.rows.length === 1 ? g.rows[0] : undefined;
  // the key specification rows (ticked "show on quote line") of the live grades, from the Product Master's specification list
  const highlights = uniq(live.flatMap((p) => sortedSpecs(p.specs).filter((r) => r.on_quote_line).map((r) => `${r.parameter} ${r.value}`))).slice(0, 6);
  const editTo = `/products/${encodeURIComponent(g.name)}/edit`;

  const gradesTable = (
    <div className="overflow-x-auto">
      <table className="rt w-full text-left text-[13.5px] md:min-w-[820px]">
        <thead>
          <tr className="border-b-[1.5px] border-line-strong text-xs text-ink-muted">
            <th className="px-2 py-2 font-semibold">{s.colGrade}</th><th className="px-2 py-2 font-semibold">{s.colKeySpec}</th>
            <th className="px-2 py-2 font-semibold">{s.colOrigin}</th><th className="px-2 py-2 font-semibold">{s.colUnit}</th>
            {seeMoney && <><th className="px-2 py-2 text-right font-semibold">{s.colRate}</th><th className="px-2 py-2 font-semibold">{s.colGst}</th></>}<th className="px-2 py-2 font-semibold">{s.colStatus}</th>
          </tr>
        </thead>
        <tbody>
          {g.rows.map((p, i) => (
            <tr key={p.id} className={clsx('border-b border-line-soft align-top', p.archived && 'opacity-60')}>
              <td className="px-2 py-2.5">
                <div className="min-w-0">
                  <div className="break-words font-semibold text-ink"><span className="mr-1.5 font-normal text-ink-muted">{i + 1}.</span>{p.grade ?? g.name}</div>
                  {p.specification && <div className="line-clamp-2 max-w-xs text-xs font-normal text-ink-muted">{p.specification}</div>}
                </div>
              </td>
              <td className="max-w-xs px-2 py-2.5 text-ink-secondary">{keySpecText(p.specs) || '—'}</td>
              <td className="px-2 py-2.5 text-ink-secondary">{[p.origin, p.crop_year && s.cropShort(p.crop_year)].filter(Boolean).join(' · ') || '—'}</td>
              <td className="px-2 py-2.5 text-ink-secondary">{t.common.unit[p.unit]}</td>
              {seeMoney && <>
                <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums text-ink-secondary">
                  {p.ref_rate_usd || p.ref_rate_inr ? <>{p.ref_rate_usd && <div>{money(p.ref_rate_usd, 'USD')}</div>}{p.ref_rate_inr && <div>{money(p.ref_rate_inr, 'INR')}</div>}<div className="text-xs text-ink-muted">{s.perKg}</div></> : '—'}
                </td>
                <td className="px-2 py-2.5 tabular-nums text-ink-secondary">{p.gst_rate == null ? '—' : `${qty(p.gst_rate)}%`}</td>
              </>}
              <td className="px-2 py-2.5">
                <div className="flex flex-col items-start gap-1">
                  <span className={clsx('rounded-md px-2 py-0.5 text-[11.5px] font-bold', p.archived ? 'bg-surface-muted text-ink-secondary' : p.status === 'draft' ? 'bg-warning-bg text-warning-ink' : 'bg-success-bg text-success-ink')}>{p.archived ? s.archivedBadge : p.status === 'draft' ? s.draftBadge : s.statusActive}</span>
                  <SpecStatusChip status={p.spec_status} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  // the quality specification of every grade (owner, 23 Dec 2026): status, parameters and the internal source standard
  const quality = (
    <div className="grid gap-3 lg:grid-cols-2">
      {g.rows.map((p) => (
        <section key={p.id} className={clsx('rounded-xl border border-line bg-surface-muted p-3', p.archived && 'opacity-60')}>
          <div className="flex flex-wrap items-center gap-2"><h3 className="break-words text-sm font-bold text-ink">{p.grade ?? g.name}</h3><SpecStatusChip status={p.spec_status} /></div>
          <p className="mt-0.5 text-xs text-ink-muted">{specStatusText(p)}</p>
          {p.specification && <p className="mt-2 whitespace-pre-line text-sm text-ink-secondary">{p.specification}</p>}
          <SpecList specs={p.specs} className="mt-2" />
          <dl className="mt-2 grid grid-cols-[9rem_minmax(0,1fr)] gap-x-3 gap-y-1 border-t border-line-soft pt-2 text-sm">
            <dt className="text-ink-muted">{ss.origin}</dt><dd className="break-words text-ink">{p.origin || ss.noValue}</dd>
            <dt className="text-ink-muted">{ss.cropYear}</dt><dd className="break-words text-ink">{p.crop_year || ss.noValue}</dd>
            <dt className="text-ink-muted">{ss.sourceStandard}</dt><dd className="break-words text-ink">{p.source_standard || ss.noValue}</dd>
          </dl>
        </section>
      ))}
    </div>
  );

  const history = (
    <div className="space-y-4">
      {g.rows.map((p) => (
        <section key={p.id}>
          <h3 className="mb-2 break-words text-sm font-bold text-ink">{p.grade ?? g.name}</h3>
          <ProductHistory productId={p.id} />
        </section>
      ))}
    </div>
  );

  const packagingList = g.packing.length ? (
    <ol className="space-y-1.5">
      {g.packing.map((x, i) => (
        <li key={x} className="flex items-center gap-3 rounded-xl border border-line bg-surface-muted px-3 py-2 text-sm">
          <span className="text-ink-muted">{i + 1}</span><span className="font-medium text-ink">{x}</span>
          {i === 0 && g.packing.length > 1 && <span className="ml-auto rounded-full bg-paprika-50 px-2 py-0.5 text-xs font-semibold text-paprika-700">{s.packingDefault}</span>}
        </li>
      ))}
    </ol>
  ) : <p className="text-sm text-ink-muted">{s.noPackaging}</p>;

  const pricing = (
    <>
      <ul className="divide-y divide-line-soft rounded-xl border border-line bg-surface-muted">
        {live.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
            <span className="font-medium text-ink">{p.grade ?? g.name}</span>
            <span className="text-right tabular-nums text-ink-secondary">
              {refLine(p) || <span className="text-fg-muted">{s.noRefRate}</span>}
              <span className="block text-xs text-ink-muted">{s.perKg}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-ink-muted">{s.refNote}</p>
    </>
  );

  return (
    <div className="space-y-4">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-sm text-ink-secondary">
        <Link to="/products" className="inline-flex min-h-tap items-center gap-1 hover:underline"><ChevronLeft className="h-4 w-4" aria-hidden />{s.title}</Link>
        <span aria-hidden>/</span><span className="font-medium text-ink">{g.name}</span>
      </nav>

      <section className="card p-4 md:p-5">
        <div className="grid gap-4 md:grid-cols-[14rem_minmax(0,1fr)] xl:grid-cols-[14rem_minmax(0,1fr)_22rem]">
          <Thumb src={g.image} name={g.name} className="h-44 w-full rounded-xl border border-line md:h-48" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="break-words text-[22px] font-bold tracking-tight text-ink md:text-[26px]">{g.name}</h1>
                <span className={clsx('rounded-md px-2 py-0.5 text-[11.5px] font-bold', g.archived ? 'bg-surface-muted text-ink-secondary' : g.rows.every((r) => r.status === 'draft') ? 'bg-warning-bg text-warning-ink' : 'bg-success-bg text-success-ink')}>{g.archived ? s.archivedBadge : g.rows.every((r) => r.status === 'draft') ? s.draftBadge : s.statusActive}</span>
              </div>
              {isAdmin && <RouterButton to={editTo} variant="secondary"><Pencil className="h-4 w-4" aria-hidden />{s.editProduct}</RouterButton>}
            </div>
            <p className="mt-1 text-sm text-ink-muted">{s.grades(live.length)} · {g.packing.length ? s.packagings(g.packing.length) : s.noPackaging}</p>
            {single?.specification && <p className="mt-2 max-w-prose text-sm text-ink-secondary">{single.specification}</p>}
            {highlights.length > 0 && (
              <div className="mt-3">
                <h2 className="text-sm font-semibold text-ink">{s.highlights}</h2>
                <ul className="mt-1.5 flex flex-wrap gap-2">{highlights.map((h) => <li key={h} className="rounded-lg bg-paprika-50 px-3 py-1 text-sm font-medium text-paprika-700">{h}</li>)}</ul>
              </div>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 md:col-span-2 xl:col-span-1">
            <Stat icon={<Layers />} label={s.statActiveGrades} value={live.length} sub={s.statActiveGradesSub} tint="bg-surface-muted text-ink-muted" />
            <Stat icon={<Package />} label={s.statPackaging} value={g.packing.length} sub={s.statPackagingSub} tint="bg-surface-muted text-ink-muted" />
            {seeMoney && <Stat icon={<Tag />} label={s.statRates} value={live.filter((p) => p.ref_rate_usd || p.ref_rate_inr).length} sub={s.statRatesSub} tint="bg-surface-muted text-ink-muted" />}
            <Stat icon={<CalendarClock />} label={s.statUpdated} value={g.updated ? date(g.updated) : '—'} sub={s.statUpdatedSub} tint="bg-surface-muted text-ink-muted" />
          </div>
        </div>
      </section>

      <div role="tablist" aria-label={g.name} className="card flex flex-wrap gap-1 p-2 md:flex-nowrap md:overflow-x-auto">
        {tabs.map((x) => (
          <button key={x.key} type="button" role="tab" aria-selected={tab === x.key} onClick={() => setTab(x.key)}
            className={clsx('tap whitespace-nowrap rounded-lg px-4 text-sm font-semibold', tab === x.key ? 'bg-paprika text-onpaprika' : 'text-ink-secondary hover:bg-surface-hover')}>{x.label}</button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid gap-4 xl:grid-cols-[22rem_minmax(0,1fr)] xl:items-start">
          <Panel title={s.secInfo}>
            <dl className="divide-y divide-line-soft">
              <Fact label={s.fName} value={g.name} />
              <Fact label={s.fUnit} value={uniq(g.rows.map((p) => t.common.unit[p.unit])).join(', ')} />
              {seeMoney && <Fact label={s.fGst} value={uniq(g.rows.map((p) => (p.gst_rate == null ? '—' : `${qty(p.gst_rate)}%`))).join(', ')} />}
              <Fact label={s.fHs} value={uniq(g.rows.map((p) => p.hs_code)).join(', ')} />
              <Fact label={s.fHsn} value={uniq(g.rows.map((p) => p.hsn_code)).join(', ')} />
            </dl>
          </Panel>
          <div className="space-y-4">
            <Panel title={s.gradesHeading} sub={s.gradesSub}>{gradesTable}</Panel>
            <Panel title={s.packagingHeading} sub={s.packagingSub}>{packagingList}</Panel>
          </div>
        </div>
      )}
      {tab === 'grades' && <Panel title={s.gradesHeading} sub={s.gradesSub}>{gradesTable}</Panel>}
      {tab === 'quality' && <Panel title={ss.specTitle} sub={ss.qualitySub}>{quality}</Panel>}
      {tab === 'history' && canHistory && <Panel title={ss.historyTitle} sub={ss.historySub}>{history}</Panel>}
      {tab === 'packaging' && <Panel title={s.packagingHeading} sub={s.packagingSub}>{packagingList}</Panel>}
      {tab === 'pricing' && seeMoney && <Panel title={s.pricingHeading}>{pricing}</Panel>}
    </div>
  );
}
