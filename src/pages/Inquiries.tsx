/**
 * Inquiries list: /inquiries. Status chips with counts (All, Open, New, Reviewing, Quoted, Won, Lost). On a desktop the table shows seven
 * columns (Inquiry with its date, Buyer, Product and grade, Qty, Destination, Source, Status) and the actions; "All columns" adds Trade terms,
 * Assigned to and Next follow-up. Phones get one card per inquiry with Edit and Create quotation. Filters: search, status, buyer,
 * product, owner, due follow-ups and archived. "Draft quotes for open" runs POST /inquiries/draft-quotes (when live). API: GET /inquiries (key ['inquiries', opts]); the whole list is loaded and the text
 * search, sorting and paging happen in the browser, like the Buyers page. "New inquiry" opens /inquiries/new.
 */
import clsx from 'clsx';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Columns3, ExternalLink, FilePlus2, Filter, Pencil, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { InquiryStatusPill } from '@/components/inquiries/InquiryStatusPill';
import { Chips } from '@/components/today/DeskBits';
import { Button, EmptyState, ErrorNote, PageHeader, Select, Spinner, errorMessage, useToast } from '@/components/ui';
import { BulkDelete } from '@/components/record/BulkDelete';
import { api } from '@/lib/api';
import { hasRoute } from '@/lib/config';
import { date, qty, todayIST } from '@/lib/format';
import { useBuyers, useDebounced, useInquiries, useTeam } from '@/lib/hooks';
import { APPROVED_PRODUCT_NAMES } from '@/lib/products';
import type { Inquiry, InquiryStatus } from '@/lib/types';
import { t } from '@/strings';

const s = t.inquiries;
const STATUSES = Object.keys(s.status) as InquiryStatus[];
const PAGE_SIZE = 10;
const CELL = 'border-t border-line px-3 py-3';
const OPEN: InquiryStatus[] = ['new', 'reviewing', 'quoted'];

type SortKey = 'code' | 'date' | 'buyer' | 'product' | 'destination' | 'source' | 'status' | 'owner' | 'followup';

const firstLine = (i: Inquiry) => i.products[0];
const destination = (i: Inquiry) => [i.destination_port, i.destination_country].filter(Boolean).join(', ');
const sourceLabel = (i: Inquiry) => (i.source ? s.source[i.source] : '');

