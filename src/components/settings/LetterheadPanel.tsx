/**
 * Settings › Letterhead (admin only). Two separate parts:
 * 1. The letterhead picture behind every printed document (quotation, PI, tax invoice, delivery challan, receipt, statement). The CRM
 *    takes it from Google Drive (GET /settings/letterhead-source): "Letterhead in use" thumbnails, the Drive files with Open in Drive,
 *    Replace letterhead (pick from the Drive folder or paste a link; PUT /settings/letterhead-source), the print area, the documents that
 *    use it and the change log. Without a choice, or in sample-data mode, documents use the built-in letterhead.
 * 2. Printing on pre-printed paper: the margins of the blank area of the business's own letterhead paper (letterhead/PrePrintedMargins).
 * Screens never show the letterhead itself except these thumbnails (owner's UI rules: the printed document is separate).
 */
import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { Button, ErrorState, LoadingState } from '@/components/ui';
import { date } from '@/lib/format';
import type { Settings } from '@/lib/types';
import { t } from '@/strings';
import { LetterheadChanges, PrintArea, UsedBy } from './letterhead/LetterheadFacts';
import { driveHome, LetterheadFiles, LetterheadThumbs, openInDrive } from './letterhead/LetterheadInUse';
import { PrePrintedMargins } from './letterhead/PrePrintedMargins';
import { ReplaceLetterheadSheet } from './letterhead/ReplaceLetterheadSheet';
import { letterheadLive, useLetterheadSource } from './letterhead/useLetterhead';

const s = t.letterhead;
const src = s.source;

/** The Drive part: loading, error with Retry, or the thumbnails, files and the Replace sheet. */
function DriveLetterhead() {
  const q = useLetterheadSource();
  const [replacing, setReplacing] = useState(false);
  const home = driveHome(q.data);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="min-w-0 flex-[1_1_16rem] text-sm text-ink-secondary">{src.intro}</p>
        <div className="flex flex-wrap justify-end gap-2">
          {home && <Button variant="secondary" onClick={() => openInDrive(home)}><ExternalLink className="h-4 w-4" aria-hidden />{src.openDrive}</Button>}
          <Button onClick={() => setReplacing(true)} disabled={!q.data}>{src.replace}</Button>
        </div>
      </div>
      {q.isLoading ? <LoadingState />
        : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        : q.data ? (
          <>
            {!q.data.drive_configured && <p className="rounded-lg bg-warning-bg p-3 text-sm text-warning-ink">{src.noDrive}</p>}
            <div className="grid gap-5 lg:grid-cols-2">
              <LetterheadThumbs info={q.data} />
              <LetterheadFiles info={q.data} />
            </div>
            {q.data.updated_at && (
              <p className="text-xs text-ink-muted">{src.lastChange(date(q.data.updated_at), q.data.updated_by_name)}</p>
            )}
            <ReplaceLetterheadSheet open={replacing} onClose={() => setReplacing(false)} info={q.data} />
          </>
        ) : null}
    </div>
  );
}

export function LetterheadPanel({ settings }: { settings: Settings }) {
  const live = letterheadLive();
  return (
    <div className="space-y-6">
      {live ? <DriveLetterhead /> : <p className="rounded-lg bg-surface-muted p-3 text-sm text-ink-secondary">{src.sampleMode}</p>}
      <div className="grid gap-5 lg:grid-cols-2">
        <PrintArea />
        <UsedBy />
      </div>
      {live && <LetterheadChanges />}
      <section aria-labelledby="lh-paper" className="border-t border-line-soft pt-5">
        <h3 id="lh-paper" className="mb-2 text-base font-bold text-ink">{s.paperTitle}</h3>
        <PrePrintedMargins settings={settings} />
      </section>
    </div>
  );
}
