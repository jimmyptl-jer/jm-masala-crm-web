/**
 * Orders (route `/orders`): the orders made from Won quotations, and the Won quotations that have no order yet (with "Create order").
 * API: GET /orders, POST /orders { quote_id }, GET /quotes?status=won.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { Button, ErrorNote, PageHeader, Spinner, StatusBadge, errorMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { date, money } from '@/lib/format';
import type { OrderRow, QuoteList } from '@/lib/types';
import { t } from '@/strings';
import { PAY_TONE } from '@/components/orders/PaymentsCard';

const o = t.orders;

export default function Orders() {
  const navigate = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const orders = useQuery({ queryKey: ['orders'], queryFn: () => api.get<{ data: OrderRow[]; total: number }>('/orders?limit=200') });
  const won = useQuery({ queryKey: ['orders', 'won-quotes'], queryFn: () => api.get<QuoteList>('/quotes?status=won&limit=100') });
  const make = useMutation({
    mutationFn: (quoteId: string) => api.post<{ id: string; order_no: string }>('/orders', { quote_id: quoteId }),
    onSuccess: (r) => { void qc.invalidateQueries({ queryKey: ['orders'] }); toast(o.orderCreated(r.order_no)); navigate(`/orders/${r.id}`); },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  const ordered = new Set((orders.data?.data ?? []).filter((x) => x.status !== 'cancelled').map((x) => x.quote_id));
  const waiting = (won.data?.data ?? []).filter((q) => !ordered.has(q.id));
  const th = 'px-4 py-3 font-medium';
  return (
    <div className="space-y-6">
      <PageHeader title={o.title} subtitle={o.subtitle} />
      <p className="rounded-lg border border-line bg-surface-muted px-4 py-3 text-sm text-fg-secondary">{o.note}</p>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-fg">{o.ordersHeading}</h2>
        {orders.isPending ? <Spinner /> : orders.isError ? <ErrorNote error={orders.error} onRetry={() => void orders.refetch()} /> : !orders.data.data.length ? <div className="rounded-lg border border-line px-4 py-8 text-center text-sm text-fg-muted">{o.empty}</div> : (
          <div className="rounded-lg border-line md:overflow-x-auto md:border md:bg-surface"><table className="rt w-full text-left text-sm md:min-w-[720px]">
            <thead className="text-xs uppercase tracking-wide text-fg-muted"><tr><th className={th}>{o.colOrder}</th><th className={th}>{o.colBuyer}</th><th className={th}>{o.colQuote}</th><th className={th}>{o.colPi}</th><th className={th}>{o.colValue}</th><th className={th}>{o.colPaid}</th><th className={th}>{o.colStatus}</th></tr></thead>
            <tbody className="divide-y divide-line">{orders.data.data.map((r) => (
              <tr key={r.id} tabIndex={0} onClick={() => navigate(`/orders/${r.id}`)} onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/orders/${r.id}`); }} className="cursor-pointer hover:bg-brand-50">
                <td className="px-4 py-3 font-bold text-fg">{r.order_no}</td>
                <td className="px-4 py-3"><Link to={`/buyers/${r.buyer_id}`} onClick={(e) => e.stopPropagation()} className="font-medium text-crm-blue hover:underline">{r.buyer_name}</Link></td>
                <td className="px-4 py-3"><Link to={`/quotes/${r.quote_id}`} onClick={(e) => e.stopPropagation()} className="text-crm-blue hover:underline">{r.quote_number}</Link></td>
                <td className="px-4 py-3 text-fg-secondary">{r.pi_no ?? o.piNone}</td>
                <td className="whitespace-nowrap px-4 py-3 tabular-nums">{money(r.grand_total, r.currency)}</td>
                <td className="whitespace-nowrap px-4 py-3">{r.payment && r.payment.status !== 'not_due' ? <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${PAY_TONE[r.payment.status]}`}>{t.payments.status[r.payment.status]}{r.payment.status === 'part_paid' ? ` · ${money(r.payment.received, r.payment.currency)}` : ''}</span> : <span className="text-ink-muted">—</span>}</td>
                <td className="px-4 py-3"><span className="rounded-full border border-line px-2 py-0.5 text-xs font-medium">{o.status[r.status] ?? r.status}</span></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-fg">{o.wonHeading}</h2>
        {won.isPending ? <Spinner /> : won.isError ? <ErrorNote error={won.error} onRetry={() => void won.refetch()} /> : !waiting.length ? <div className="rounded-lg border border-line px-4 py-6 text-center text-sm text-fg-muted">{o.emptyWon}</div> : (
          <div className="rounded-lg border-line md:overflow-x-auto md:border md:bg-surface"><table className="rt w-full text-left text-sm md:min-w-[720px]">
            <thead className="text-xs uppercase tracking-wide text-fg-muted"><tr><th className={th}>{o.colQuote}</th><th className={th}>{o.colBuyer}</th><th className={th}>{o.colProducts}</th><th className={th}>{o.colValue}</th><th className={th}>{o.colOutcome}</th><th className={th} /></tr></thead>
            <tbody className="divide-y divide-line">{waiting.map((row) => (
              <tr key={row.id}>
                <td className="px-4 py-3 font-medium"><Link to={`/quotes/${row.id}`} className="text-crm-blue hover:underline">{row.number ?? row.quote_no ?? o.wonQuote}</Link></td>
                <td className="px-4 py-3 font-semibold"><Link to={`/buyers/${row.buyer_id}`} className="text-crm-blue hover:underline">{row.buyer_name}</Link></td>
                <td className="px-4 py-3 text-fg-secondary md:max-w-[240px] md:truncate">{row.products || '—'}</td>
                <td className="whitespace-nowrap px-4 py-3 tabular-nums">{money(row.grand_total, row.currency)}</td>
                <td className="px-4 py-3"><StatusBadge status={row.status} /><span className="mt-1 block text-xs text-fg-muted">{date(row.activity_at)}</span></td>
                <td className="px-4 py-3"><Button variant="secondary" loading={make.isPending && make.variables === row.id} onClick={() => make.mutate(row.id)}>{o.makeOrder}</Button></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </div>
  );
}
