/**
 * Documents (route `/documents`; owner, 28 Dec 2026: "store all PDFs in S3 and render them here in the CRM"): every document PDF the API
 * keeps in S3, newest first: quotations, Proforma Invoices, tax and export invoices, packing lists, delivery challans, payment receipts and
 * credit / debit notes. Filters: the document type (chips; only the types this role may open), a search box (document number or buyer,
 * matched by the API, debounced) and "Show older versions" (all=true: files a later version replaced, marked "v2" and "Replaced"). 50 rows
 * a page with Previous / Next and the total. Each row: type, number (with R1, R2 ...; a link to the quote or deal when the role may open
 * it), buyer, when it was made, size, and View (the PDF itself in a sheet, components/PdfViewer.tsx, with Download) and Download.
 * A table from md up, one card per document on a phone. The API lists only the kinds this role may see.
 * API: GET /documents?kind&q&all&limit&offset -> StoredPdfList (react-query key ['documents', filters]), GET /documents/:id/pdf (the file).
 * Roles: every role (hasRoute('GET', '/documents')); nothing is calculated here.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Download, Eye, FileText, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PdfViewer } from '@/components/PdfViewer';
import { Button, Chip, EmptyState, ErrorState, LoadingState, PageHeader, Sheet, errorMessage, useToast } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { hasRoute, PROBE_ID } from '@/lib/config';
import { dateTime } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import type { StoredPdf, StoredPdfKind, StoredPdfList } from '@/lib/types';
import { documents as s } from '@/strings/documents';

const PAGE = 50;
/** Every kind with the PDF route that decides whether this role may open it (the same groups the API uses for the list). */
const KINDS: [StoredPdfKind, string][] = [
  ['quote', `/quotes/${PROBE_ID}/revisions/0/pdf`],
  ['pi', `/orders/${PROBE_ID}/pi/pdf`],
  ['tax_invoice', `/orders/${PROBE_ID}/invoice/pdf`],
  ['export_invoice', `/orders/${PROBE_ID}/export-invoice/pdf`],
  ['packing_list', `/orders/${PROBE_ID}/packing-list/pdf`],
  ['challan', `/orders/${PROBE_ID}/challan/pdf`],
  ['receipt', `/orders/${PROBE_ID}/payments/${PROBE_ID}/receipt/pdf`],
  ['credit_note', `/orders/${PROBE_ID}/credit-notes/${PROBE_ID}/pdf`],
];

/** The number as printed, with its R number. */
const label = (d: StoredPdf) => s.number(d.number, d.revision);
/** The downloaded file's name when the server gives none (the API's own pattern). */
const fileName = (d: StoredPdf) => `${d.number.replace(/[^A-Za-z0-9._-]+/g, '-')}${d.revision ? `-R${d.revision}` : ''}${d.current ? '' : `-v${d.version}`}.pdf`;
/** The size in whole KB (at least 1). */
const kb = (bytes: number) => s.size(Math.max(1, Math.round(bytes / 1024)).toLocaleString('en-IN'));

