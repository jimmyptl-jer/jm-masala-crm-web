/**
 * Settings › Letterhead (admin only). Two separate parts:
 * 1. The letterhead picture behind every printed document (quotation, PI, tax invoice, delivery challan, receipt, statement). An
 *    administrator uploads the colour picture and, if wanted, the black-and-white one; the CRM keeps them in its own database
 *    (GET /settings/letterhead, PUT / DELETE /settings/letterhead/:variant). "Letterhead in use" shows both with Upload / Replace / Remove,
 *    then the print area, the documents that use it and the change log. Without an upload, or in sample-data mode, documents use the
 *    built-in letterhead. Google Drive is not used (owner, 22 Dec 2026).
 * 2. The company stamp and authorised signature, printed on the Proforma Invoice only (letterhead/StampSignature, 23 Dec 2026).
 * 3. Printing on pre-printed paper: the margins of the blank area of the business's own letterhead paper (letterhead/PrePrintedMargins).
 * Screens never show the letterhead itself except these thumbnails (owner's UI rules: the printed document is separate).
 */
import { ErrorState, LoadingState } from '@/components/ui';
import type { Settings } from '@/lib/types';
import { t } from '@/strings';
import { LetterheadChanges, PrintArea, UsedBy } from './letterhead/LetterheadFacts';
import { LetterheadPictures } from './letterhead/LetterheadInUse';
import { PrePrintedMargins } from './letterhead/PrePrintedMargins';
import { StampSignature } from './letterhead/StampSignature';
import { letterheadLive, useLetterhead } from './letterhead/useLetterhead';

const s = t.letterhead;
const src = s.source;

/** The pictures: loading, error with Retry, or the two cards. */
function UploadedLetterhead() {
  const q = useLetterhead();
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-secondary">{src.intro}</p>
      {q.isLoading ? <LoadingState />
        : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        : q.data ? <LetterheadPictures info={q.data} />
        : null}
    </div>
  );
}

export function LetterheadPanel({ settings }: { settings: Settings }) {
  const live = letterheadLive();
  return (
    <div className="space-y-6">
      {live ? <UploadedLetterhead /> : <p className="rounded-lg bg-surface-muted p-3 text-sm text-ink-secondary">{src.sampleMode}</p>}
      <div className="grid gap-5 lg:grid-cols-2">
        <PrintArea />
        <UsedBy />
      </div>
      {live && <LetterheadChanges />}
      <StampSignature />
      <section aria-labelledby="lh-paper" className="border-t border-line-soft pt-5">
        <h3 id="lh-paper" className="mb-2 text-base font-bold text-ink">{s.paperTitle}</h3>
        <PrePrintedMargins settings={settings} />
      </section>
    </div>
  );
}
