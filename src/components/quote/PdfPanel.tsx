/**
 * PDF panel for one revision (inline preview / open button), used by pages/QuoteDetail.tsx.
 *
 * API: GET /quotes/:id/revisions/:rev/pdf?json=1 (signed link, key ['pdf', quoteId, rev]). No PDF is stored: the API renders it
 * from the issued revision's frozen data each time the link is opened (22 Dec 2026), so there is nothing to retry. Composes
 * ExternalButton, the shared usePdf / useMediaQuery hooks and the ui kit.
 */
import { ExternalLink } from 'lucide-react';
import type { Revision } from '@/lib/types';
import { Card, ErrorNote, Spinner } from '@/components/ui';
import { t } from '@/strings';
import { ExternalButton, useMediaQuery, usePdf } from './shared';

/**
 * PDF area under the selected revision on the Quote detail screen.
 *
 * What the user sees depends on the revision:
 *  - Draft revision: a short note that the PDF exists once the quote is issued.
 *  - Issued: a "PDF" card. On wide screens (>= 768px) an inline preview (iframe, 75% of the window
 *    height) of the signed link; on phones an "Open PDF" button that opens it in a new tab.
 * Actions -> API:
 *  - Loading the card fetches the signed link: GET /quotes/:id/revisions/:rev/pdf?json=1 (key
 *    ['pdf', quoteId, rev], cached 10 minutes; the link itself is valid 30 days). A PDF that fails to render
 *    shows the iframe's error; the link can simply be opened again.
 * @param props.quoteId - id of the quote.
 * @param props.revision - the revision being shown (uses `state`, `revision`, `number`).
 * Local state: none besides react-query results; `wide` comes from a media query.
 */
export function PdfPanel({ quoteId, revision }: { quoteId: string; revision: Revision }) {
  const d = t.quoteDetail;
  // iframe previews are poor on phones (and often blocked), so small screens get a button instead
  const wide = useMediaQuery('(min-width: 768px)');
  const issued = revision.state === 'issued';
  // fetch the signed link only when the revision is issued
  const link = usePdf(quoteId, revision.revision, issued);

  // draft revision: nothing to show yet
  if (!issued) return <p className="text-sm text-ink-muted">{d.pdfDraftHint}</p>;

  return (
    <Card className="p-4">
      <h3 className="mb-3 text-[17px] font-bold leading-6 text-ink">{d.pdfTitle}</h3>
      {link.isLoading && <Spinner label={d.pdfLoading} />}
      {link.isError && <ErrorNote error={link.error} onRetry={() => void link.refetch()} />}
      {link.data && (
        wide ? (
          <iframe src={link.data.url} title={d.pdfFrameTitle(revision.number ?? '')} className="h-[75vh] w-full rounded-lg border border-cream-200 bg-white" />
        ) : (
          // rel without noreferrer: the API sees the CRM as the Referer and does not count this open as the buyer's ("Viewed")
          <ExternalButton variant="primary" className="w-full" href={link.data.url} target="_blank" rel="noopener">
            <ExternalLink className="h-4 w-4" aria-hidden />{d.pdfOpen}
          </ExternalButton>
        )
      )}
    </Card>
  );
}
