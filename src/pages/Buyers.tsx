/**
 * Buyers (route /buyers): the buyer directory with tiles, quick filters, the full filter panel, a phone card list and a desktop table, and
 * the BuyerDrawer (also used by the Pipeline page). API: GET /buyers, GET /buyers/summary, GET /quotes?limit=1000 (tiles), GET /team,
 * PATCH /buyers/:id (follow-up done).
 * Roles (lib/roles.ts): admin, sales and accounts open it (router). Adding, editing, the follow-up and every quote link are sales work
 * (canSell), so accounts reads only: no Add buyer, Edit, New quote or Mark done, and the quote figures come from the buyer summary.
 */
import clsx from 'clsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ArrowDown, ArrowUp, Check, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, Clock3, Columns3, ExternalLink, Filter, Mail, MapPin, MessageCircle, MoreHorizontal, Pencil, Phone, Plus, Search, X } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { BuyerForm } from '@/components/BuyerForm';
import { Chips, Tile, Tiles } from '@/components/today/DeskBits';
import { Button, EmptyState, ErrorNote, PageHeader, Select, Sheet, Spinner, StatusBadge, useDialogFocus, useToast } from '@/components/ui';
import { BulkDelete } from '@/components/record/BulkDelete';
import { api } from '@/lib/api';
import { canSell } from '@/lib/roles';
import { useBuyerSummary, useBuyers, useDebounced, useTeam } from '@/lib/hooks';
import { date, dateTime, todayIST, waLink } from '@/lib/format';
import { APPROVED_PRODUCT_NAMES, isApprovedProduct } from '@/lib/products';
import type { Buyer, BuyerDetail, BuyerSummary, QuoteList } from '@/lib/types';
import { STAGES, STATUS_STYLE, buyerStatus, isColdProspect } from '@/lib/crm';
import { goingCold } from '@/lib/chase';
import { t } from '@/strings';

type SortKey = 'code' | 'company' | 'country' | 'type' | 'products' | 'source' | 'stage' | 'owner' | 'contact' | 'followup' | 'quotes';
type DetailTab = 'Overview' | 'Contacts' | 'Requirements' | 'Quotations' | 'Activity';
const PAGE_SIZE = 10;
const stages = t.crm.stages;
const bp = t.buyersPage;
const CELL = 'border-t border-line px-3 py-3';
const sourceLabel = (buyer: Buyer) => buyer.lead_source || (buyer.channel ? t.crm.channels[buyer.channel] : '—');
const ownerLabel = (buyer: Buyer, team: { id: string; full_name: string }[]) => !buyer.assigned_to ? bp.unassigned : team.find((person) => person.id === buyer.assigned_to)?.full_name ?? '—';

