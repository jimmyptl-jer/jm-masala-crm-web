/**
 * Read-only "Corrections (before 23 Dec 2026)" card on the quote and deal pages: corrections of an issued quotation revision or PI made in
 * place between 22 and 23 Dec 2026, newest first, as the API lists them (when, who, the reason, the total before and after, API figures).
 * No new corrections are made (owner, 23 Dec 2026: revisions only). Hidden when there are none.
 */
import { Card } from '@/components/ui';
import { dateTime, moneyShort } from '@/lib/format';
import type { DocCorrection } from '@/lib/types';
import { revisions as rv } from '@/strings/revisions';

export function CorrectionsList({ list }: { list?: DocCorrection[] }) {
  if (!list || list.length === 0) return null;
  return (
    <Card className="p-4 md:px-5 md:py-[18px]">
      <h2 className="mb-2 text-base font-bold text-ink">{rv.correctionsTitle}</h2>
      <ol className="divide-y divide-line-soft">
        {list.map((c) => (
          <li key={c.id} className="py-2 text-[13.5px]">
            <div className="break-words font-bold text-ink">{c.number ?? ''}: {c.reason}</div>
            <div className="mt-0.5 text-xs text-ink-muted">{rv.correctionRow(c.by_name, dateTime(c.at))} · {rv.totalChange(moneyShort(c.total_before, c.currency), moneyShort(c.total_after, c.currency))}</div>
          </li>
        ))}
      </ol>
    </Card>
  );
}
