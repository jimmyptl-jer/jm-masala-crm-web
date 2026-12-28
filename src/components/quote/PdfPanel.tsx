/**
 * The Preview card of the Quote detail screen (pages/QuoteDetail.tsx), in the PI deal page's style (owner, 28 Dec 2026): the selected
 * version's REAL PDF, every page, drawn in the CRM (components/PdfViewer.tsx). API: GET /quotes/:id/revisions/:rev/preview-pdf (an issued
 * version is its stored PDF; an open edit is made now from the same page, marked DRAFT, never stored). When no PDF can be had here
 * (sample data, an older API, or the server could not make it) it falls back to the HTML page, GET /quotes/:id/revisions/:rev/document.
 * Opening it here is a signed-in request, so it never counts as the buyer's "Viewed".
 */
import type { Revision } from '@/lib/types';
import { Card } from '@/components/ui';
import { PdfViewer } from '@/components/PdfViewer';
import { ApiScaledPage } from '@/components/orders/ScaledPage';
import { t } from '@/strings';

/**
 * @param props.quoteId - the quote. @param props.revision - the version shown.
 * An issued version never changes, so its PDF is kept for the visit (reloadKey = its id); an open edit is fetched again each time.
 */
export function PdfPanel({ quoteId, revision }: { quoteId: string; revision: Revision }) {
  const d = t.quoteDetail;
  const base = `/quotes/${quoteId}/revisions/${revision.revision}`;
  const title = d.pdfFrameTitle(revision.number ?? '');
  const key = revision.state === 'issued' ? revision.id : undefined;
  return (
    <Card className="space-y-2 p-4 md:p-5">
      <h2 className="text-base font-bold text-ink md:text-[17px]">{d.previewTitle}</h2>
      {revision.state !== 'issued' && <p className="text-sm text-ink-muted">{d.revisionDraftNote}</p>}
      <PdfViewer path={`${base}/preview-pdf`} title={title} reloadKey={key} fallback={<ApiScaledPage path={`${base}/document`} title={title} reloadKey={key} />} />
    </Card>
  );
}
