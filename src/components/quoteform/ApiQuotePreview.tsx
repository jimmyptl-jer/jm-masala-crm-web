/**
 * The quotation as the API made it: the finished page in the JM Masala letterhead format and, on the second tab, the e-mail that Send will
 * deliver (to, subject, message). Pure display: the page, the figures and the e-mail text all come from the API (QuoteDetail.document),
 * nothing is built or calculated here, and cost and margin are never part of it.
 * Since 28 Dec 2026 the page tab shows the REAL PDF (components/PdfViewer.tsx: GET /quotes/:id/revisions/:rev/preview-pdf, the draft made
 * into a PDF now and marked DRAFT, or an issued revision's stored file), so the preview is exactly the file that is sent. It is fetched again
 * whenever the saved page changes (the reload key is a hash of `doc.html`, which every save returns). With no quote id yet, when the route is
 * not allowed, or when no PDF can be had (sample data, the server could not make it), the page is shown in a frame (scaled to fit) as before.
 * The frame is sandboxed without scripts; `allow-same-origin` is only there so its height can be measured. Used by pages/QuoteForm.tsx.
 */
import clsx from 'clsx';
import { useEffect, useRef, useState } from 'react';
import { PdfViewer } from '@/components/PdfViewer';
import { hasRoute } from '@/lib/config';
import type { DocumentPreview } from '@/lib/types';
import { t } from '@/strings';

const s = t.quoteForm;
/** The page is a fixed A4 width of 794 px; it is scaled down to fit narrower spaces. */
const PAGE_WIDTH = 794;

/** A short hash of the page (djb2 and its length), so the PDF is fetched again whenever the saved page changes. */
function pageKey(html: string): string {
  let h = 5381;
  for (let i = 0; i < html.length; i += 1) h = ((h << 5) + h + html.charCodeAt(i)) | 0;
  return `${html.length}-${(h >>> 0).toString(36)}`;
}

/** The page HTML in a frame, scaled to the width of its container (the preview before the PDF, and its fallback). */
function PageFrame({ doc }: { doc: DocumentPreview }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(PAGE_WIDTH);
  const [height, setHeight] = useState(1123);

  // fit the page to the width of its container
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const fit = () => setWidth(el.clientWidth || PAGE_WIDTH);
    fit();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scale = Math.min(1, width / PAGE_WIDTH);
  return (
    <>
      <div ref={box} className="overflow-hidden rounded-lg border border-line bg-white shadow-card" style={{ height: height * scale }}>
        <iframe
          title={s.apiPreviewFrame}
          srcDoc={doc.html}
          sandbox="allow-same-origin"
          scrolling="no"
          style={{ width: PAGE_WIDTH, height, border: 0, transform: `scale(${scale})`, transformOrigin: 'top left' }}
          onLoad={(e) => { const d = e.currentTarget.contentDocument; if (d) setHeight(Math.max(1123, d.documentElement.scrollHeight)); }}
        />
      </div>
      <p className="text-xs text-ink-muted">{s.apiPreviewHint}</p>
    </>
  );
}

/**
 * @param props.doc — the page and e-mail from the API's save answer. @param props.quoteId — the saved quote (null before the first save);
 *   with it the page tab shows the real PDF of revision `doc.revision`.
 */
export function ApiQuotePreview({ doc, quoteId }: { doc: DocumentPreview; quoteId?: string | null }) {
  const [tab, setTab] = useState<'doc' | 'email'>('doc');
  const pdfPath = quoteId ? `/quotes/${quoteId}/revisions/${doc.revision}/preview-pdf` : null;
  const showPdf = !!pdfPath && hasRoute('GET', pdfPath);
  const tabCls = (on: boolean) => clsx('tap rounded-md px-4 text-sm font-bold', on ? 'bg-ink text-white' : 'text-ink-secondary hover:bg-surface-hover');

  return (
    <div className="space-y-3">
      <div role="tablist" className="inline-flex rounded-lg border border-line bg-surface p-0.5">
        <button type="button" role="tab" aria-selected={tab === 'doc'} onClick={() => setTab('doc')} className={tabCls(tab === 'doc')}>{s.apiPreviewTabDoc}</button>
        <button type="button" role="tab" aria-selected={tab === 'email'} onClick={() => setTab('email')} className={tabCls(tab === 'email')}>{s.apiPreviewTabEmail}</button>
      </div>

      {tab === 'doc' && showPdf && pdfPath ? (
        <PdfViewer path={pdfPath} title={s.apiPreviewFrame} reloadKey={pageKey(doc.html)} fallback={<PageFrame doc={doc} />}
          note={<p className="text-xs text-ink-muted">{s.apiPreviewPdfHint}</p>} />
      ) : tab === 'doc' ? (
        <PageFrame doc={doc} />
      ) : (
        <div className="space-y-3 rounded-lg border border-line bg-surface p-4">
          {doc.email.to ? (
            <dl className="grid grid-cols-[5rem_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="font-bold text-ink-muted">{s.emailTo}</dt><dd className="break-all text-ink">{doc.email.to}</dd>
              <dt className="font-bold text-ink-muted">{s.emailSubject}</dt><dd className="text-ink">{doc.email.subject}</dd>
            </dl>
          ) : (
            <p role="alert" className="rounded-lg bg-warning-bg px-3 py-2 text-sm text-warning-ink">{s.emailNoAddress}</p>
          )}
          <pre aria-label={s.emailBody} className="whitespace-pre-wrap break-words rounded-lg bg-surface-muted p-3 font-sans text-sm leading-relaxed text-ink">{doc.email.text}</pre>
        </div>
      )}
    </div>
  );
}
