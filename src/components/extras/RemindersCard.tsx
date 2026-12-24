/**
 * The team's reminders (23 Dec 2026), on the Today and Follow-ups screens: quotations lapsing within 6 hours or lapsed in the last 24 hours
 * without a decision, PIs lapsing within a day or lapsed without an advance, payments owed more than 15 days after dispatch, and stages of a
 * PI's saved payment schedule due within 2 days or overdue (24 Dec 2026). Each row
 * links to the quotation or the deal. The API works the list out (jm-masala-crm-api reminder.service.ts) and sends nothing to anyone;
 * accounts gets PIs and payments only. Hidden in sample-data mode and for a role that cannot call the route.
 * API: GET /reminders (key ['dashboard', 'reminders'], so the screens' usual dashboard refresh also refreshes it).
 */
import { useQuery } from '@tanstack/react-query';
import { BellRing, ChevronRight, Eye } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, ErrorNote, Spinner, StatusChip, type StatusTone } from '@/components/ui';
import { api } from '@/lib/api';
import { hoursPhrase, liveRoute, type Reminders } from '@/lib/dealExtras';
import { date, moneyShort } from '@/lib/format';
import { dealExtras as s } from '@/strings/dealExtras';

interface Row { key: string; tone: StatusTone; label: string; title: string; buyer: string; detail: string; link: string; viewed?: boolean }

/** Flattens the API's groups into rows, most urgent first: lapsed quotes, lapsing quotes, lapsed PIs, lapsing PIs, overdue payments. */
function rowsOf(r: Reminders): Row[] {
  return [
    ...r.quotes.expired.map((q) => ({ key: `q${q.quote_id}`, tone: 'overdue' as const, label: s.quoteExpired, title: q.number, buyer: q.buyer_name, detail: `${s.lapsed(hoursPhrase(q.hours_left))} · ${moneyShort(q.grand_total, q.currency)}`, link: q.link, viewed: !!q.viewed_at })),
    ...r.quotes.expiring.map((q) => ({ key: `q${q.quote_id}`, tone: 'waiting' as const, label: s.quoteExpiring, title: q.number, buyer: q.buyer_name, detail: `${s.lapses(hoursPhrase(q.hours_left))} · ${moneyShort(q.grand_total, q.currency)}`, link: q.link, viewed: !!q.viewed_at })),
    ...r.pis.expired.map((p) => ({ key: `p${p.order_id}`, tone: 'overdue' as const, label: s.piExpired, title: p.pi_no ?? p.order_no, buyer: p.buyer_name, detail: `${s.lapsed(date(p.valid_until))} · ${moneyShort(p.grand_total, p.currency)}`, link: p.link })),
    ...r.pis.expiring.map((p) => ({ key: `p${p.order_id}`, tone: 'waiting' as const, label: s.piExpiring, title: p.pi_no ?? p.order_no, buyer: p.buyer_name, detail: `${s.lapses(hoursPhrase(p.hours_left))} · ${moneyShort(p.grand_total, p.currency)}`, link: p.link })),
    ...r.payments.overdue.map((p) => ({ key: `m${p.order_id}`, tone: 'overdue' as const, label: s.paymentOverdue, title: p.pi_no ?? p.order_no, buyer: p.buyer_name, detail: `${s.overdueDays(p.days_overdue, date(p.dispatched_on))} · ${s.balance(moneyShort(p.balance, p.currency))}`, link: p.link })),
    // payment-schedule stages of a saved PI schedule (24 Dec 2026): overdue first (the API sorts by due date), then due within 2 days
    ...(r.payments.stages ?? []).map((p, i) => ({ key: `s${p.order_id}-${i}`, tone: p.kind === 'stage_overdue' ? 'overdue' as const : 'waiting' as const, label: p.kind === 'stage_overdue' ? s.stageOverdue : s.stageDue, title: p.pi_no ?? p.order_no, buyer: p.buyer_name, detail: s.stageDetail(p.stage, date(p.due_on), moneyShort(p.outstanding, p.currency)), link: p.link })),
  ];
}

/** @param props.hideWhenEmpty — show nothing at all when there is nothing to remind (the Follow-ups screen); otherwise an "all clear" line. */
export function RemindersCard({ hideWhenEmpty = false }: { hideWhenEmpty?: boolean }) {
  const allowed = liveRoute('GET', '/reminders');
  const q = useQuery({ queryKey: ['dashboard', 'reminders'], queryFn: () => api.get<Reminders>('/reminders'), enabled: allowed, refetchInterval: 5 * 60_000 });
  if (!allowed) return null;
  if (hideWhenEmpty && q.data && q.data.count === 0) return null;
  const rows = q.data ? rowsOf(q.data) : [];
  return (
    <Card className="p-4 md:px-5 md:py-[18px]">
      <h2 className="mb-1 flex items-center gap-2 text-base font-bold text-ink"><BellRing className="h-4 w-4" aria-hidden />{s.remindersTitle}{q.data && q.data.count > 0 && <span className="rounded-full bg-danger-bg px-2 text-xs font-bold text-danger-ink">{q.data.count}</span>}</h2>
      {q.data && <p className="mb-2 text-xs text-ink-muted">{s.remindersHint(q.data.rules.quote_soon_hours, q.data.rules.payment_overdue_days)}</p>}
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : rows.length === 0 ? (
        <p className="text-sm text-ink-muted">{s.remindersEmpty}</p>
      ) : (
        <ul className="divide-y divide-line-soft">
          {rows.map((r) => (
            <li key={`${r.label}-${r.key}`}>
              <Link to={r.link} aria-label={s.openReminderAria(r.title, r.buyer)} className="tap flex items-center gap-3 rounded-lg py-2 hover:bg-surface-hover">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusChip tone={r.tone}>{r.label}</StatusChip>
                    <span className="text-sm font-bold text-ink">{r.title}</span>
                    {r.viewed && <span className="inline-flex items-center gap-1 text-xs font-bold text-success-ink"><Eye className="h-3.5 w-3.5" aria-hidden />{s.viewedChip}</span>}
                  </div>
                  <div className="mt-0.5 break-words text-sm text-ink">{r.buyer}</div>
                  <div className="text-xs text-ink-muted">{r.detail}</div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