export function FollowupPill({ value }: { value?: string | null }) {
  // the same small size as the date pill, so rows with and without a follow-up line up
  if (!value) return <span className="text-xs text-ink-muted">{bp.noFollowup}</span>;
  const today = todayIST();
  const overdue = value < today;
  const due = value === today;
  return <span className={clsx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold', overdue ? 'bg-rose-50 text-rose-800' : due ? 'bg-warning-bg text-warning-ink' : 'bg-surface-muted text-ink-secondary')}>
    {overdue || due ? <CircleAlert className="h-3.5 w-3.5" aria-hidden /> : <Clock3 className="h-3.5 w-3.5" aria-hidden />}{overdue ? bp.overduePrefix : due ? bp.todayPrefix : ''}{date(value)}
  </span>;
}

export function BuyerDrawer({ id, onClose, onEdit }: { id: string; onClose: () => void; onEdit: (buyer: Buyer) => void }) {
  // edit, follow-up done, new quote and the quote links are sales work (accounts reads only)
  const canEdit = canSell(useAuth().role);
  const qc = useQueryClient();
  const toast = useToast();
  const [tab, setTab] = useState<DetailTab>('Overview');
  const query = useQuery({ queryKey: ['buyer', id], queryFn: () => api.get<BuyerDetail>(`/buyers/${id}`), enabled: !!id });
  const buyer = query.data;
  const done = useMutation({
    mutationFn: () => api.patch<Buyer>(`/buyers/${id}`, { next_followup: null, next_action: null }),
    onSuccess: async () => { await Promise.all([qc.invalidateQueries({ queryKey: ['buyer', id] }), qc.invalidateQueries({ queryKey: ['buyers'] }), qc.invalidateQueries({ queryKey: ['buyers', 'summary'] })]); toast(bp.followupDone); },
    onError: (error) => toast(error instanceof Error ? error.message : bp.followupFailed, 'error'),
  });
  const panelRef = useRef<HTMLElement>(null);
  useDialogFocus(panelRef, true);
  const tabs: DetailTab[] = ['Overview', 'Contacts', 'Requirements', 'Quotations', 'Activity'];
  useEffect(() => {
    if (!id) return undefined;
    const handleKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [id, onClose]);
  return <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={buyer?.company_name ?? bp.drawerTitle}>
    <button type="button" aria-label={bp.closeDrawer} onClick={onClose} className="absolute inset-0 bg-slate-950/30 backdrop-blur-[2px]" />
    <aside ref={panelRef} tabIndex={-1} className="glass-panel-strong focus:outline-none absolute inset-y-0 right-0 flex w-full max-w-[620px] flex-col overflow-hidden rounded-none border-l border-line shadow-2xl">
      <div className="flex items-start justify-between gap-4 border-b border-slate-200/80 px-5 py-5 sm:px-7">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><h2 className="truncate text-xl font-bold tracking-tight text-ink sm:text-2xl">{buyer?.company_name ?? bp.drawerTitle}</h2>{buyer && <span className={clsx('rounded-full px-2.5 py-1 text-xs font-semibold', buyer.archived ? 'bg-surface-muted text-ink-secondary' : 'bg-success-bg text-success-ink')}>{buyer.archived ? bp.archived : bp.active}</span>}</div>
          {buyer && <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-secondary"><MapPin className="h-4 w-4" />{[buyer.city, buyer.country || buyer.state].filter(Boolean).join(', ') || bp.locationNotSet} <span className="mx-1 text-ink-muted">·</span>{buyer.business_type ?? (buyer.type === 'export' ? bp.exportBuyer : bp.domesticBuyer)}</p>}
        </div>
        <button type="button" onClick={onClose} aria-label={bp.close} className="tap -mr-2 grid place-items-center rounded-xl text-ink-secondary hover:bg-surface-hover"><X className="h-5 w-5" /></button>
      </div>
      {buyer && <div className="flex items-center justify-between border-b border-line px-5 py-3 sm:px-7">
        <div className="flex min-w-0 flex-wrap gap-2 md:flex-nowrap md:overflow-x-auto" role="tablist" aria-label={bp.sectionsLabel}>{tabs.map((item) => <button key={item} type="button" role="tab" aria-selected={tab === item} onClick={() => setTab(item)} className={clsx('tap whitespace-nowrap rounded-lg px-3 text-sm font-semibold', tab === item ? 'bg-paprika text-white' : 'text-ink-secondary hover:bg-surface-hover')}>{bp.tabs[item]}</button>)}</div>
        <div className="ml-2 flex shrink-0 gap-2"><Link to={`/buyers/${buyer.id}`} className="tap inline-flex items-center rounded-lg px-3 text-sm font-semibold text-paprika hover:bg-surface-hover">{bp.openProfile}</Link>{canEdit && <button type="button" onClick={() => onEdit(buyer)} className="tap rounded-lg border border-line-strong bg-surface px-3 text-sm font-semibold text-ink hover:bg-white">{bp.edit}</button>}</div>
      </div>}
      <div className="flex-1 overflow-y-auto p-5 sm:p-7">
        {query.isPending ? <Spinner label={bp.loadingBuyer} /> : query.isError ? <ErrorNote error={query.error} onRetry={() => void query.refetch()} /> : buyer ? <>
          {tab === 'Overview' && <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3"><div className="rounded-2xl border border-line bg-surface-muted p-4"><div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{bp.quotationsSent}</div><div className="mt-1 text-2xl font-bold text-ink">{buyer.performance.quotes_issued}</div></div><div className="rounded-2xl border border-line bg-surface-muted p-4"><div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{bp.wonDealsLabel}</div><div className="mt-1 text-2xl font-bold text-success-ink">{buyer.performance.won}</div></div></div>
            <section className="rounded-2xl border border-line bg-surface-muted p-4"><h3 className="font-semibold text-ink">{bp.info}</h3><dl className="mt-3 grid gap-x-5 gap-y-4 sm:grid-cols-2"><Fact label={bp.contactPerson} value={buyer.contact_name} /><Fact label={bp.designation} value={buyer.designation} /><Fact label={bp.email} value={buyer.email} /><Fact label={bp.phone} value={buyer.phone} /><Fact label={bp.address} value={[buyer.address, buyer.city, buyer.country || buyer.state].filter(Boolean).join(', ')} /><Fact label={bp.buyerType} value={buyer.business_type ?? (buyer.type === 'export' ? bp.exportBuyer : bp.domesticBuyer)} /><Fact label={bp.firstInquiry} value={buyer.first_inquiry_date ? date(buyer.first_inquiry_date) : null} /><Fact label={bp.owner} value={buyer.assigned_name} /></dl></section>
            <section className="rounded-2xl border border-line bg-surface-muted p-4"><h3 className="font-semibold text-ink">{bp.interests}</h3><Tags products={buyer.interested_products} /></section>
            <section className="rounded-2xl border border-blue-100 bg-blue-50/65 p-4"><div className="flex items-start justify-between gap-3"><div><h3 className="font-semibold text-ink">{bp.nextFollowup}</h3><p className="mt-1 text-sm text-ink-secondary">{buyer.next_action || bp.noNextAction}</p><div className="mt-3"><FollowupPill value={buyer.next_followup} /></div></div>{buyer.next_followup && canEdit && <Button variant="secondary" loading={done.isPending} onClick={() => done.mutate()}><Check className="h-4 w-4" />{bp.markDone}</Button>}</div></section>
            {buyer.notes && <section className="rounded-2xl border border-line bg-surface-muted p-4"><h3 className="font-semibold text-ink">{bp.notes}</h3><p className="mt-2 whitespace-pre-line text-sm text-ink-secondary">{buyer.notes}</p></section>}
          </div>}
          {tab === 'Contacts' && <section className="rounded-2xl border border-line bg-surface-muted p-5"><h3 className="font-semibold text-ink">{bp.primaryContact}</h3><p className="mt-1 text-sm text-ink-muted">{bp.primaryContactHint}</p><dl className="mt-5 grid gap-4 sm:grid-cols-2"><Fact label={bp.name} value={buyer.contact_name} /><Fact label={bp.designation} value={buyer.designation} /><Fact label={bp.email} value={buyer.email} /><Fact label={bp.phone} value={buyer.phone} /><Fact label={bp.whatsapp} value={buyer.whatsapp} /></dl></section>}
          {tab === 'Requirements' && <div className="space-y-4"><section className="rounded-2xl border border-line bg-surface-muted p-5"><h3 className="font-semibold text-ink">{bp.interestedProducts}</h3><Tags products={buyer.interested_products} /></section><section className="rounded-2xl border border-line bg-surface-muted p-5"><h3 className="font-semibold text-ink">{bp.requirements}</h3><p className="mt-2 whitespace-pre-line text-sm leading-6 text-ink-secondary">{buyer.requirements || bp.noRequirements}</p></section></div>}
          {tab === 'Quotations' && (buyer.quotes.length ? <ul className="divide-y divide-line rounded-2xl border border-line bg-surface-muted">{buyer.quotes.map((quote) => <li key={quote.id} className="flex items-center justify-between gap-3 p-4"><div className="min-w-0">{canEdit ? <Link to={quote.latest_state === 'draft' && !quote.quote_no ? `/quotes/${quote.id}/edit` : `/quotes/${quote.id}`} className="font-semibold text-paprika hover:underline">{quote.quote_no ?? bp.draft}</Link> : <span className="font-semibold text-ink">{quote.quote_no ?? bp.draft}</span>}<p className="mt-1 truncate text-xs text-ink-muted">{quote.products || bp.noProductsListed} · {date(quote.activity_at)}</p></div><StatusBadge status={quote.status} display={quote.display_status} /></li>)}</ul> : <div className="rounded-2xl border border-line bg-surface-muted p-5"><EmptyState title={bp.noQuotes} /></div>)}
          {tab === 'Activity' && (buyer.activities.length ? <ol className="space-y-3">{buyer.activities.map((activity) => <li key={activity.id} className="rounded-2xl border border-line bg-surface-muted p-4"><div className="flex justify-between gap-3"><span className="font-semibold capitalize text-ink">{activity.kind.replace('_', ' ')}</span><time className="text-xs text-ink-muted">{dateTime(activity.happened_at)}</time></div>{activity.body && <p className="mt-2 whitespace-pre-line text-sm text-ink-secondary">{activity.body}</p>}{activity.quote_no && <p className="mt-2 text-xs text-ink-muted">{bp.quotation(activity.quote_no)}{activity.user_name ? ` · ${activity.user_name}` : ''}</p>}</li>)}</ol> : <div className="rounded-2xl border border-line bg-surface-muted p-5"><EmptyState title={bp.noActivity} /></div>)}
        </> : null}
      </div>
      {buyer && <div className="safe-bottom flex flex-wrap gap-2 border-t border-line p-4 sm:px-7">{canEdit && <Link to={`/quotes/new?buyer=${buyer.id}`} className="tap inline-flex items-center justify-center gap-2 rounded-xl bg-paprika px-4 text-sm font-semibold text-white hover:brightness-110"><Plus className="h-4 w-4" />{bp.createQuote}</Link>}<a href={buyer.email ? `mailto:${buyer.email}` : undefined} aria-disabled={!buyer.email} className={clsx('tap inline-flex items-center justify-center gap-2 rounded-xl border border-line px-4 text-sm font-semibold', buyer.email ? 'bg-surface text-ink hover:bg-white' : 'pointer-events-none text-ink-muted')}><Mail className="h-4 w-4" />{bp.emailAction}</a><a href={buyer.phone ? `tel:${buyer.phone.replace(/[^\d+]/g, '')}` : undefined} aria-disabled={!buyer.phone} className={clsx('tap inline-flex items-center justify-center gap-2 rounded-xl border border-line px-4 text-sm font-semibold', buyer.phone ? 'bg-surface text-ink hover:bg-white' : 'pointer-events-none text-ink-muted')}><Phone className="h-4 w-4" />{bp.callAction}</a></div>}
    </aside>
  </div>;
}

function Fact({ label, value }: { label: string; value?: string | null }) { return <div className="min-w-0"><dt className="text-xs font-medium text-ink-muted">{label}</dt><dd className="mt-1 break-words text-sm font-medium text-ink">{value || bp.notProvided}</dd></div>; }
function Tags({ products }: { products: string[] }) { const safe = products.filter((item) => isApprovedProduct(item)); return safe.length ? <div className="mt-3 flex flex-wrap gap-2">{safe.map((item) => <span key={item} className="rounded-full border border-emerald-100 bg-success-bg px-3 py-1 text-xs font-semibold text-emerald-900">{item}</span>)}</div> : <p className="mt-2 text-sm text-ink-muted">{bp.noInterests}</p>; }

export default function Buyers() {
  const { me, role } = useAuth();
  const canEdit = canSell(role);
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState('');
  const [stage, setStage] = useState('');
  const [product, setProduct] = useState('');
  const [owner, setOwner] = useState('');
  const [status, setStatus] = useState<'active' | 'archived' | 'all'>('active');
  const [type, setType] = useState('');
  const [dueOnly, setDueOnly] = useState(false);
  // "Going cold" chip: still being worked and no contact for 14 days or more (lib/chase.ts goingCold, the same rule as the dashboard)
  const [coldOnly, setColdOnly] = useState(false);
  // desktop: the seven design columns, or every column (contact, phone, lead source, owner, quotations)
  const [allCols, setAllCols] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false); // phones only: the six filters stay folded away until asked for
  const activeFilters = [country, stage, product, owner, type].filter(Boolean).length + (status !== 'active' ? 1 : 0);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'company', desc: false });
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const navigate = useNavigate();
  const [countriesOpen, setCountriesOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Buyer | null>(null);
  // /buyers?new=1 (the phone "+" menu) opens the Add buyer sheet straight away
  const [navParams, setNavParams] = useSearchParams();
  const [adding, setAdding] = useState(false);
  // every visit to /buyers?new=1 opens the sheet, also when already on this page; the flag is removed from the address afterwards so
  // the next "Add buyer" click is a real change again
  useEffect(() => {
    if (navParams.get('new') !== '1') return;
    if (canEdit) setAdding(true);
    setNavParams((p) => { const next = new URLSearchParams(p); next.delete('new'); return next; }, { replace: true });
  }, [navParams, setNavParams, canEdit]);
  const qc = useQueryClient();
  const delayedSearch = useDebounced(search.trim(), 250);
  const buyersQuery = useBuyers({ archived: status === 'all' ? 'all' : status === 'archived' ? 'true' : 'false' });
  const activeBuyersQuery = useBuyers({ archived: 'false' });
  const summaryQuery = useBuyerSummary();
  const quotesQuery = useQuery({ queryKey: ['quotes', 'buyers-kpi'], queryFn: () => api.get<QuoteList>('/quotes?limit=1000'), enabled: canEdit });
  const team = useTeam();
  const today = todayIST();
  const buyers = buyersQuery.data ?? [];
  const activeBuyers = activeBuyersQuery.data ?? [];
  // buyers going cold (research prospects nobody has worked yet are left out, as on the dashboard)
  const coldIds = useMemo(() => new Set(goingCold(buyers.filter((b) => !isColdProspect(b)), today).map((x) => x.buyer.id)), [buyers, today]);
  const countries = useMemo(() => [...new Set((status === 'archived' ? buyers : activeBuyers).map((item) => item.country).filter((value): value is string => !!value))].sort(), [buyers, activeBuyers, status]);
  const filtered = useMemo(() => buyers.filter((buyer) => {
    const q = delayedSearch.toLowerCase();
    const searchable = [buyer.buyer_code, buyer.company_name, buyer.contact_name, buyer.email, buyer.phone, buyer.whatsapp, buyer.country, buyer.city, buyer.gstin, ...buyer.interested_products].filter(Boolean).join(' ').toLowerCase();
    return (!q || searchable.includes(q)) && (!country || buyer.country === country) && (!stage || buyer.stage === stage) && (!product || buyer.interested_products.some((p) => p.toLowerCase().includes(product.toLowerCase()))) && (!owner || buyer.assigned_to === owner) && (!type || buyer.type === type) && (!dueOnly || (!!buyer.next_followup && buyer.next_followup <= today)) && (!coldOnly || coldIds.has(buyer.id));
  }), [buyers, delayedSearch, country, stage, product, owner, type, dueOnly, coldOnly, coldIds, today]);
  const sorted = useMemo(() => [...filtered].sort((a, b) => {
    const val = (item: Buyer): string => sort.key === 'code' ? item.buyer_code : sort.key === 'type' ? `${item.type} ${item.business_type ?? ''}` : sort.key === 'source' ? sourceLabel(item) : sort.key === 'owner' ? ownerLabel(item, team) : sort.key === 'quotes' ? String(item.quote_count).padStart(6, '0') : sort.key === 'company' ? item.company_name : sort.key === 'country' ? [item.country ?? '', item.state ?? '', item.city ?? ''].join(' ') : sort.key === 'products' ? item.interested_products.join(', ') : sort.key === 'stage' ? t.crm.statuses[buyerStatus(item)] : sort.key === 'contact' ? item.last_contact_at ?? '' : item.next_followup ?? '';
    const cmp = val(a).localeCompare(val(b), undefined, { sensitivity: 'base' });
    return (sort.desc ? -1 : 1) * cmp;
  }), [filtered, sort, team]);
  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const visible = sorted.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const summary: BuyerSummary | undefined = summaryQuery.data;
  const quotes = quotesQuery.data?.data ?? [];
  const activeCountries = new Set(activeBuyers.filter((b) => b.country).map((b) => b.country)).size;
  const allCurrentSelected = visible.length > 0 && visible.every((b) => selected.has(b.id));
  /** Scrolls to the buyer table after a tile changed what it shows. */
  const toTable = () => window.setTimeout(() => document.getElementById('buyers-table-heading')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  const clearFilters = () => { setSearch(''); setCountry(''); setStage(''); setProduct(''); setOwner(''); setType(''); setDueOnly(false); setColdOnly(false); };
  /** "Active buyers": every active buyer, with no filter. */
  const showAll = () => { clearFilters(); setStatus('active'); setPage(0); toTable(); };
  /** Active buyers per country, most buyers first (the "Active Countries" list). */
  const countryCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const b of activeBuyers) if (b.country) m.set(b.country, (m.get(b.country) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [activeBuyers]);
  const pickCountry = (name: string) => { setStatus('active'); setCountry(name); setPage(0); setCountriesOpen(false); toTable(); };
  const toggleSort = (key: SortKey) => { setPage(0); setSort((current) => current.key === key ? { key, desc: !current.desc } : { key, desc: false }); };
  const sortButton = (key: SortKey, label: string) => <button type="button" onClick={() => toggleSort(key)} className="inline-flex min-h-[32px] items-center gap-1.5 text-left text-[11px] font-bold uppercase tracking-[0.05em] text-ink-muted hover:text-ink">{label}{sort.key === key && (sort.desc ? <ArrowDown className="h-3.5 w-3.5" /> : <ArrowUp className="h-3.5 w-3.5" />)}</button>;
  const toggleSelected = (id: string) => setSelected((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const range = <span className="tabular-nums">{sorted.length ? page * PAGE_SIZE + 1 : 0}–{Math.min((page + 1) * PAGE_SIZE, sorted.length)} of {sorted.length}</span>;

  // the quick-filter chips (All / Export / Domestic / Going cold / Assigned to me) drive the same filters as the full panel
  type ChipKey = 'all' | 'export' | 'domestic' | 'cold' | 'mine';
  const chip: ChipKey | '' = coldOnly ? 'cold' : owner && owner === me?.id && !type ? 'mine' : type === 'export' || type === 'domestic' ? type : !owner ? 'all' : '';
  const pickChip = (k: ChipKey) => {
    setType(k === 'export' || k === 'domestic' ? k : '');
    setColdOnly(k === 'cold');
    setOwner(k === 'mine' ? me?.id ?? '' : '');
    setPage(0);
  };
  const chips = [
    { value: 'all' as const, label: bp.chipAll, count: buyers.length },
    { value: 'export' as const, label: bp.chipExport, count: buyers.filter((b) => b.type === 'export').length },
    { value: 'domestic' as const, label: bp.chipDomestic, count: buyers.filter((b) => b.type === 'domestic').length },
    { value: 'cold' as const, label: bp.chipCold, count: coldIds.size },
    ...(me ? [{ value: 'mine' as const, label: bp.chipMine, count: buyers.filter((b) => b.assigned_to === me.id).length }] : []),
  ];
  const TH = 'px-3 py-2.5 text-left';
  const HEAD = 'text-[11px] font-bold uppercase tracking-[0.05em] text-ink-muted';
  const filtering = !!(search || country || stage || product || owner || type || dueOnly || coldOnly);

  return <div className="space-y-4 sm:space-y-5">
    <PageHeader title={bp.title} subtitle={bp.subtitle} actions={<BulkDelete kind="buyer" items={sorted.map((b) => ({ id: b.id, label: b.buyer_code || b.company_name, sub: b.buyer_code ? b.company_name : undefined }))} />} action={canEdit ? <Button onClick={() => setAdding(true)}>{bp.newBuyer}</Button> : undefined} />

    <Tiles label={bp.metricsLabel}>
      <Tile label={bp.activeBuyers} value={activeBuyersQuery.isPending ? '—' : activeBuyers.length} sub={bp.activeBuyersSub(activeBuyers.filter((b) => b.type === 'export').length, activeBuyers.filter((b) => b.type === 'domestic').length)} onClick={showAll} />
      <Tile label={bp.goingCold} value={buyersQuery.isPending ? '—' : coldIds.size} sub={bp.goingColdSub} subTone={coldIds.size ? 'warn' : undefined} pressed={coldOnly} onClick={() => { pickChip(coldOnly ? 'all' : 'cold'); toTable(); }} />
      <Tile label={bp.quotesSent} value={quotesQuery.data ? quotes.filter((q) => q.status === 'sent').length : (summary?.totals.open_quotations ?? '—')} sub={quotesQuery.data ? bp.quotesSentAwaiting : bp.quotesSentOpen} onClick={canEdit ? () => navigate('/quotes?status=sent') : undefined} />
      <Tile label={bp.wonDeals} value={quotesQuery.data ? quotes.filter((q) => q.status === 'won').length : (summary?.totals.customers ?? '—')} sub={bp.wonDealsDetail} onClick={canEdit ? () => navigate('/quotes?status=won') : undefined} />
    </Tiles>
    {quotesQuery.data && quotesQuery.data.total > quotes.length && <p role="status" className="rounded-lg border border-line bg-surface-muted px-4 py-3 text-sm text-ink-muted">{t.common.listTruncated(quotes.length, quotesQuery.data.total)}</p>}

    <section className="card overflow-hidden" aria-labelledby="buyers-table-heading">
      <div className="space-y-3 border-b border-line px-3 py-3 sm:px-5 sm:py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0"><h2 id="buyers-table-heading" className="text-[17px] font-bold text-ink">{bp.directory}</h2><p className="text-sm text-ink-muted">{buyersQuery.isPending ? bp.loadingRecords : bp.matchCount(filtered.length)}</p></div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setCountriesOpen(true)} className="tap inline-flex items-center gap-2 rounded-lg border border-line-strong bg-surface px-3 text-sm font-bold text-ink-secondary hover:bg-surface-hover"><MapPin className="h-4 w-4" aria-hidden />{bp.countriesButton(activeCountries)}</button>
            <button type="button" onClick={() => setAllCols((v) => !v)} aria-pressed={allCols} className="tap hidden items-center gap-2 rounded-lg border border-line-strong bg-surface px-3 text-sm font-bold text-ink-secondary hover:bg-surface-hover md:inline-flex"><Columns3 className="h-4 w-4" aria-hidden />{allCols ? bp.fewerColumns : bp.allColumns}</button>
          </div>
        </div>
        <label className="relative block"><span className="sr-only">{bp.searchLabel}</span><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden /><input className="h-11 w-full rounded-lg border border-line-strong bg-surface pl-10 pr-3 text-sm text-ink placeholder:text-ink-placeholder focus:border-paprika focus:outline-none focus:ring-2 focus:ring-paprika/20" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} placeholder={bp.searchPlaceholder} type="search" /></label>
        <Chips label={bp.chipsLabel} items={chips} value={chip as ChipKey} onChange={pickChip} />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setFiltersOpen((v) => !v)} aria-expanded={filtersOpen} aria-controls="buyers-filters" className={clsx('tap inline-flex items-center gap-2 rounded-lg border px-3 text-sm font-bold md:hidden', activeFilters ? 'border-paprika-200 bg-paprika-50 text-paprika-700' : 'border-line-strong bg-surface text-ink-secondary')}><Filter className="h-4 w-4" />{filtersOpen ? bp.hideFilters : activeFilters ? bp.filtersCount(activeFilters) : bp.filtersButton}</button>
          <button type="button" onClick={() => { setDueOnly((value) => !value); setPage(0); }} aria-pressed={dueOnly} className={clsx('tap inline-flex items-center gap-2 rounded-lg border px-3 text-sm font-bold', dueOnly ? 'border-warning bg-warning-bg text-warning-ink' : 'border-line-strong bg-surface text-ink-secondary hover:bg-surface-hover')}><Filter className="h-4 w-4" />{bp.dueFollowups}</button>
          <button type="button" onClick={() => { setStatus((current) => current === 'active' ? 'all' : 'active'); setPage(0); }} className="tap inline-flex items-center gap-2 rounded-lg border border-line-strong bg-surface px-3 text-sm font-bold text-ink-secondary hover:bg-surface-hover"><Archive className="h-4 w-4" />{status === 'active' ? bp.statusActive : status === 'archived' ? bp.statusArchived : bp.statusAll}<ChevronDown className="h-4 w-4" /></button>
        </div>
      </div>
      <div id="buyers-filters" className={clsx('gap-3 border-b border-line bg-surface p-3 sm:grid-cols-2 sm:p-4 md:grid xl:grid-cols-6', filtersOpen ? 'grid' : 'hidden')}>
        <Select label={bp.fCountry} value={country} onChange={(e) => { setCountry(e.target.value); setPage(0); }}><option value="">{bp.allCountries}</option>{countries.map((item) => <option key={item}>{item}</option>)}</Select>
        <Select label={bp.fStage} value={stage} onChange={(e) => { setStage(e.target.value); setPage(0); }}><option value="">{bp.fAllStages}</option>{STAGES.map((item) => <option key={item} value={item}>{stages[item]}</option>)}</Select>
        <Select label={bp.fProduct} value={product} onChange={(e) => { setProduct(e.target.value); setPage(0); }}><option value="">{bp.fAllProducts}</option>{APPROVED_PRODUCT_NAMES.map((item) => <option key={item}>{item}</option>)}</Select>
        <Select label={bp.fOwner} value={owner} onChange={(e) => { setOwner(e.target.value); setPage(0); }}><option value="">{bp.fAllOwners}</option>{team.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}</Select>
        <Select label={bp.fStatus} value={status} onChange={(e) => { setStatus(e.target.value as typeof status); setPage(0); }}><option value="active">{bp.statusActive}</option><option value="archived">{bp.statusArchived}</option><option value="all">{bp.statusAll}</option></Select>
        <Select label={bp.fMarket} value={type} onChange={(e) => { setType(e.target.value); setPage(0); }}><option value="">{bp.fAllTypes}</option><option value="export">{bp.typeExport}</option><option value="domestic">{bp.typeDomestic}</option></Select>
      </div>
      {selected.size > 0 && <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-paprika-50 px-4 py-2 text-sm"><span className="font-bold text-paprika-700">{bp.selectedCount(selected.size)}</span><div className="flex flex-wrap gap-2"><button type="button" onClick={() => { const first = visible.find((b) => selected.has(b.id)); if (first) setDetailId(first.id); }} className="tap rounded-lg px-3 font-bold text-paprika hover:bg-surface-hover">{bp.viewSelected}</button><button type="button" onClick={() => setSelected(new Set())} className="tap rounded-lg px-3 text-ink-secondary hover:bg-surface-hover">{bp.clearSelection}</button></div></div>}
      {buyersQuery.isPending ? <Spinner label={bp.loadingBuyers} /> : buyersQuery.isError ? <div className="p-5"><ErrorNote error={buyersQuery.error} onRetry={() => void buyersQuery.refetch()} /></div> : visible.length === 0 ? <div className="px-4 py-12"><EmptyState title={filtering ? bp.noMatch : bp.noBuyers}>{filtering ? <button type="button" onClick={clearFilters} className="tap mt-2 font-bold text-paprika underline">{bp.clearFilters}</button> : canEdit ? <button type="button" onClick={() => setAdding(true)} className="tap mt-2 font-bold text-paprika underline">{bp.addFirst}</button> : null}</EmptyState></div> : <>
        {/* phone: one card per buyer (the table is for md and up) */}
        <ul className="divide-y divide-line md:hidden">{visible.map((buyer) => {
          const wa = buyer.whatsapp || buyer.phone;
          return (
            <li key={buyer.id} className="px-3 py-3.5">
              {/* on a phone the card opens the full buyer page (quotes, inquiries, samples, orders, log) */}
              <Link to={`/buyers/${buyer.id}`} className="block min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0 break-words text-[15px] font-bold text-ink">{buyer.company_name}</span>
                  <span className={clsx('inline-flex shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold', STATUS_STYLE[buyerStatus(buyer)])}>{t.crm.statuses[buyerStatus(buyer)]}</span>
                </div>
                <div className="mt-0.5 break-words text-[13px] text-ink-muted">{[[buyer.city, buyer.type === 'export' ? buyer.country : buyer.state].filter(Boolean).join(', '), buyer.contact_name, buyer.gstin && `GSTIN ${buyer.gstin}`].filter(Boolean).join(' · ') || '—'}</div>
                <div className="mt-1 break-words text-[13px] text-ink-secondary">{[buyer.interested_products.filter(isApprovedProduct).join(', '), stages[buyer.stage], bp.quotesShort(buyer.quote_count ?? 0)].filter(Boolean).join(' · ')}</div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2"><span className="font-mono text-[11px] font-bold text-ink-muted">{buyer.buyer_code}</span><FollowupPill value={buyer.next_followup} /></div>
              </Link>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {wa ? <a href={waLink(wa)} target="_blank" rel="noreferrer" aria-label={bp.whatsappAria(buyer.company_name)} className="tap inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-success-bg bg-success-bg px-3 text-[13px] font-bold text-success-ink"><MessageCircle className="h-4 w-4" aria-hidden />{bp.whatsappButton}</a> : null}
                {buyer.phone ? <a href={`tel:${buyer.phone.replace(/[^\d+]/g, '')}`} aria-label={bp.callAria(buyer.company_name)} className="tap inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-[13px] font-bold text-ink-secondary"><Phone className="h-4 w-4" aria-hidden />{bp.callButton}</a> : null}
                {canEdit && <Link to={`/quotes/new?buyer=${buyer.id}`} aria-label={bp.quoteAria(buyer.company_name)} className="tap inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-paprika px-3 text-[13px] font-bold text-paprika"><Plus className="h-4 w-4" aria-hidden />{bp.quoteButton}</Link>}
              </div>
            </li>
          );
        })}</ul>
        <div className="hidden overflow-x-auto md:block"><table className={clsx('w-full border-separate border-spacing-0 text-left text-[13.5px]', allCols ? 'min-w-[1500px]' : 'min-w-[900px]')}>
          <thead className="bg-surface-muted"><tr>
            <th className="w-10 px-4 py-2.5"><input type="checkbox" aria-label={bp.selectPage} checked={allCurrentSelected} onChange={(e) => setSelected((current) => { const next = new Set(current); visible.forEach((b) => e.target.checked ? next.add(b.id) : next.delete(b.id)); return next; })} className="h-4 w-4 rounded accent-paprika" /></th>
            <th className={TH}>{sortButton('company', bp.colBuyer)}</th>
            <th className={TH}>{sortButton('type', bp.colKind)}</th>
            <th className={TH}>{sortButton('country', bp.colLocation)}</th>
            {allCols && <><th className={TH}><span className={HEAD}>{bp.colContact}</span></th><th className={TH}><span className={HEAD}>{bp.colPhone}</span></th></>}
            <th className={TH}>{sortButton('stage', bp.colStage)}</th>
            <th className={TH}>{sortButton('products', bp.colProducts)}</th>
            {allCols && <><th className={TH}>{sortButton('source', bp.colSource)}</th><th className={TH}>{sortButton('owner', bp.colOwner)}</th></>}
            <th className={TH}>{sortButton('contact', bp.colLastContact)}</th>
            <th className={TH}>{sortButton('followup', bp.colFollowup)}</th>
            {allCols && <th className="px-3 py-2.5 text-right">{sortButton('quotes', bp.colQuotes)}</th>}
            <th className="px-3 py-2.5 text-right"><span className="sr-only">{bp.colActions}</span></th>
          </tr></thead>
          <tbody>{visible.map((buyer) => <tr key={buyer.id} onClick={() => setDetailId(buyer.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setDetailId(buyer.id); } }} tabIndex={0} className="cursor-pointer bg-surface align-top transition-colors hover:bg-surface-hover focus-visible:bg-surface-hover">
            <td className="border-t border-line px-4 py-3" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={bp.selectOne(buyer.company_name)} checked={selected.has(buyer.id)} onChange={() => toggleSelected(buyer.id)} className="h-4 w-4 rounded accent-paprika" /></td>
            <td className={CELL}><Link to={`/buyers/${buyer.id}`} onClick={(e) => e.stopPropagation()} className="font-bold text-ink hover:text-paprika hover:underline">{buyer.company_name}</Link><div className="mt-0.5 text-xs text-ink-muted">{[buyer.buyer_code, buyer.gstin ? `GSTIN ${buyer.gstin}` : buyer.email].filter(Boolean).join(' · ')}</div></td>
            <td className={clsx(CELL, 'text-ink-secondary')}><div>{t.common.type[buyer.type]}</div>{buyer.business_type && <div className="text-xs text-ink-muted">{t.crm.businessTypes[buyer.business_type]}</div>}</td>
            <td className={clsx(CELL, 'text-ink-secondary')}>{[buyer.city, buyer.type === 'export' ? buyer.country : buyer.state || buyer.country].filter(Boolean).join(', ') || '—'}</td>
            {allCols && <>
              <td className={clsx(CELL, 'text-ink-secondary')}>{buyer.contact_name || <span className="text-ink-muted">{bp.notSet}</span>}</td>
              <td className={clsx(CELL, 'whitespace-nowrap text-ink-secondary')}>{buyer.phone || buyer.whatsapp || '—'}{buyer.phone && buyer.whatsapp && buyer.whatsapp !== buyer.phone && <div className="text-xs text-ink-muted">{bp.whatsappShort(buyer.whatsapp)}</div>}</td>
            </>}
            <td className={CELL}><span title={stages[buyer.stage]} className={clsx('inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold', STATUS_STYLE[buyerStatus(buyer)])}>{t.crm.statuses[buyerStatus(buyer)]}</span><div className="mt-0.5 text-xs text-ink-muted">{stages[buyer.stage]}</div></td>
            <td className={clsx(CELL, 'text-ink-secondary')}>{buyer.interested_products.filter(isApprovedProduct).join(', ') || <span className="text-ink-muted">{bp.noInterests}</span>}</td>
            {allCols && <>
              <td className={clsx(CELL, 'text-ink-secondary')}>{sourceLabel(buyer)}</td>
              <td className={clsx(CELL, 'text-ink-secondary')}>{ownerLabel(buyer, team)}</td>
            </>}
            <td className={clsx(CELL, 'whitespace-nowrap text-ink-secondary')}>{buyer.last_contact_at ? date(buyer.last_contact_at) : bp.noContactYet}</td>
            <td className={CELL}><FollowupPill value={buyer.next_followup} /></td>
            {allCols && <td className={clsx(CELL, 'text-right tabular-nums text-ink-secondary')}>{buyer.quote_count}</td>}
            <td className="border-t border-line px-2 py-2 text-right" onClick={(e) => e.stopPropagation()}><div className="inline-flex items-center gap-0.5"><button type="button" aria-label={bp.openAria(buyer.company_name)} onClick={() => setDetailId(buyer.id)} className="tap grid place-items-center rounded-lg text-ink-muted hover:bg-surface-hover"><ExternalLink className="h-4 w-4" /></button>{canEdit && <button type="button" aria-label={bp.editAria(buyer.company_name)} onClick={() => setEditing(buyer)} className="tap grid place-items-center rounded-lg text-ink-muted hover:bg-surface-hover"><Pencil className="h-4 w-4" /></button>}{canEdit && <Link to={`/quotes/new?buyer=${buyer.id}`} aria-label={bp.quoteAria(buyer.company_name)} className="tap grid place-items-center rounded-lg text-paprika hover:bg-paprika-50"><Plus className="h-4 w-4" /></Link>}<button type="button" aria-label={bp.moreAria(buyer.company_name)} onClick={() => setDetailId(buyer.id)} className="tap grid place-items-center rounded-lg text-ink-muted hover:bg-surface-hover"><MoreHorizontal className="h-4 w-4" /></button></div></td>
          </tr>)}</tbody>
        </table></div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface px-4 py-3 text-sm text-ink-secondary"><span>{range}</span><div className="flex flex-wrap items-center gap-2"><button type="button" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))} className="tap inline-flex items-center gap-1 rounded-lg border border-line-strong bg-surface px-3 font-bold disabled:opacity-45"><ChevronLeft className="h-4 w-4" />{bp.previous}</button><span className="px-1">{bp.page(page + 1, pageCount)}</span><button type="button" disabled={page >= pageCount - 1} onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))} className="tap inline-flex items-center gap-1 rounded-lg border border-line-strong bg-surface px-3 font-bold disabled:opacity-45">{bp.next}<ChevronRight className="h-4 w-4" /></button></div></div>
      </>}
    </section>

    <Sheet open={countriesOpen} onClose={() => setCountriesOpen(false)} title={bp.countriesTitle}>
      {countryCounts.length === 0 ? <p className="text-sm text-ink-muted">{bp.noCountries}</p> : <ul className="divide-y divide-line rounded-xl border border-line">{countryCounts.map(([name, n]) => (
        <li key={name}><button type="button" onClick={() => pickCountry(name)} className="tap flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-surface-hover"><span className="font-bold text-ink">{name}</span><span className="text-sm tabular-nums text-ink-secondary">{bp.buyerCount(n)}</span></button></li>
      ))}</ul>}
    </Sheet>
    {detailId && <BuyerDrawer key={detailId} id={detailId} onClose={() => setDetailId(null)} onEdit={(buyer) => { setEditing(buyer); }} />}
    <Sheet wide open={adding && canEdit} onClose={() => setAdding(false)} title={bp.addBuyerTitle}><BuyerForm onCancel={() => setAdding(false)} onSaved={() => { setAdding(false); void buyersQuery.refetch(); void activeBuyersQuery.refetch(); void summaryQuery.refetch(); }} /></Sheet>
    <Sheet wide open={!!editing && canEdit} onClose={() => setEditing(null)} title={bp.editBuyerTitle}><BuyerForm initial={editing ?? undefined} onCancel={() => setEditing(null)} onSaved={(buyer) => { setEditing(null); setDetailId(buyer.id); void qc.invalidateQueries({ queryKey: ['buyer', buyer.id] }); void buyersQuery.refetch(); void activeBuyersQuery.refetch(); void summaryQuery.refetch(); }} /></Sheet>
  </div>;
}