export default function Documents() {
  const toast = useToast();
  const [kind, setKind] = useState<StoredPdfKind | ''>('');
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim(), 300);
  const [all, setAll] = useState(false);
  const [offset, setOffset] = useState(0);
  const [viewing, setViewing] = useState<StoredPdf | null>(null);
  // a new filter starts again at the first page
  useEffect(() => { setOffset(0); }, [kind, q, all]);

  const kinds = KINDS.filter(([, probe]) => hasRoute('GET', probe)).map(([k]) => k);
  const filters = { kind, q, all: all ? 'true' : '' };
  const list = useQuery({
    queryKey: ['documents', filters, offset],
    queryFn: () => api.get<StoredPdfList>(`/documents${qs({ ...filters, limit: PAGE, offset })}`),
    placeholderData: keepPreviousData,
  });
  const rows = list.data?.data ?? [];
  const total = list.data?.total ?? 0;
  const anyFilter = Boolean(kind || q || all);
  const clear = () => { setKind(''); setSearch(''); setAll(false); };

  // where a document's number leads: the quote (sales work) or the deal, when this role may open it
  const recordOf = (d: StoredPdf): string | null => {
    if (d.kind === 'quote' && d.quote_id && hasRoute('GET', `/quotes/${PROBE_ID}`)) return `/quotes/${d.quote_id}`;
    if (d.order_id && hasRoute('GET', `/orders/${PROBE_ID}`)) return `/orders/${d.order_id}`;
    return null;
  };
  const download = (d: StoredPdf) => void api.download(`/documents/${d.id}/pdf`, fileName(d)).catch((e) => toast(errorMessage(e), 'error'));

  const numberCell = (d: StoredPdf) => {
    const to = recordOf(d);
    const text = <span className="break-all font-bold">{label(d)}</span>;
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        {to ? <Link to={to} aria-label={s.openRecord(label(d))} className="text-paprika hover:text-paprika-700 hover:underline">{text}</Link> : <span className="text-ink">{text}</span>}
        {!d.current && <><Chip>{s.version(d.version)}</Chip><span title={s.replacedTitle}><Chip tone="warning">{s.replaced}</Chip></span></>}
      </span>
    );
  };
  const actions = (d: StoredPdf, className?: string) => (
    <div className={clsx('flex flex-wrap gap-2', className)}>
      <Button variant="secondary" onClick={() => setViewing(d)} aria-label={s.viewAria(label(d))}><Eye className="h-4 w-4" aria-hidden />{s.view}</Button>
      <Button variant="ghost" onClick={() => download(d)} aria-label={s.downloadAria(label(d))}><Download className="h-4 w-4" aria-hidden />{s.download}</Button>
    </div>
  );

  return (
    <div className="space-y-4">
      <PageHeader title={s.title} subtitle={s.subtitle} />

      <div className="space-y-3">
        <div role="group" aria-label={s.kindFilter} className="scroll-row min-w-0 max-w-full gap-1">
          {(['', ...kinds] as (StoredPdfKind | '')[]).map((k) => (
            <button key={k || 'all'} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}
              className={clsx('tap whitespace-nowrap rounded-full px-3 text-sm font-bold', kind === k ? 'bg-paprika-50 text-paprika-700' : 'text-ink-muted hover:bg-surface-hover hover:text-ink')}>
              {k ? s.kind[k] : s.allKinds}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative block min-w-0 flex-1 basis-[220px]">
            <span className="sr-only">{s.searchLabel}</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={s.searchPlaceholder}
              className="h-11 w-full min-w-0 rounded-lg border border-line-strong bg-surface pl-9 pr-3 text-base text-ink focus:border-paprika focus:outline-none focus:ring-2 focus:ring-paprika/25 md:text-sm" />
          </label>
          <label title={s.showOlderHint} className="tap inline-flex cursor-pointer items-center gap-2 rounded-lg px-2 text-sm font-bold text-ink-secondary">
            <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} className="h-5 w-5 accent-paprika" />
            {s.showOlder}
          </label>
          {anyFilter && <Button variant="ghost" onClick={clear}>{s.clearFilters}</Button>}
        </div>
      </div>

      {list.isError && <ErrorState error={list.error} onRetry={() => void list.refetch()} />}
      {list.isPending && <LoadingState className="card" />}

      {list.isSuccess && rows.length === 0 && (
        <div className="card">
          {anyFilter
            ? <EmptyState title={s.filteredEmpty} icon={<FileText />}>{s.filteredEmptyHint}</EmptyState>
            : <EmptyState title={s.emptyTitle} icon={<FileText />}>{s.emptyHint}</EmptyState>}
        </div>
      )}

      {rows.length > 0 && (
        <>
          {/* wide screens: a table */}
          <div className={clsx('card hidden overflow-x-auto md:block', list.isPlaceholderData && 'opacity-60')}>
            <table className="w-full min-w-[820px] text-left text-[13.5px]">
              <thead>
                <tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted">
                  <th className="px-4 py-2.5">{s.colType}</th><th className="px-4 py-2.5">{s.colNumber}</th><th className="px-4 py-2.5">{s.colBuyer}</th>
                  <th className="px-4 py-2.5">{s.colMade}</th><th className="px-4 py-2.5 text-right">{s.colSize}</th><th className="px-4 py-2.5"><span className="sr-only">{s.colActions}</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {rows.map((d) => (
                  <tr key={d.id} className="align-middle hover:bg-surface-hover">
                    <td className="px-4 py-2.5 text-ink-secondary">{s.kind[d.kind] ?? d.kind}</td>
                    <td className="px-4 py-2.5">{numberCell(d)}</td>
                    <td className="px-4 py-2.5 text-ink-secondary">{d.buyer_name || '—'}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-ink-secondary">{dateTime(d.made_at)}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums text-ink-secondary">{kb(d.bytes)}</td>
                    <td className="px-4 py-2.5">{actions(d, "justify-end")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* phones: one card per document */}
          <ul className={clsx('grid gap-3 md:hidden', list.isPlaceholderData && 'opacity-60')}>
            {rows.map((d) => (
              <li key={d.id} className="card p-4">
                <div className="text-[12.5px] font-bold text-ink-muted">{s.kind[d.kind] ?? d.kind}</div>
                <div className="mt-0.5 text-base">{numberCell(d)}</div>
                <div className="break-words text-[15px] text-ink">{d.buyer_name || '—'}</div>
                <div className="mt-1 break-words text-sm text-ink-muted">{dateTime(d.made_at)} · {kb(d.bytes)}</div>
                {actions(d, "mt-3 [&>*]:flex-1")}
              </li>
            ))}
          </ul>

          <nav aria-label={s.pager} className="flex flex-wrap items-center justify-center gap-2">
            <Button variant="secondary" disabled={offset === 0 || list.isFetching} onClick={() => setOffset(Math.max(0, offset - PAGE))}>{s.prev}</Button>
            <p className="px-2 text-sm text-ink-muted" aria-live="polite">{s.showing(offset + 1, offset + rows.length, total)}</p>
            <Button variant="secondary" disabled={offset + rows.length >= total || list.isFetching} onClick={() => setOffset(offset + PAGE)}>{s.next}</Button>
          </nav>
        </>
      )}

      {/* the PDF itself, inside the CRM */}
      <Sheet huge open={viewing !== null} onClose={() => setViewing(null)} title={viewing ? `${s.kind[viewing.kind] ?? viewing.kind} ${label(viewing)}` : ''}
        footer={viewing ? <div className="flex justify-end"><Button onClick={() => download(viewing)}><Download className="h-4 w-4" aria-hidden />{s.download}</Button></div> : undefined}>
        {viewing && <PdfViewer path={`/documents/${viewing.id}/pdf`} title={label(viewing)} />}
      </Sheet>
    </div>
  );
}
