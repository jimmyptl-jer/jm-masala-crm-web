/**
 * Edit history of a quotation for the Quote detail screen (pages/QuoteDetail.tsx). Display only.
 * Owner, 23 Dec 2026: an issued quote is edited in place (same number, nothing printed to mark it) and every earlier version is kept:
 * "Original — issued <date time> by <name>", then "Edit 1 — <date time> by <name>" with what that edit changed (`changes`, from the API).
 * An open edit that is not saved yet is listed last. Tapping an entry shows that version's page and PDF below (QuoteDetail).
 */
import clsx from 'clsx';
import type { Revision } from '@/lib/types';
import { dateTime } from '@/lib/format';
import { revisions as rv } from '@/strings/revisions';

/**
 * @param props.revisions - `quote.revisions` (all revisions, oldest first).
 * @param props.selected - revision number currently shown.
 * @param props.onSelect - called with the revision number when an entry is tapped (QuoteDetail stores it).
 * No local state, no API calls. QuoteDetail renders it only when there is more than one revision.
 */
export function EditHistory({ revisions, selected, onSelect }: { revisions: Revision[]; selected: number; onSelect: (rev: number) => void }) {
  // edits are counted over the issued versions in order (the first issued one is the original)
  let issuedSeen = 0;
  return (
    <section aria-label={rv.historyTitle} className="space-y-2">
      <h2 className="text-base font-bold text-ink">{rv.historyTitle}</h2>
      <ol role="tablist" aria-label={rv.historyTitle} className="space-y-2">
        {revisions.map((r) => {
          const on = r.revision === selected;
          const n = issuedSeen;
          if (r.state === 'issued') issuedSeen += 1;
          const title = r.state === 'draft'
            ? rv.openEdit(Math.max(n, 1))
            : n === 0
              ? rv.historyOriginal(r.issued_at ? dateTime(r.issued_at) : '', r.issued_by_name)
              : rv.historyEdit(n, r.issued_at ? dateTime(r.issued_at) : '', r.issued_by_name);
          return (
            <li key={r.id}>
              <button
                type="button" role="tab" aria-selected={on} onClick={() => onSelect(r.revision)}
                className={clsx('tap w-full rounded-lg border px-4 py-2 text-left text-base',
                  on ? 'border-forest-900 bg-forest-900 text-white' : 'border-forest-900/25 bg-white text-forest-900 hover:bg-paprika-50')}
              >
                <span className="block font-semibold">{title}</span>
                {r.state === 'issued' && n > 0 && (
                  r.changes && r.changes.length > 0
                    ? <ul className={clsx('mt-1 list-disc pl-5 text-sm', on ? 'text-white' : 'text-ink-secondary')}>{r.changes.map((c, i) => <li key={i}>{c}</li>)}</ul>
                    : <span className={clsx('mt-1 block text-sm', on ? 'text-white' : 'text-ink-muted')}>{rv.noChanges}</span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
