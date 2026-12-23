/**
 * Follow-ups screen (`/followups`), laid out like the canvas "Follow-ups" board: one list of quotations to chase with tabs
 * Overdue / Today / This week / Later (counts on the tabs), row actions Done (log the contact, which can set the next date)
 * and Move (change the follow-up date), and below it the buyer next actions saved on buyer profiles.
 *
 * API: GET /dashboard (key ['dashboard']: `due` = quotes whose follow-up is today or overdue), GET /quotes?limit=100 (key
 * ['quotes', 'follow-ups']: the later follow-ups of Sent / Negotiating quotes), GET /buyers (buyer location, phone and the
 * buyer next actions). Done opens LogActivitySheet (POST /quotes/:id/activities); Move sends PATCH /quotes/:id/followup and
 * then invalidates the quote caches (useInvalidateQuote). Both are shown only when their route is live (hasRoute).
 * Phones: the table becomes cards with WhatsApp and Call one tap away. Money is the API's figure, formatted only.
 */
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Building2, CalendarClock, CalendarPlus, CheckCircle2, MessageCircle, NotebookPen, Phone } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { LogActivitySheet } from '@/components/quote/LogActivitySheet';
import { FollowupPicker } from '@/components/quote/FollowupPicker';
import { useInvalidateQuote } from '@/components/quote/shared';
import { Chips } from '@/components/today/DeskBits';
import { Button, Chip, EmptyState, ErrorNote, PageHeader, Sheet, Spinner, StatusBadge, errorMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { hasRoute, PROBE_ID } from '@/lib/config';
import { addDays, date, moneyShort, todayIST, waLink } from '@/lib/format';
import { useBuyers } from '@/lib/hooks';
import type { Buyer, Currency, Dashboard, QuoteDisplayStatus, QuoteList, QuoteStatus } from '@/lib/types';
import { t } from '@/strings';
import { RemindersCard } from '@/components/extras/RemindersCard';

const f = t.followups;

type Tab = 'overdue' | 'today' | 'week' | 'later';

/** One quotation to chase, from a dashboard `due` row or a quotes-list row. */
interface Row {
  id: string; number: string | null; status: QuoteStatus; display_status?: QuoteDisplayStatus; next_followup: string; grand_total: string | null; currency: Currency | null;
  buyer_id: string; buyer_name: string; phone: string | null; whatsapp: string | null;
  days_overdue: number; about: string | null; last_body: string | null;
}

/** "Due" cell text: overdue days, "Today" or the date. */
function when(row: Row, today: string) {
  if (row.days_overdue > 0) return <Chip tone="danger">{f.daysOverdue(row.days_overdue)}</Chip>;
  if (row.next_followup === today) return <Chip tone="warning">{f.todayChip}</Chip>;
  return <span className="whitespace-nowrap text-ink-secondary">{date(row.next_followup)}</span>;
}

export default function Followups() {
  const toast = useToast();
  const invalidate = useInvalidateQuote();
  const [tab, setTab] = useState<Tab>('overdue');
  const [logRow, setLogRow] = useState<Row | null>(null);
  const [moveRow, setMoveRow] = useState<Row | null>(null);
  const [moveDate, setMoveDate] = useState('');
  const today = todayIST();
  const weekEnd = addDays(today, 7);
  // routes that may not be live yet (config.ts hasRoute)
  const dashOn = hasRoute('GET', '/dashboard');
  const logOn = hasRoute('POST', `/quotes/${PROBE_ID}/activities`);
  const moveOn = hasRoute('PATCH', `/quotes/${PROBE_ID}/followup`);
  const dashboard = useQuery({ queryKey: ['dashboard'], queryFn: () => api.get<Dashboard>('/dashboard'), enabled: dashOn });
  const quotes = useQuery({ queryKey: ['quotes', 'follow-ups'], queryFn: () => api.get<QuoteList>('/quotes?limit=100') });
  const buyers = useBuyers();
  const buyerById = useMemo(() => new Map<string, Buyer>((buyers.data ?? []).map((b) => [b.id, b])), [buyers.data]);

  // overdue and today come from the dashboard; later dates from the quotes list (Sent / Negotiating only, like the API's rule)
  const rows: Row[] = useMemo(() => {
    const due: Row[] = (dashboard.data?.due ?? []).map((r) => ({
      id: r.id, number: r.number, status: r.status, display_status: r.display_status, next_followup: r.next_followup, grand_total: r.grand_total, currency: r.currency,
      buyer_id: r.buyer_id, buyer_name: r.buyer_name, phone: r.buyer_phone, whatsapp: r.buyer_whatsapp,
      days_overdue: r.days_overdue, about: null, last_body: r.last_body,
    }));
    const later: Row[] = (quotes.data?.data ?? [])
      .filter((q) => (q.status === 'sent' || q.status === 'negotiating') && !!q.next_followup && q.next_followup > today)
      .map((q) => {
        const b = buyerById.get(q.buyer_id);
        return {
          id: q.id, number: q.number, status: q.status, display_status: q.display_status, next_followup: q.next_followup!, grand_total: q.grand_total, currency: q.currency,
          buyer_id: q.buyer_id, buyer_name: q.buyer_name, phone: b?.phone ?? null, whatsapp: b?.whatsapp ?? null,
          days_overdue: 0, about: q.products, last_body: null,
        };
      })
      .sort((a, b) => a.next_followup.localeCompare(b.next_followup));
    return [...due, ...later];
  }, [dashboard.data, quotes.data, buyerById, today]);

  const byTab: Record<Tab, Row[]> = {
    overdue: rows.filter((r) => r.days_overdue > 0),
    today: rows.filter((r) => r.days_overdue === 0 && r.next_followup <= today),
    week: rows.filter((r) => r.next_followup > today && r.next_followup <= weekEnd),
    later: rows.filter((r) => r.next_followup > weekEnd),
  };
  const shown = byTab[tab];
  const dueTab = tab === 'overdue' || tab === 'today';

  const buyerActions = useMemo(() => (buyers.data ?? []).filter((buyer) => !buyer.archived && buyer.stage !== 'won' && buyer.stage !== 'lost' && buyer.next_followup)
    .sort((a, b) => a.next_followup!.localeCompare(b.next_followup!)), [buyers.data]);
  const isPending = (dashOn && dashboard.isPending) || quotes.isPending || buyers.isPending;
  const error = dashboard.error ?? quotes.error ?? buyers.error;

  // Move: PATCH /quotes/:id/followup (409 not_open when the quote is no longer Sent / Negotiating; the message is shown)
  const move = useMutation({
    mutationFn: ({ id, v }: { id: string; v: string }) => api.patch(`/quotes/${id}/followup`, { next_followup: v }),
    onSuccess: (_r, { id }) => { invalidate(id); toast(f.moved); setMoveRow(null); },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  const openMove = (row: Row) => { setMoveDate(row.next_followup > today ? row.next_followup : ''); setMoveRow(row); };

  const location = (id: string) => { const b = buyerById.get(id); return b ? [b.city, b.country].filter(Boolean).join(', ') : ''; };
  const quoteLabel = (row: Row) => row.number ?? f.draft;
  const amount = (row: Row) => (row.grand_total && row.currency ? moneyShort(row.grand_total, row.currency) : null);

  const actions = (row: Row, full: boolean) => (
    <div className={clsx('flex flex-wrap gap-2', full ? '' : 'justify-end')}>
      {logOn && <Button variant="secondary" className={clsx('min-h-[44px] px-3 text-sm', full && 'flex-1')} onClick={() => setLogRow(row)}><NotebookPen className="h-4 w-4" aria-hidden />{f.done}</Button>}
      {moveOn && <Button variant="secondary" className={clsx('min-h-[44px] px-3 text-sm', full && 'flex-1')} onClick={() => openMove(row)}><CalendarPlus className="h-4 w-4" aria-hidden />{f.move}</Button>}
      <Link to={`/quotes/${row.id}`} aria-label={f.openQuoteAria(row.buyer_name)} className="tap grid min-h-[44px] min-w-[44px] place-items-center rounded-lg text-paprika hover:bg-paprika-50"><ArrowUpRight className="h-5 w-5" aria-hidden /></Link>
    </div>
  );

  return (
    <div className="space-y-4">
      <PageHeader title={f.title} subtitle={f.subtitle} />
      <RemindersCard hideWhenEmpty />
      {quotes.data && quotes.data.total > quotes.data.data.length && <p role="status" className="rounded-lg border border-line bg-surface-muted px-4 py-3 text-sm text-ink-muted">{t.common.listTruncated(quotes.data.data.length, quotes.data.total)}</p>}
      {isPending ? <Spinner /> : error ? <ErrorNote error={error} onRetry={() => { if (dashOn) void dashboard.refetch(); void quotes.refetch(); void buyers.refetch(); }} /> : (
        <>
          <section className="overflow-hidden rounded-xl border border-line bg-surface" aria-labelledby="fu-heading">
            <div className="border-b border-line px-4 py-3">
              <h2 id="fu-heading" className="sr-only">{f.quotesTitle}</h2>
              <Chips label={f.tabsLabel} value={tab} onChange={setTab} items={[
                { value: 'overdue', label: f.overdueTitle, count: dashOn ? byTab.overdue.length : '—' },
                { value: 'today', label: f.todayTitle, count: dashOn ? byTab.today.length : '—' },
                { value: 'week', label: f.weekTitle, count: byTab.week.length },
                { value: 'later', label: f.laterTitle, count: byTab.later.length },
              ]} />
              <p className="mt-2 text-sm text-ink-muted">{{ overdue: f.overdueHint, today: f.todayHint, week: f.weekHint, later: f.upcomingHint }[tab]}</p>
            </div>

            {shown.length === 0 ? (
              <div className="flex items-center gap-2 px-4 py-8 text-sm text-ink-muted">
                {dueTab && !dashOn ? f.dueUnavailable : <><CheckCircle2 className="h-5 w-5 text-success-ink" aria-hidden />{{ overdue: f.overdueEmpty, today: f.todayEmpty, week: f.weekEmpty, later: f.upcomingEmpty }[tab]}</>}
              </div>
            ) : (
              <>
                {/* desktop: one table */}
                <div className="hidden md:block">
                  <table className="w-full text-left text-[13.5px]">
                    <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted">
                      <th scope="col" className="px-4 py-2.5">{f.colWhen}</th>
                      <th scope="col" className="px-3 py-2.5">{f.colBuyer}</th>
                      <th scope="col" className="px-3 py-2.5">{f.colAbout}</th>
                      <th scope="col" className="px-4 py-2.5 text-right">{f.colAction}</th>
                    </tr></thead>
                    <tbody>
                      {shown.map((row) => (
                        <tr key={row.id} className="border-b border-line-soft align-top last:border-0 hover:bg-surface-hover">
                          <td className="px-4 py-3">{when(row, today)}</td>
                          <td className="px-3 py-3">
                            <Link to={`/buyers/${row.buyer_id}`} className="break-words font-bold text-ink hover:text-paprika hover:underline">{row.buyer_name}</Link>
                            {location(row.buyer_id) && <p className="break-words text-xs text-ink-muted">{location(row.buyer_id)}</p>}
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <Link to={`/quotes/${row.id}`} className="font-bold text-paprika hover:underline">{quoteLabel(row)}</Link>
                              {amount(row) && <span className="tabular-nums text-ink">{amount(row)}</span>}
                              <StatusBadge status={row.status} display={row.display_status} />
                            </div>
                            {row.about && <p className="break-words text-xs text-ink-muted">{row.about}</p>}
                            {row.last_body && <p className="break-words text-xs text-ink-muted">{f.lastNoteLabel(row.last_body)}</p>}
                          </td>
                          <td className="px-4 py-2">{actions(row, false)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* phone: cards, WhatsApp and Call one tap away */}
                <ul className="divide-y divide-line md:hidden">
                  {shown.map((row) => {
                    const wa = row.whatsapp || row.phone;
                    return (
                      <li key={row.id} className="space-y-2 px-4 py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <Link to={`/buyers/${row.buyer_id}`} className="break-words text-[15px] font-bold text-ink">{row.buyer_name}</Link>
                            {location(row.buyer_id) && <p className="break-words text-xs text-ink-muted">{location(row.buyer_id)}</p>}
                          </div>
                          <div className="shrink-0">{when(row, today)}</div>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                          <Link to={`/quotes/${row.id}`} className="font-bold text-paprika">{quoteLabel(row)}</Link>
                          {amount(row) && <span className="tabular-nums text-ink">{amount(row)}</span>}
                          <StatusBadge status={row.status} display={row.display_status} />
                        </div>
                        {row.about && <p className="break-words text-xs text-ink-muted">{row.about}</p>}
                        {row.last_body && <p className="break-words text-xs text-ink-muted">{f.lastNoteLabel(row.last_body)}</p>}
                        <div className="flex flex-wrap gap-2">
                          {wa && <a href={waLink(wa)} target="_blank" rel="noreferrer" aria-label={f.whatsappAria(row.buyer_name)} className="tap inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-success-bg px-3 text-[13px] font-bold text-success-ink"><MessageCircle className="h-4 w-4" aria-hidden />{f.whatsapp}</a>}
                          {row.phone && <a href={`tel:${row.phone.replace(/[^\d+]/g, '')}`} aria-label={f.callAria(row.buyer_name)} className="tap inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-line px-3 text-[13px] font-bold text-ink"><Phone className="h-4 w-4" aria-hidden />{f.call}</a>}
                        </div>
                        {actions(row, true)}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>

          <section className="overflow-hidden rounded-xl border border-line bg-surface" aria-labelledby="buyer-actions-heading">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
              <div className="min-w-0"><h2 id="buyer-actions-heading" className="text-[15px] font-bold text-ink">{f.buyerTitle}</h2><p className="text-sm text-ink-muted">{f.buyerHint}</p></div>
              <Chip tone="neutral">{buyerActions.length}</Chip>
            </div>
            {buyerActions.length ? <ul className="divide-y divide-line-soft">{buyerActions.map((buyer) => {
              const late = buyer.next_followup! < today;
              return (
                <li key={buyer.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <span className={clsx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', late ? 'bg-danger-bg text-danger-ink' : 'bg-surface-muted text-ink-muted')} aria-hidden><Building2 className="h-5 w-5" /></span>
                  <div className="min-w-0 flex-1">
                    <Link to={`/buyers/${buyer.id}`} className="break-words font-bold text-ink hover:text-paprika hover:underline">{buyer.company_name}</Link>
                    <p className="break-words text-sm text-ink-muted">{buyer.next_action || f.reviewBuyer}</p>
                  </div>
                  {late ? <Chip tone="danger">{f.overdueOn(date(buyer.next_followup))}</Chip> : <span className="inline-flex items-center gap-1 text-sm text-ink-secondary"><CalendarClock className="h-4 w-4" aria-hidden />{date(buyer.next_followup)}</span>}
                  <Link to={`/buyers/${buyer.id}`} className="tap inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2 text-sm font-bold text-paprika hover:bg-paprika-50">{f.openBuyer} <ArrowUpRight className="h-4 w-4" aria-hidden /></Link>
                </li>
              );
            })}</ul> : <div className="p-4"><EmptyState title={f.buyerEmpty} /></div>}
          </section>
        </>
      )}

      <LogActivitySheet key={logRow?.id ?? 'none'} open={logRow !== null} onClose={() => setLogRow(null)} quoteId={logRow?.id ?? ''} subtitle={logRow ? `${logRow.buyer_name}, ${quoteLabel(logRow)}` : undefined} />

      <Sheet open={moveRow !== null} onClose={() => setMoveRow(null)} title={f.moveTitle}
        footer={<div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => setMoveRow(null)}>{t.common.cancel}</Button>
          <Button disabled={!moveDate} loading={move.isPending} onClick={() => moveRow && move.mutate({ id: moveRow.id, v: moveDate })}>{f.moveSave}</Button>
        </div>}>
        {moveRow && <p className="mb-3 break-words text-sm text-ink-secondary">{moveRow.buyer_name}, {quoteLabel(moveRow)}</p>}
        <FollowupPicker value={moveDate} onChange={setMoveDate} />
      </Sheet>
    </div>
  );
}
