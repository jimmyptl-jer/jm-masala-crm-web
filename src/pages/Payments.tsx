/**
 * Payments (route `/payments`), the design's Payments / Outstanding screen: every issued PI with money still owed, oldest first, with the
 * age buckets and totals per currency, and how many reported payments wait to be checked against the bank. All figures come from
 * GET /payments/outstanding (the API adds them up); a row opens its deal, where payments are recorded and checked. The WhatsApp reminder
 * only opens WhatsApp with a drafted text (its amount keeps 2 decimals, like a document); nothing is sent from here. Open to admin, sales and
 * accounts (router); payments are marked received or rejected on the deal page (accounts and administrators). Amounts on screen with
 * moneyShort (no decimals).
 */
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { MessageCircle } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { PAY_TONE } from '@/components/orders/PaymentsCard';
import { Card, EmptyState, ErrorNote, PageHeader, Spinner, StatGrid, StatTile } from '@/components/ui';
import { api } from '@/lib/api';
import { hasRoute } from '@/lib/config';
import { date, money, moneyShort, waLink } from '@/lib/format';
import type { Outstanding } from '@/lib/types';
import { t } from '@/strings';

const s = t.payments;
const BUCKETS = ['0-15', '16-30', '31-60', '60+'] as const;

export default function Payments() {
  const navigate = useNavigate();
  const on = hasRoute('GET', '/payments/outstanding');
  const q = useQuery({ queryKey: ['payments', 'outstanding'], queryFn: () => api.get<Outstanding>('/payments/outstanding'), enabled: on });
  if (!on) return <div className="space-y-4"><PageHeader title={s.pageTitle} subtitle={s.pageSubtitle} /><p className="rounded-lg border border-line bg-surface-muted px-4 py-3 text-sm text-ink-muted">{s.unavailable}</p></div>;
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={s.pageTitle} subtitle={s.pageSubtitle} />
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : (
        <>
          {q.data.to_confirm > 0 && <p role="status" className="rounded-lg bg-warning-bg px-4 py-3 text-sm font-semibold text-warning-ink">{s.toConfirm(q.data.to_confirm)}</p>}
          <StatGrid long label={s.buckets} className="md:grid-cols-3 lg:grid-cols-5">
            {Object.entries(q.data.totals).flatMap(([cur, tot]) => [...BUCKETS, 'all' as const].map((b) => (
              <StatTile key={`${cur}-${b}`} label={`${s.bucket[b]}${Object.keys(q.data.totals).length > 1 ? ` · ${cur}` : ''}`} value={moneyShort(tot[b], cur)}
                tone={b === '60+' && Number(tot[b]) > 0 ? 'danger' : 'default'} className={b === 'all' ? 'col-span-full min-[400px]:col-span-2 md:col-span-1 ring-1 ring-paprika-200' : undefined} />
            )))}
          </StatGrid>
          <Card className="overflow-hidden">
            <h2 className="px-4 pt-4 text-base font-bold text-ink md:px-5">{s.owedTitle}</h2>
            {q.data.data.length === 0 ? <div className="px-5 py-8"><EmptyState title={s.empty} /></div> : (
              <div className="mt-2 p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[860px]">
                <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-semibold text-ink-muted">
                  <th className="px-5 py-2">{s.colBuyer}</th><th className="px-3 py-2">{s.colPi}</th><th className="px-3 py-2">{s.colDate}</th><th className="px-3 py-2 text-right">{s.colAge}</th>
                  <th className="px-3 py-2 text-right">{s.colTotal}</th><th className="px-3 py-2 text-right">{s.colReceived}</th><th className="px-3 py-2 text-right">{s.colBalance}</th><th className="px-3 py-2">{s.colStatus}</th><th className="px-5 py-2" />
                </tr></thead>
                <tbody className="divide-y divide-line-soft">{q.data.data.map((r) => {
                  const wa = r.buyer_whatsapp ?? r.buyer_phone;
                  return (
                    <tr key={r.order_id} tabIndex={0} onClick={() => navigate(`/orders/${r.order_id}`)} onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/orders/${r.order_id}`); }} className="cursor-pointer hover:bg-surface-hover">
                      <td className="px-5 py-3"><div className="min-w-0"><Link to={`/buyers/${r.buyer_id}`} onClick={(e) => e.stopPropagation()} className="break-words font-semibold text-ink hover:underline">{r.buyer_name}</Link><div className="text-xs text-ink-muted">{r.order_no}</div></div></td>
                      <td className="px-3 py-3"><Link to={`/orders/${r.order_id}`} onClick={(e) => e.stopPropagation()} className="break-words font-semibold text-paprika hover:underline">{r.pi_no ?? r.order_no}</Link></td>
                      <td className="px-3 py-3 text-ink-secondary">{date(r.pi_date)}</td>
                      <td className={clsx('px-3 py-3 text-right tabular-nums', r.days > 30 ? 'font-semibold text-danger-ink' : 'text-ink-secondary')}>{s.days(r.days)}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{moneyShort(r.total, r.currency)}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{moneyShort(r.received, r.currency)}</td>
                      <td className="px-3 py-3 text-right font-bold tabular-nums text-ink">{moneyShort(r.balance, r.currency)}</td>
                      <td className="px-3 py-3"><span className="inline-flex flex-wrap justify-end gap-1"><span className={clsx('whitespace-nowrap rounded-md px-2 py-0.5 text-[11.5px] font-bold', PAY_TONE[r.status])}>{s.status[r.status]}</span>{r.to_confirm > 0 && <span className="whitespace-nowrap rounded-md bg-warning-bg px-2 py-0.5 text-[11.5px] font-bold text-warning-ink">{t.payments.state.reported}</span>}</span></td>
                      <td className="px-5 py-3 text-right">{wa && <a href={waLink(wa, s.remindText(r.pi_no ?? r.order_no, money(r.balance, r.currency)))} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} aria-label={`${s.remind}: ${r.buyer_name}`} className="tap inline-grid place-items-center rounded-lg border border-line text-brandgreen hover:bg-surface-hover"><MessageCircle className="h-4 w-4" aria-hidden /></a>}</td>
                    </tr>
                  );
                })}</tbody>
              </table></div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
