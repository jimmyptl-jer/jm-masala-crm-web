/**
 * The "Viewed" marker of a quotation (23 Dec 2026): whether the buyer opened the signed PDF link, when first, and how often. The API counts
 * the opens (jm-masala-crm-api link-views.service.ts: link previews, prefetches and the CRM's own opens are left out) and sends
 * `views` { first_at, last_at, count } on GET /quotes rows and on GET /quotes/:id (per revision and for the current one). Pure display.
 *   ViewedLine  the quote page: "Viewed 2 hours ago (3 times)", or "Not opened by the buyer yet" for an issued revision.
 *   ViewedEye   a list row: a small eye with the same words as its label; nothing when never opened.
 */
import { Eye } from 'lucide-react';
import { relativeTime } from '@/lib/dealExtras';
import { dateTime } from '@/lib/format';
import type { LinkViews } from '@/lib/types';
import { dealExtras as s } from '@/strings/dealExtras';

/** @param props.views — the revision's views (null = never opened). @param props.issued — only an issued revision has a link to open. */
export function ViewedLine({ views, issued }: { views: LinkViews | null | undefined; issued: boolean }) {
  if (!issued) return null;
  if (!views) return <p className="text-sm text-ink-muted" title={s.viewedHint}>{s.notViewed}</p>;
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm" title={s.viewedHint}>
      <span className="inline-flex items-center gap-1.5 font-bold text-success-ink"><Eye className="h-4 w-4" aria-hidden />{s.viewed(relativeTime(views.first_at), views.count)}</span>
      {views.count > 1 && <span className="text-ink-muted">{s.viewedLast(dateTime(views.last_at))}</span>}
    </p>
  );
}

/** @param props.views — the current revision's views from the list row; nothing is shown when never opened. */
export function ViewedEye({ views }: { views: LinkViews | null | undefined }) {
  if (!views) return null;
  const label = s.viewedAria(relativeTime(views.first_at), views.count);
  return <span role="img" aria-label={label} title={label} className="inline-flex shrink-0 items-center text-success-ink"><Eye className="h-4 w-4" aria-hidden /></span>;
}
