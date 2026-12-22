/**
 * Dispatch (route `/dispatch`), the design's Dispatch screen: domestic orders with an issued PI that are waiting to leave (with whether the
 * PI is paid), and below the chosen order's Dispatch card (truck details, tax invoice, mark dispatched, tell the buyer); then what left in
 * the last 30 days. All figures and checks come from the API (GET /dispatch, components/orders/DispatchCard.tsx). Export orders are not here.
 * Roles (lib/roles.ts): every role opens it. Warehouse sees no Paid column (the API leaves the payment out); accounts reads the dispatch
 * details and makes the tax invoice; the stock roles fill in the truck and mark it dispatched (see DispatchCard).
 */
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { DispatchCard } from '@/components/orders/DispatchCard';
import { PAY_TONE } from '@/components/orders/PaymentsCard';
import { Card, EmptyState, ErrorNote, PageHeader, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { hasRoute } from '@/lib/config';
import { canDispatch, canIssueInvoice, canPrintChallan, canSeeMoney } from '@/lib/roles';
import { date } from '@/lib/format';
import type { DispatchList, DispatchRow, OrderDetailT } from '@/lib/types';
import { t } from '@/strings';

const s = t.dispatch;
const p = t.payments;

export default function Dispatch() {
  const { role } = useAuth();
  const seeMoney = canSeeMoney(role);
  const [params, setParams] = useSearchParams();
  const chosen = params.get('order');
  const on = hasRoute('GET', '/dispatch');
  const q = useQuery({ queryKey: ['dispatch'], queryFn: () => api.get<DispatchList>('/dispatch'), enabled: on });
  const order = useQuery({ queryKey: ['orders', chosen], enabled: !!chosen, queryFn: () => api.get<OrderDetailT>(`/orders/${chosen}`) });
  if (!on) return <div className="space-y-4"><PageHeader title={s.pageTitle} subtitle={s.pageSubtitle} /><p className="rounded-lg border border-line bg-surface-muted px-4 py-3 text-sm text-ink-muted">{s.unavailable}</p></div>;
  const pick = (id: string) => setParams({ order: id });
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={s.pageTitle} subtitle={s.pageSubtitle} />
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : (
        <>
          <Card className="p-4 md:px-5 md:py-[18px]">
            <h2 className="text-base font-bold text-ink">{s.ready}</h2>
            {q.data.ready.length === 0 ? <EmptyState title={s.noneReady} /> : <Rows rows={q.data.ready} chosen={chosen} onPick={pick} seeMoney={seeMoney} />}
          </Card>
          {chosen && order.data && (
            // phone: the paprika header of the design (PhoneDispatch)
            <div className="rounded-2xl bg-paprika px-4 pb-4 pt-3.5 text-onpaprika md:hidden">
              <h2 className="break-words text-[22px] font-black leading-tight">{s.dispatchTo(order.data.buyer_name ?? '')}</h2>
              <p className="mt-1 break-words text-[13px] text-onpaprika-soft">{[order.data.order_no, order.data.pi_no, ...order.data.pi.lines.map((l) => `${l.quantity} ${l.unit}`)].filter(Boolean).join(' · ')}</p>
            </div>
          )}
          {chosen ? (
            <div className="grid items-start gap-4 md:gap-[18px] xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <DispatchCard key={chosen} orderId={chosen} canInvoice={canIssueInvoice(role)} canEdit={canDispatch(role)} seeMoney={seeMoney} canChallan={canPrintChallan(role)} buyerEmail={order.data?.buyer_email} buyerPhone={order.data?.buyer_phone} showPreview />
              {order.data && (
                <Card className="p-4 text-sm md:px-5 md:py-[18px]">
                  <Link to={`/orders/${chosen}`} className="break-words text-base font-bold text-paprika hover:underline">{order.data.order_no}</Link>
                  <p className="mt-1 text-ink-muted">{[order.data.buyer_name, order.data.pi_no].filter(Boolean).join(' · ')}</p>
                  <ul className="mt-3 divide-y divide-line-soft">{order.data.pi.lines.map((l) => <li key={l.id} className="flex justify-between gap-3 py-2"><span className="min-w-0 break-words">{l.product_name}{l.grade ? ` · ${l.grade}` : ''}</span><span className="shrink-0 tabular-nums">{l.quantity} {l.unit}</span></li>)}</ul>
                </Card>
              )}
            </div>
          ) : q.data.ready.length > 0 && <p className="text-sm text-ink-muted">{s.choose}</p>}
          <Card className="p-4 md:px-5 md:py-[18px]">
            <h2 className="text-base font-bold text-ink">{s.done}</h2>
            {q.data.done.length === 0 ? <EmptyState title={s.noneDone} /> : <Rows rows={q.data.done} chosen={chosen} onPick={pick} seeMoney={seeMoney} done />}
          </Card>
        </>
      )}
    </div>
  );
}

