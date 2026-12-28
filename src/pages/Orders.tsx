/**
 * Orders (route `/orders`): the orders made from Won quotations (order, buyer, PI, value, paid, dispatched, status), and the Won quotations that
 * have no order yet (with "Create order"). On a phone each row is a card (`rt`). API: GET /orders, POST /orders { quote_id }, GET /quotes?status=won,
 * GET /orders/export.xlsx (the list as Excel).
 * Roles (lib/roles.ts): every role reads the list. Value and Paid only for roles that see money (warehouse gets no amounts from the API); the
 * Won quotations and Create order are sales work (canSell); the Excel file for admin, sales and accounts (hasRoute). Buyer and quote links
 * only where the role may open them. Amounts with moneyShort (no decimals).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { Button, ErrorNote, PageHeader, Spinner, StatusBadge, errorMessage, useToast } from '@/components/ui';
import { BulkDelete } from '@/components/record/BulkDelete';
import { api } from '@/lib/api';
import { hasRoute, PROBE_ID } from '@/lib/config';
import { date, moneyShort } from '@/lib/format';
import { canReadBuyers, canSeeMoney, canSell } from '@/lib/roles';
import type { OrderRow, QuoteList } from '@/lib/types';
import { t } from '@/strings';
import { PAY_TONE } from '@/components/orders/PaymentsCard';
import { RouterButton } from '@/components/quote/shared';

const o = t.orders;

export default function Orders() {
  const navigate = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const { role, isAdmin } = useAuth();
  // administrators: record a PI made outside the CRM with its own number (POST /orders/record-existing)
  const canRecord = isAdmin && hasRoute('POST', '/orders/record-existing');
  const seeMoney = canSeeMoney(role);
  const sells = canSell(role) && hasRoute('GET', '/quotes');
  const buyerLinks = canReadBuyers(role);
  const quoteLinks = hasRoute('GET', `/quotes/${PROBE_ID}`);
  const [exporting, setExporting] = useState(false);
  const orders = useQuery({ queryKey: ['orders'], queryFn: () => api.get<{ data: OrderRow[]; total: number }>('/orders?limit=200') });
  const won = useQuery({ queryKey: ['orders', 'won-quotes'], queryFn: () => api.get<QuoteList>('/quotes?status=won&limit=100'), enabled: sells });
  const exportXlsx = async () => {
    if (exporting) return;
    setExporting(true);
    try { await api.download('/orders/export.xlsx', o.exportFile); toast(o.exported); } catch (e) { toast(errorMessage(e), 'error'); } finally { setExporting(false); }
  };
  const make = useMutation({
    mutationFn: (quoteId: string) => api.post<{ id: string; order_no: string }>('/orders', { quote_id: quoteId }),
    onSuccess: (r) => { void qc.invalidateQueries({ queryKey: ['orders'] }); toast(o.orderCreated(r.order_no)); navigate(`/orders/${r.id}`); },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  const ordered = new Set((orders.data?.data ?? []).filter((x) => x.status !== 'cancelled').map((x) => x.quote_id));
  const waiting = (won.data?.data ?? []).filter((q) => !ordered.has(q.id));
  const th = 'border-b-[1.5px] border-line-strong px-3 py-2.5 text-xs font-semibold text-ink-muted first:pl-5 last:pr-5';
  const td = 'px-3 py-2.5 align-top first:pl-5 last:pr-5';
  const pill = 'inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-[11.5px] font-bold';
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={o.title} subtitle={o.subtitle}
        actions={<>
          <BulkDelete kind="order" items={(orders.data?.data ?? []).map((r) => ({ id: r.id, label: r.pi_no ?? r.order_no, sub: [r.buyer_name, r.pi_no ? r.order_no : null].filter(Boolean).join(' · ') }))} />
          {canRecord && <RouterButton variant="secondary" to="/orders/record">{t.recordExisting.piButton}</RouterButton>}
          {hasRoute('GET', '/orders/export.xlsx') && <Button variant="secondary" onClick={() => void exportXlsx()} loading={exporting} disabled={exporting}>{!exporting && <Download className="h-4 w-4" aria-hidden />}{o.exportExcel}</Button>}
        </>} />
      <p className="rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink-secondary">{sells ? o.note : o.noteReadOnly}</p>

      <section className="card min-w-0 overflow-hidden" aria-labelledby="orders-heading">
        <h2 id="orders-heading" className="px-4 pt-4 text-base font-bold text-ink md:px-5">{o.ordersHeading}</h2>
        {orders.isPending ? <Spinner /> : orders.isError ? <div className="p-4"><ErrorNote error={orders.error} onRetry={() => void orders.refetch()} /></div> : !orders.data.data.length ? <p className="px-4 py-8 text-center text-sm text-ink-muted">{o.empty}</p> : (
          <div className="mt-2 p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[820px]">
            <thead><tr><th className={th}>{o.colOrder}</th><th className={th}>{o.colBuyer}</th><th className={th}>{o.colPi}</th>{seeMoney && <><th className={`${th} text-right`}>{o.colValue}</th><th className={th}>{o.colPaid}</th></>}<th className={th}>{o.colDispatched}</th><th className={th}>{o.colStatus}</th></tr></thead>
            <tbody className="divide-y divide-line-soft">{orders.data.data.map((r) => (
              <tr key={r.id} tabIndex={0} onClick={() => navigate(`/orders/${r.id}`)} onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/orders/${r.id}`); }} className="cursor-pointer hover:bg-surface-hover">
                <td className={td}><div className="min-w-0"><span className="block break-words font-bold text-paprika">{r.order_no}</span>{quoteLinks ? <Link to={`/quotes/${r.quote_id}`} onClick={(e) => e.stopPropagation()} className="mt-0.5 block text-xs font-normal text-ink-muted hover:underline">{o.fromQuote(r.quote_number)}</Link> : <span className="mt-0.5 block text-xs text-ink-muted">{o.fromQuote(r.quote_number)}</span>}</div></td>
                <td className={td}>{buyerLinks ? <Link to={`/buyers/${r.buyer_id}`} onClick={(e) => e.stopPropagation()} className="break-words font-semibold text-ink hover:underline">{r.buyer_name}</Link> : <span className="break-words font-semibold text-ink">{r.buyer_name}</span>}</td>
                <td className={`${td} text-ink-secondary`}>{r.pi_no ? <Link to={`/orders/${r.id}`} onClick={(e) => e.stopPropagation()} className="break-words font-semibold text-paprika hover:underline">{r.pi_no}</Link> : o.piNone}</td>
                {seeMoney && <>
                  <td className={`${td} text-right font-semibold tabular-nums text-ink`}>{moneyShort(r.grand_total, r.currency)}</td>
                  <td className={td}>{r.payment && r.payment.status !== 'not_due' ? <span className={`${pill} ${PAY_TONE[r.payment.status]}`}>{t.payments.status[r.payment.status]}{r.payment.status === 'part_paid' ? ` · ${moneyShort(r.payment.received, r.payment.currency)}` : ''}</span> : <span className="text-ink-muted">—</span>}</td>
                </>}
                <td className={td}>{r.dispatched_on ? <span className={`${pill} bg-success-bg text-success-ink`}>{date(r.dispatched_on)}</span> : r.type === 'domestic' ? <span className={`${pill} bg-surface-muted text-ink-secondary`}>{o.notDispatched}</span> : <span className="text-ink-muted">—</span>}</td>
                <td className={td}><span className={`${pill} border border-line bg-surface text-ink-secondary`}>{o.status[r.status] ?? r.status}</span></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>

      {sells && <section className="card min-w-0 overflow-hidden" aria-labelledby="won-heading">
        <h2 id="won-heading" className="px-4 pt-4 text-base font-bold text-ink md:px-5">{o.wonHeading}</h2>
        {won.isPending ? <Spinner /> : won.isError ? <div className="p-4"><ErrorNote error={won.error} onRetry={() => void won.refetch()} /></div> : !waiting.length ? <p className="px-4 py-6 text-center text-sm text-ink-muted">{o.emptyWon}</p> : (
          <div className="mt-2 p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[760px]">
            <thead><tr><th className={th}>{o.colQuote}</th><th className={th}>{o.colBuyer}</th><th className={th}>{o.colProducts}</th><th className={`${th} text-right`}>{o.colValue}</th><th className={th}>{o.colOutcome}</th><th className={th} /></tr></thead>
            <tbody className="divide-y divide-line-soft">{waiting.map((row) => (
              <tr key={row.id}>
                <td className={td}><Link to={`/quotes/${row.id}`} className="break-words font-bold text-paprika hover:underline">{row.number ?? row.quote_no ?? o.wonQuote}</Link></td>
                <td className={td}><Link to={`/buyers/${row.buyer_id}`} className="break-words font-semibold text-ink hover:underline">{row.buyer_name}</Link></td>
                <td className={`${td} break-words text-ink-secondary md:max-w-[240px]`}>{row.products || '—'}</td>
                <td className={`${td} text-right font-semibold tabular-nums`}>{moneyShort(row.grand_total, row.currency)}</td>
                <td className={td}><div><StatusBadge status={row.status} display={row.display_status} /><span className="mt-1 block text-xs text-ink-muted">{date(row.activity_at)}</span></div></td>
                <td className={`${td} text-right`}><Button variant="secondary" className="w-full md:w-auto" loading={make.isPending && make.variables === row.id} onClick={() => make.mutate(row.id)}>{o.makeOrder}</Button></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>}
    </div>
  );
}
