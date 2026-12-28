/**
 * Activity timeline (calls, messages, notes and automatic status-change entries) for one quote, in the PI deal page's style (owner,
 * 28 Dec 2026): a card with a paprika circle per entry. Used by pages/QuoteDetail.tsx; the data comes from GET /quotes/:id
 * (`activities`, key ['quote', id]) and entries are added through LogActivitySheet (POST /quotes/:id/activities). Read-only display;
 * the audit trail of issues and status changes is written by the API, not by the browser.
 */
import { dateTime } from '@/lib/format';
import type { Activity } from '@/lib/types';
import { Button, Card } from '@/components/ui';
import { t } from '@/strings';
import { ACTIVITY_ICON } from './shared';

/**
 * @param props.activities - newest first, as the API sends them.
 * @param props.onLog - opens Log activity; absent hides the button.
 */
export function ActivityTimeline({ activities, onLog }: { activities: Activity[]; onLog?: () => void }) {
  const d = t.quoteDetail;
  return (
    <Card className="p-4 md:px-5 md:py-[18px]">
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <h2 className="text-base font-bold text-ink">{d.activityTitle}</h2>
        {onLog && <Button variant="secondary" onClick={onLog}>{d.logButton}</Button>}
      </div>
      {activities.length === 0 ? <p className="text-sm text-ink-muted">{d.activityEmpty}</p> : (
        <ol className="space-y-1">{activities.map((a) => (
          <li key={a.id} className="flex items-start gap-2.5 py-1.5">
            <span className="mt-0.5 grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full bg-paprika text-onpaprika [&>svg]:h-3 [&>svg]:w-3" aria-hidden>{ACTIVITY_ICON[a.kind]}</span>
            <div className="min-w-0 text-[13.5px]">
              <div className="font-bold text-ink">{t.common.activityKind[a.kind]}</div>
              <p className="whitespace-pre-line break-words text-ink">{a.body}</p>
              <div className="mt-0.5 text-xs text-ink-muted">{dateTime(a.happened_at)}{a.user_name ? ` · ${d.by(a.user_name)}` : ''}</div>
            </div>
          </li>
        ))}</ol>
      )}
    </Card>
  );
}
