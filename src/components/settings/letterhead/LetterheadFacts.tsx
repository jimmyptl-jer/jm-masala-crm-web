/**
 * Settings › Letterhead, the read-only parts: the print area every document keeps (fixed by the owner's UI rules, 22 Dec 2026), the
 * documents that print on the letterhead, and the change log (the `settings.letterhead_source_changed` audit entries).
 * Lists are two-column rows that wrap on a phone, so nothing scrolls sideways at 360 px.
 */
import { ErrorNote, LoadingState } from '@/components/ui';
import { date } from '@/lib/format';
import type { AuditRow } from '@/lib/types';
import { t } from '@/strings';
import { useLetterheadChanges } from './useLetterhead';

const s = t.letterhead.source;

/** A small two-column table as rows: label on the left, value on the right (stacked on a narrow phone). */
function Rows({ id, title, head, rows }: { id: string; title: string; head: [string, string]; rows: readonly (readonly [string, string])[] }) {
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className="mb-1 text-sm font-bold text-ink">{title}</h3>
      <table className="w-full text-left text-[13.5px]">
        <thead className="sr-only"><tr><th scope="col">{head[0]}</th><th scope="col">{head[1]}</th></tr></thead>
        <tbody>
          {rows.map(([a, b]) => (
            <tr key={a} className="flex flex-wrap justify-between gap-x-3 border-b border-line-soft py-2 last:border-0">
              <th scope="row" className="font-normal text-ink-secondary">{a}</th>
              <td className="min-w-0 break-words text-right font-bold text-ink">{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function PrintArea() {
  return <Rows id="lh-area" title={s.areaTitle} head={[s.areaCol, s.valueCol]} rows={s.area} />;
}

export function UsedBy() {
  return <Rows id="lh-used" title={s.usedTitle} head={[s.docCol, s.versionCol]} rows={s.docs.map((d) => [d, s.both] as const)} />;
}

/** What one change did, in words. */
function describe(r: AuditRow): string {
  const f = r.fields as Record<string, string | null | undefined>;
  const parts: string[] = [];
  const side = (key: 'colour' | 'bw', label: string, changed: string) => {
    if ((f[`${key}_from`] ?? null) === (f[`${key}_to`] ?? null)) return;
    parts.push(f[`${key}_to`] ? changed : s.changeBuiltIn(label));
  };
  side('colour', s.colour, s.changeColour);
  side('bw', s.bw, s.changeBw);
  if ((f.folder_from ?? null) !== (f.folder_to ?? null)) parts.push(s.changeFolder);
  return parts.length ? parts.join(' · ') : s.changeNone;
}

export function LetterheadChanges() {
  const q = useLetterheadChanges();
  return (
    <section aria-labelledby="lh-changes">
      <h3 id="lh-changes" className="mb-1 text-sm font-bold text-ink">{s.changesTitle}</h3>
      {q.isLoading ? <LoadingState />
        : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} />
        : !q.data?.data.length ? <p className="py-2 text-sm text-ink-muted">{s.noChanges}</p>
        : (
          <ul className="divide-y divide-line-soft text-[13.5px]">
            {q.data.data.map((r) => (
              <li key={r.id} className="flex flex-wrap gap-x-3 py-2">
                <span className="w-28 shrink-0 text-ink-secondary">{date(r.at)}</span>
                <span className="min-w-0 flex-[1_1_12rem] break-words text-ink">
                  {describe(r)}{r.user_name && <span className="text-ink-muted"> {s.by(r.user_name)}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
