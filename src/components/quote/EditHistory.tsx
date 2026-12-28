/**
 * Edit history of a quotation for the Quote detail screen (pages/QuoteDetail.tsx), in the PI deal page's style (owner, 28 Dec 2026).
 * Owner, 23 Dec 2026: an issued quote is edited in place (same number, nothing printed to mark it) and every earlier version is kept:
 * "Original — issued <date time> by <name>", then "Edit 1 — <date time> by <name>" with what that edit changed (`changes`, from the API).
 * Newest first; an open edit that is not saved yet is at the top. Each version has View (shows its lines and preview on the page) and,
 * when issued, Print / PDF (the print preview of that version). Display only: no API calls.
 */
import { Eye, Printer } from 'lucide-react';
import type { Revision } from '@/lib/types';
import { dateTime, moneyShort } from '@/lib/format';
import { Button, Card } from '@/components/ui';
import { revisions as rv } from '@/strings/revisions';
import { t } from '@/strings';

/**
 * @param props.revisions - QuoteDetail.revisions, in revision order.
 * @param props.selected - the revision number shown on the page.
 * @param props.current - QuoteDetail.current_revision (the version the quote is at), marked "Current".
 * @param props.onSelect - View: show that version.
 * @param props.onPrint - Print / PDF of an issued version; absent hides the button.
 */
export function EditHistory({ revisions, selected, current, onSelect, onPrint }:
  { revisions: Revision[]; selected: number; current: number | null; onSelect: (rev: number) => void; onPrint?: (rev: number) => void }) {
  const d = t.quoteDetail;
  // edits are counted over the issued versions in order (the first issued one is the original)
  let issuedSeen = 0;
  const rows = revisions.map((r) => {
    const n = issuedSeen;
    if (r.state === 'issued') issuedSeen += 1;
    const title = r.state === 'draft'
      ? rv.openEdit(Math.max(n, 1))
      : n === 0
        ? rv.historyOriginal(r.issued_at ? dateTime(r.issued_at) : '', r.issued_by_name)
        : rv.historyEdit(n, r.issued_at ? dateTime(r.issued_at) : '', r.issued_by_name);
    return { r, n, title };
  }).reverse();
  return (
    <Card className="p-4 md:px-5 md:py-[18px]">
      <h2 className="mb-2 text-base font-bold text-ink">{rv.historyTitle}</h2>
      <ol className="divide-y divide-line-soft">{rows.map(({ r, n, title }) => {
        const on = r.revision === selected;
        return (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[13.5px]">
            <div className="min-w-0">
              <div className="break-words font-bold text-ink">{title}{r.state === 'issued' && r.revision === current ? ` · ${rv.current}` : ''}</div>
              <div className="mt-0.5 text-xs text-ink-muted">{[r.number, r.lines.length ? moneyShort(r.grand_total, r.currency) : null].filter(Boolean).join(' · ')}{r.show_total === false ? ` (${d.highestOption.toLowerCase()})` : ''}</div>
              {r.state === 'issued' && n > 0 && (r.changes?.length
                ? <ul className="mt-1 list-disc pl-5 text-xs text-ink-secondary">{r.changes.map((c, k) => <li key={k}>{c}</li>)}</ul>
                : <p className="mt-1 text-xs text-ink-muted">{rv.noChanges}</p>)}
            </div>
            <div className="flex gap-2">
              <Button variant={on ? 'primary' : 'secondary'} aria-pressed={on} onClick={() => onSelect(r.revision)}><Eye className="h-4 w-4" aria-hidden />{on ? d.viewing : d.viewVersion}</Button>
              {onPrint && r.state === 'issued' && <Button variant="secondary" onClick={() => onPrint(r.revision)}><Printer className="h-4 w-4" aria-hidden />{rv.printRevision}</Button>}
            </div>
          </li>
        );
      })}</ol>
    </Card>
  );
}
