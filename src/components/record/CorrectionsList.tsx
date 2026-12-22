/**
 * "Corrections" card on the quote and deal pages: every correction of an issued quotation revision or PI made in place (same number),
 * newest first, as the API lists them: when, who, the reason and the total before and after (API figures, shown as they are). Hidden when
 * there are none.
 */
import { Card } from '@/components/ui';
import { dateTime, moneyShort } from '@/lib/format';
import type { DocCorrection } from '@/lib/types';
import { corrections as cs } from '@/strings/corrections';

export function CorrectionsList({ list }: { list?: DocCorrection[] }) {
  if (!list || list.length === 0) return null;
  return (
    <Card className="p-4 md:px-5 md:py-[18px]">
      <h2 className="mb-2 text-base font-bold text-ink">{cs.historyTitle}</h2>
      <ol className="divide-y divide-line-soft">
        {list.map((c) => (
          <li key={c.id} className="py-2 text-[13.5px]">
            <div className="break-words font-bold text-ink">{c.number ?? ''}: {c.reason}</div>
            <div className="mt-0.5 text-xs text-ink-muted">{cs.historyRow(c.by_name, dateTime(c.at))} · {cs.totalChange(moneyShort(c.total_before, c.currency), moneyShort(c.total_after, c.currency))}</div>
          </li>
        ))}
      </ol>
    </Card>
  );
}