export default function Inquiries() {
  const navigate = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [openOnly, setOpenOnly] = useState(false);
  const [buyer, setBuyer] = useState('');
  const [product, setProduct] = useState('');
  const [owner, setOwner] = useState('');
  const [dueOnly, setDueOnly] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [allCols, setAllCols] = useState(false); // desktop: the seven design columns, or every column
  const [filtersOpen, setFiltersOpen] = useState(false); // phones only: the four filters stay folded away until asked for
  const activeFilters = [status, buyer, product, owner].filter(Boolean).length;
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'date', desc: true });
  const [page, setPage] = useState(0);
  const delayed = useDebounced(search.trim(), 250);
  const query = useInquiries({ archived: showArchived ? 'all' : 'false' });
  const buyersQuery = useBuyers({ archived: 'false' });
  const team = useTeam();
  const all = query.data ?? [];
  const reset = () => setPage(0);
  // drafts for every open inquiry that has no quote yet, at today's Daily rates; nothing is issued or sent (POST /inquiries/draft-quotes)
  const draftAll = useMutation({
    mutationFn: () => api.post<{ created: unknown[]; skipped: { inquiry_code: string; reason: string }[]; remaining: number }>('/inquiries/draft-quotes', {}),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['quotes'] });
      void qc.invalidateQueries({ queryKey: ['inquiries'] });
      toast(s.draftsMade(r.created.length, r.skipped.length, r.remaining));
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });

  const filtered = useMemo(() => all.filter((i) => {
    const q = delayed.toLowerCase();
    const text = [i.inquiry_code, i.buyer_name, i.destination_country, i.destination_port, ...i.products.map((p) => p.product_name)].filter(Boolean).join(' ').toLowerCase();
    return (!q || text.includes(q)) && (!status || i.status === status) && (!buyer || i.buyer_id === buyer) && (!product || i.products.some((p) => p.product_name === product)) && (!owner || i.assigned_to === owner)
      && (!dueOnly || (!!i.next_followup && i.next_followup <= todayIST() && OPEN.includes(i.status))) && (!openOnly || i.status === 'new' || i.status === 'reviewing');
  }), [all, delayed, status, buyer, product, owner, dueOnly, openOnly]);

  const ownerLabel = (i: Inquiry) => team.find((p) => p.id === i.assigned_to)?.full_name ?? s.unassigned;
  const sorted = useMemo(() => [...filtered].sort((a, b) => {
    const val = (i: Inquiry): string => sort.key === 'code' ? i.inquiry_code : sort.key === 'date' ? i.inquiry_date : sort.key === 'buyer' ? i.buyer_name : sort.key === 'product' ? firstLine(i)?.product_name ?? '' : sort.key === 'destination' ? destination(i) : sort.key === 'source' ? sourceLabel(i) : sort.key === 'status' ? s.status[i.status] : sort.key === 'owner' ? ownerLabel(i) : i.next_followup ?? '9999';
    return (sort.desc ? -1 : 1) * val(a).localeCompare(val(b), undefined, { sensitivity: 'base' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [filtered, sort, team]);
  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const visible = sorted.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const filtering = !!(search || status || buyer || product || owner || dueOnly || openOnly);
  const openCount = all.filter((i) => i.status === 'new' || i.status === 'reviewing').length;
  const due = all.filter((i) => !!i.next_followup && i.next_followup <= todayIST() && OPEN.includes(i.status) && !i.archived).length;

  // status chips with counts: All, Open (new or reviewing), then one per status; they set the same status filter as the panel
  type ChipKey = '' | 'open' | InquiryStatus;
  const chip: ChipKey = openOnly ? 'open' : (status as InquiryStatus | '');
  const pickChip = (k: ChipKey) => { setOpenOnly(k === 'open'); setStatus(k === 'open' ? '' : k); reset(); };
  const chips = [
    { value: '' as ChipKey, label: s.chipAll, count: all.length },
    { value: 'open' as ChipKey, label: s.chipOpen, count: openCount },
    ...STATUSES.map((x) => ({ value: x as ChipKey, label: s.status[x], count: all.filter((i) => i.status === x).length })),
  ];
  const toggleSort = (key: SortKey) => { reset(); setSort((c) => (c.key === key ? { key, desc: !c.desc } : { key, desc: false })); };
  const sortButton = (key: SortKey, label: string) => <button type="button" onClick={() => toggleSort(key)} className="inline-flex min-h-[32px] items-center gap-1.5 text-left text-[11px] font-bold uppercase tracking-[0.05em] text-ink-muted hover:text-ink">{label}{sort.key === key && (sort.desc ? <ArrowDown className="h-3.5 w-3.5" /> : <ArrowUp className="h-3.5 w-3.5" />)}</button>;
  const HEAD = 'text-[11px] font-bold uppercase tracking-[0.05em] text-ink-muted';
  const qtyOf = (i: Inquiry) => { const f = firstLine(i); return f ? `${qty(f.quantity) || f.quantity} ${f.unit}` : '—'; };

  return <div className="space-y-4 sm:space-y-5">
    <PageHeader title={s.title} subtitle={s.subtitle} actions={<>
      {hasRoute('POST', '/inquiries/draft-quotes') && <Button variant="secondary" onClick={() => draftAll.mutate()} loading={draftAll.isPending}>{!draftAll.isPending && <FilePlus2 className="h-4 w-4" aria-hidden />}{s.draftAll}</Button>}
      <BulkDelete kind="inquiry" items={sorted.map((i) => ({ id: i.id, label: i.inquiry_code, sub: [i.buyer_name, i.products.map((x) => x.product_name).join(', ')].filter(Boolean).join(' · ') }))} />
    </>} action={<Button onClick={() => navigate('/inquiries/new')}>{s.addButton}</Button>} />

    <section className="card overflow-hidden" aria-labelledby="inquiries-heading">
      <div className="space-y-3 border-b border-line px-3 py-3 sm:px-5 sm:py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0"><h2 id="inquiries-heading" className="text-[17px] font-bold text-ink">{s.directory}</h2><p className="text-sm text-ink-muted">{query.isPending ? s.loading : s.match(filtered.length)}</p></div>
          <button type="button" onClick={() => setAllCols((v) => !v)} aria-pressed={allCols} className="tap hidden items-center gap-2 rounded-lg border border-line-strong bg-surface px-3 text-sm font-bold text-ink-secondary hover:bg-surface-hover md:inline-flex"><Columns3 className="h-4 w-4" aria-hidden />{allCols ? s.fewerColumns : s.allColumns}</button>
        </div>
        <Chips label={s.chipsLabel} items={chips} value={chip} onChange={pickChip} />
        <label className="relative block"><span className="sr-only">{s.search}</span><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
          <input className="h-11 w-full rounded-lg border border-line-strong bg-surface pl-10 pr-3 text-sm text-ink placeholder:text-ink-placeholder focus:border-paprika focus:outline-none focus:ring-2 focus:ring-paprika/20" value={search} onChange={(e) => { setSearch(e.target.value); reset(); }} placeholder={s.search} type="search" /></label>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setFiltersOpen((v) => !v)} aria-expanded={filtersOpen} aria-controls="inquiries-filters" className={clsx('tap inline-flex items-center gap-2 rounded-lg border px-3 text-sm font-bold md:hidden', activeFilters ? 'border-paprika-200 bg-paprika-50 text-paprika-700' : 'border-line-strong bg-surface text-ink-secondary')}><Filter className="h-4 w-4" />{filtersOpen ? s.hideFilters : activeFilters ? s.filtersCount(activeFilters) : s.filtersButton}</button>
          <button type="button" onClick={() => { setDueOnly((v) => !v); reset(); }} aria-pressed={dueOnly} className={clsx('tap inline-flex items-center gap-2 rounded-lg border px-3 text-sm font-bold', dueOnly ? 'border-warning bg-warning-bg text-warning-ink' : 'border-line-strong bg-surface text-ink-secondary hover:bg-surface-hover')}><Filter className="h-4 w-4" />{s.dueOnly}<span className="tabular-nums">{due}</span></button>
          <button type="button" onClick={() => { setShowArchived((v) => !v); reset(); }} aria-pressed={showArchived} className={clsx('tap inline-flex items-center gap-2 rounded-lg border px-3 text-sm font-bold', showArchived ? 'border-line-strong bg-surface-muted text-ink' : 'border-line-strong bg-surface text-ink-secondary hover:bg-surface-hover')}>{s.archivedToggle}</button>
        </div>
      </div>
      <div id="inquiries-filters" className={clsx('gap-3 border-b border-line bg-surface p-3 sm:grid-cols-2 sm:p-4 md:grid xl:grid-cols-4', filtersOpen ? 'grid' : 'hidden')}>
        <Select label={s.filters.status} value={status} onChange={(e) => { setStatus(e.target.value); setOpenOnly(false); reset(); }}><option value="">{s.filters.allStatuses}</option>{STATUSES.map((x) => <option key={x} value={x}>{s.status[x]}</option>)}</Select>
        <Select label={s.filters.buyer} value={buyer} onChange={(e) => { setBuyer(e.target.value); reset(); }}><option value="">{s.filters.allBuyers}</option>{(buyersQuery.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.company_name}</option>)}</Select>
        <Select label={s.filters.product} value={product} onChange={(e) => { setProduct(e.target.value); reset(); }}><option value="">{s.filters.allProducts}</option>{APPROVED_PRODUCT_NAMES.map((n) => <option key={n}>{n}</option>)}</Select>
        <Select label={s.filters.owner} value={owner} onChange={(e) => { setOwner(e.target.value); reset(); }}><option value="">{s.filters.allOwners}</option>{team.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}</Select>
      </div>

      {query.isPending ? <Spinner label={s.loading} /> : query.isError ? <div className="p-5"><ErrorNote error={query.error} onRetry={() => void query.refetch()} /></div> : visible.length === 0 ? <div className="px-4 py-12"><EmptyState title={filtering ? s.noneMatch : s.none}>
        {filtering ? <button type="button" onClick={() => { setSearch(''); setStatus(''); setBuyer(''); setProduct(''); setOwner(''); setDueOnly(false); setOpenOnly(false); }} className="tap mt-2 font-bold text-paprika underline">{s.clear}</button> : <Link to="/inquiries/new" className="tap mt-2 inline-flex items-center font-bold text-paprika underline">{s.addFirst}</Link>}</EmptyState></div> : <>
        {/* phone: one card per inquiry (the table is for md and up) */}
        <ul className="divide-y divide-line md:hidden">{visible.map((i) => {
          const first = firstLine(i);
          const more = i.products.length - 1;
          const overdue = !!i.next_followup && i.next_followup <= todayIST() && OPEN.includes(i.status);
          return <li key={i.id} className={clsx('px-3 py-3.5', i.archived && 'opacity-60')}>
            <button type="button" onClick={() => navigate(`/inquiries/${i.id}`)} className="block w-full min-w-0 text-left">
              <div className="flex items-start justify-between gap-2"><span className="min-w-0 break-words text-[15px] font-bold text-ink">{i.buyer_name}</span><InquiryStatusPill status={i.status} /></div>
              <div className="mt-0.5 break-words text-[13px] text-ink-secondary">{first ? [first.product_name, first.grade, qtyOf(i)].filter(Boolean).join(' · ') : '—'}{more > 0 ? ` ${s.moreProducts(more)}` : ''}</div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted"><span className="font-mono font-bold">{i.inquiry_code}</span><span>{date(i.inquiry_date)}</span>{destination(i) && <span>{destination(i)}</span>}{sourceLabel(i) && <span>{sourceLabel(i)}</span>}{i.next_followup && <span className={overdue ? 'font-bold text-danger-ink' : ''}>{date(i.next_followup)}</span>}{i.quote_count > 0 && <span>{s.quoteCount(i.quote_count)}</span>}</div>
            </button>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <Link to={`/inquiries/${i.id}/edit`} className="tap inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-[13px] font-bold text-ink-secondary"><Pencil className="h-4 w-4" aria-hidden />{s.actions.edit}</Link>
              <Link to={`/quotes/new?buyer=${i.buyer_id}&inquiry=${i.id}`} aria-label={`${s.actions.quote} ${i.inquiry_code}`} className="tap inline-flex flex-[2] items-center justify-center gap-1.5 rounded-lg border border-paprika px-3 text-[13px] font-bold text-paprika"><FilePlus2 className="h-4 w-4" aria-hidden />{s.actions.quote}</Link>
            </div>
          </li>;
        })}</ul>
        <div className="hidden overflow-x-auto md:block"><table className={clsx('w-full border-separate border-spacing-0 text-left text-[13.5px]', allCols ? 'min-w-[1400px]' : 'min-w-[880px]')}>
          <thead className="bg-surface-muted"><tr>
            <th className="px-4 py-2.5">{sortButton('code', s.colInquiry)}</th>
            <th className="px-3 py-2.5">{sortButton('buyer', s.cols.buyer)}</th>
            <th className="px-3 py-2.5">{sortButton('product', s.colProductGrade)}</th>
            <th className="px-3 py-2.5 text-right"><span className={HEAD}>{s.colQty}</span></th>
            <th className="px-3 py-2.5">{sortButton('destination', s.cols.destination)}</th>
            {allCols && <th className="px-3 py-2.5"><span className={HEAD}>{s.cols.terms}</span></th>}
            <th className="px-3 py-2.5">{sortButton('source', s.cols.source)}</th>
            <th className="px-3 py-2.5">{sortButton('status', s.cols.status)}</th>
            {allCols && <><th className="px-3 py-2.5">{sortButton('owner', s.cols.owner)}</th><th className="px-3 py-2.5">{sortButton('followup', s.cols.followup)}</th></>}
            <th className="px-3 py-2.5 text-right"><span className="sr-only">{s.cols.actions}</span></th>
          </tr></thead>
          <tbody>{visible.map((i) => {
            const first = firstLine(i);
            const more = i.products.length - 1;
            return <tr key={i.id} onClick={() => navigate(`/inquiries/${i.id}`)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/inquiries/${i.id}`); }} className={clsx('cursor-pointer bg-surface align-top transition-colors hover:bg-surface-hover focus-visible:bg-surface-hover', i.archived && 'opacity-60')}>
              <td className={clsx(CELL, 'pl-4')}><div className="whitespace-nowrap font-bold text-ink">{i.inquiry_code}</div><div className="whitespace-nowrap text-xs text-ink-muted">{date(i.inquiry_date)}</div></td>
              <td className={clsx(CELL, 'font-bold text-ink')}>{i.buyer_name}</td>
              <td className={CELL}><div className="text-ink-secondary">{first ? [first.product_name, first.grade, first.purity].filter(Boolean).join(' · ') : '—'}</div>{more > 0 && <div className="text-xs text-ink-muted">{s.moreProducts(more)}</div>}</td>
              <td className={clsx(CELL, 'whitespace-nowrap text-right tabular-nums text-ink-secondary')}>{qtyOf(i)}</td>
              <td className={clsx(CELL, 'text-ink-secondary')}>{destination(i) || '—'}</td>
              {allCols && <td className={clsx(CELL, 'whitespace-nowrap text-ink-secondary')}>{[i.incoterm, i.currency].filter(Boolean).join(' · ') || '—'}</td>}
              <td className={CELL}>{sourceLabel(i) ? <span className="inline-flex whitespace-nowrap rounded-md bg-surface-muted px-2 py-0.5 text-xs font-bold text-ink-secondary">{sourceLabel(i)}</span> : '—'}</td>
              <td className={CELL}><InquiryStatusPill status={i.status} />{i.quote_count > 0 && <div className="mt-1 text-xs text-ink-muted">{s.quoteCount(i.quote_count)}</div>}</td>
              {allCols && <>
                <td className={clsx(CELL, 'text-ink-secondary')}>{ownerLabel(i)}</td>
                <td className={clsx(CELL, 'whitespace-nowrap', i.next_followup && i.next_followup <= todayIST() && OPEN.includes(i.status) ? 'font-bold text-danger-ink' : 'text-ink-secondary')}>{i.next_followup ? date(i.next_followup) : '—'}</td>
              </>}
              <td className={clsx(CELL, 'px-2 text-right')} onClick={(e) => e.stopPropagation()}><div className="inline-flex items-center gap-0.5">
                <Link to={`/inquiries/${i.id}`} aria-label={`${s.actions.view} ${i.inquiry_code}`} className="tap grid place-items-center rounded-lg text-ink-muted hover:bg-surface-hover"><ExternalLink className="h-4 w-4" /></Link>
                <Link to={`/inquiries/${i.id}/edit`} aria-label={`${s.actions.edit} ${i.inquiry_code}`} className="tap grid place-items-center rounded-lg text-ink-muted hover:bg-surface-hover"><Pencil className="h-4 w-4" /></Link>
                <Link to={`/quotes/new?buyer=${i.buyer_id}&inquiry=${i.id}`} aria-label={`${s.actions.quote} ${i.inquiry_code}`} className="tap grid place-items-center rounded-lg text-paprika hover:bg-paprika-50"><FilePlus2 className="h-4 w-4" /></Link>
              </div></td>
            </tr>;
          })}</tbody>
        </table></div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface px-4 py-3 text-sm text-ink-secondary">
          <span className="tabular-nums">{sorted.length ? page * PAGE_SIZE + 1 : 0}–{Math.min((page + 1) * PAGE_SIZE, sorted.length)} of {sorted.length}</span>
          <div className="flex flex-wrap items-center gap-2"><button type="button" disabled={page === 0} onClick={() => setPage((v) => Math.max(0, v - 1))} className="tap inline-flex items-center gap-1 rounded-lg border border-line-strong bg-surface px-3 font-bold disabled:opacity-45"><ChevronLeft className="h-4 w-4" />{t.buyersPage.previous}</button><span className="px-1">{t.buyersPage.page(page + 1, pageCount)}</span><button type="button" disabled={page >= pageCount - 1} onClick={() => setPage((v) => Math.min(pageCount - 1, v + 1))} className="tap inline-flex items-center gap-1 rounded-lg border border-line-strong bg-surface px-3 font-bold disabled:opacity-45">{t.buyersPage.next}<ChevronRight className="h-4 w-4" /></button></div>
        </div>
      </>}
    </section>
  </div>;
}
