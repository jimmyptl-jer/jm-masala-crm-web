/**
 * Outstanding advances (route `/accounting/advances`; admin, accounts, auditor). Advances received before the invoice and still held in
 * 2100 Customer Advances, per buyer and order, oldest first: received, adjusted against the invoice, held. API: GET /accounting/advances.
 * Every figure is the API's.
 */
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Card, EmptyState, ErrorNote, PageHeader, Spinner, StatGrid, StatTile } from '@/components/ui';
import { api } from '@/lib/api';
import { inr } from '@/lib/accounting';
import { date as fmtDate } from '@/lib/format';
import type { Advances as AdvancesData } from '@/lib/receivables';
import { rcv } from '@/strings/receivables';

const s = rcv.advances;

export default function Advances() {
  const q = useQuery({ queryKey: ['accounting', 'advances'], queryFn: () => api.get<AdvancesData>('/accounting/advances') });
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={s.title} subtitle={s.subtitle} />
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : (
        <>
          <StatGrid className="md:grid-cols-3"><StatTile label={s.total} value={inr(q.data.total)} /></StatGrid>
          {q.data.data.length === 0 ? <EmptyState title={s.empty} /> : (
            <Card className="overflow-hidden">
              <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[820px]">
                <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted">
                  <th className="px-3 py-2.5 md:pl-5">{s.colBuyer}</th><th className="px-3 py-2.5">{s.colOrder}</th><th className="px-3 py-2.5">{s.colSince}</th>
                  <th className="px-3 py-2.5 text-right">{s.colDays}</th><th className="px-3 py-2.5 text-right">{s.colReceived}</th><th className="px-3 py-2.5 text-right">{s.colAdjusted}</th>
                  <th className="px-3 py-2.5 text-right md:pr-5">{s.colHeld}</th>
                </tr></thead>
                <tbody className="divide-y divide-line-soft">{q.data.data.map((r) => (
                  <tr key={`${r.buyer_id}-${r.order_id ?? ''}`} className="hover:bg-surface-hover">
                    <td className="px-3 py-2.5 md:pl-5"><Link to={`/accounting/customers/${r.buyer_id}`} className="break-words font-bold text-paprika hover:underline">{r.buyer_name || r.buyer_id}</Link></td>
                    <td className="px-3 py-2.5">
                      {r.order_id ? <Link to={`/orders/${r.order_id}`} className="text-paprika hover:underline">{r.pi_no ?? r.order_no ?? r.order_id}</Link> : '—'}
                      {r.invoiced && <span className="ml-2 rounded-md bg-warning-bg px-2 py-0.5 text-[11.5px] font-bold text-warning-ink">{s.invoiced}</span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-ink-secondary">{fmtDate(r.since)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink-secondary">{r.days}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{inr(r.received)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.adjusted === '0.00' ? '' : inr(r.adjusted)}</td>
                    <td className="px-3 py-2.5 text-right font-bold tabular-nums text-ink md:pr-5">{inr(r.held)}</td>
                  </tr>
                ))}</tbody>
              </table></div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