/** @param props.seeMoney — show the Paid column (never for warehouse: `payment` is missing from its answer). */
function Rows({ rows, chosen, onPick, done, seeMoney }: { rows: DispatchRow[]; chosen: string | null; onPick: (id: string) => void; done?: boolean; seeMoney: boolean }) {
  return (
    <div className="mt-3 md:overflow-x-auto"><table className="rt w-full text-left text-[13.5px]">
      <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-semibold text-ink-muted">
        <th className="py-2 pr-3">{s.colOrder}</th><th className="py-2 pr-3">{s.colBuyer}</th><th className="py-2 pr-3">{s.colGoods}</th><th className="py-2 pr-3">{s.colLot}</th>
        {done ? <><th className="py-2 pr-3">{s.colTruck}</th><th className="py-2 pr-3">{s.colInvoice}</th><th className="py-2">{s.colLeft}</th></> : seeMoney ? <th className="py-2">{s.colPaid}</th> : null}
      </tr></thead>
      <tbody className="divide-y divide-line-soft">{rows.map((r) => (
        <tr key={r.order_id} onClick={() => onPick(r.order_id)} className={clsx('cursor-pointer hover:bg-surface-hover', chosen === r.order_id && 'bg-paprika-50')}>
          <td data-label={s.colOrder} className="py-2.5 pr-3"><button type="button" onClick={() => onPick(r.order_id)} className="min-h-10 font-semibold text-paprika hover:underline md:min-h-0">{r.order_no}</button></td>
          <td data-label={s.colBuyer} className="py-2.5 pr-3">{r.buyer_name}{r.buyer_place ? <span className="block text-xs text-ink-muted">{r.buyer_place}</span> : null}</td>
          <td data-label={s.colGoods} className="py-2.5 pr-3">{r.goods.map((g) => `${g.name} · ${g.quantity} ${g.unit}`).join(', ')}</td>
          <td data-label={s.colLot} className="py-2.5 pr-3">{r.lot ?? '—'}</td>
          {done ? <>
            <td data-label={s.colTruck} className="py-2.5 pr-3">{r.truck_no ?? '—'}{r.lr_no ? <span className="block text-xs text-ink-muted">LR {r.lr_no}</span> : null}</td>
            <td data-label={s.colInvoice} className="py-2.5 pr-3">{r.invoice_no ?? '—'}</td>
            <td data-label={s.colLeft} className="py-2.5">{r.dispatched_on ? date(r.dispatched_on) : '—'}</td>
          </> : seeMoney && r.payment ? <td data-label={s.colPaid} className="py-2.5"><span className={clsx('rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.06em]', PAY_TONE[r.payment.status])}>{p.status[r.payment.status]}</span></td> : seeMoney ? <td data-label={s.colPaid} className="py-2.5 text-ink-muted">—</td> : null}
        </tr>
      ))}</tbody>
    </table></div>
  );
}
