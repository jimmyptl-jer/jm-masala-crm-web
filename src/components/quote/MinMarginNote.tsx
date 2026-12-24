/**
 * The minimum-margin warning for administrators (24 Dec 2026): GET /profitability/margin-check?quote_id= compares the quote's saved margin
 * (its newest revision, the open draft included) with Settings `accounting.min_margin_pct` (Accounting › Profitability settings) and
 * says when it is below. Shows nothing unless the API answers `below: true`, and nothing for other roles (hasRoute checks the role). The
 * text is the API's own message; the web does no maths. Used by pages/QuoteDetail.tsx and, for a saved draft, the quote form's summary
 * panel (`version` changes after each save so the check is asked again).
 */
import clsx from 'clsx';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { hasRoute } from '@/lib/config';
import { profitability as p } from '@/strings/profitability';

interface MarginCheck { min_margin_pct: string | null; margin_pct: string | null; below: boolean; message: string | null }

export function MinMarginNote({ quoteId, version = 0, className }: { quoteId: string; version?: number; className?: string }) {
  const live = hasRoute('GET', '/profitability/margin-check');
  const q = useQuery({
    queryKey: ['quote', quoteId, 'margin-check', version],
    queryFn: () => api.get<MarginCheck>(`/profitability/margin-check?quote_id=${encodeURIComponent(quoteId)}`),
    enabled: live, retry: false,
  });
  if (!live || !q.data?.below || !q.data.message) return null;
  return (
    <p role="status" className={clsx('rounded-lg border border-warning bg-warning-bg px-3 py-2 text-sm text-warning-ink', className)}>
      <span className="font-bold">{p.marginBelowTitle}.</span> {q.data.message}
    </p>
  );
}
