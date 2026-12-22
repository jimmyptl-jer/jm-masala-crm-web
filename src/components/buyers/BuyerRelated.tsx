/**
 * The buyer page's links to the other modules: the buyer's inquiries (GET /inquiries?buyer_id, key ['inquiries', …]) and orders
 * (GET /orders?buyer_id, key ['orders', 'buyer', id]). Each row opens its own page; "New inquiry" starts one for this buyer.
 */
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { InquiryStatusPill } from '@/components/inquiries/InquiryStatusPill';
import { Card, ErrorNote, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { hasRoute } from '@/lib/config';
import { date, moneyShort } from '@/lib/format';
import { useInquiries } from '@/lib/hooks';
import type { OrderRow } from '@/lib/types';
import { t } from '@/strings';

const s = t.buyers;

const rowCls = 'flex min-h-[56px] items-center gap-3 px-4 py-3 hover:bg-surface-hover';

/** The buyer's inquiries, newest first, with how many quotes each has. */
export function BuyerInquiries({ buyerId }: { buyerId: string }) {
  const q = useInquiries({ buyer_id: buyerId, archived: 'all' });
  return (
    <Card>
      <div className="flex items-center justify-between gap-2 px-4 pt-4">
        <h2 className="text-[17px] font-bold leading-6 text-ink">{s.inquiriesTitle}</h2>
        <Link to={`/inquiries/new?buyer=${buyerId}`} className="tap inline-flex items-center gap-1 rounded-lg px-2 text-sm font-semibold text-paprika hover:bg-surface-hover"><Plus className="h-4 w-4" aria-hidden />{s.newInquiry}</Link>
      </div>
      {q.isPending ? <Spinner /> : q.isError ? <div className="p-4"><ErrorNote error={q.error} onRetry={() => void q.refetch()} /></div> : q.data.length === 0 ? <p className="px-4 py-4 text-base text-ink-muted">{s.noInquiries}</p> : (
        <ul className="mt-2 divide-y divide-line pb-2">{q.data.map((i) => (
          <li key={i.id}>
            <Link to={`/inquiries/${i.id}`} className={rowCls}>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><span className="font-semibold text-ink">{i.inquiry_code}</span><InquiryStatusPill status={i.status} /></div>
                <div className="break-words text-sm text-ink-secondary">{[i.products.map((l) => l.product_name).join(', '), date(i.inquiry_date)].filter(Boolean).join(' · ')}</div>
              </div>
              {i.quote_count > 0 && <span className="shrink-0 text-sm text-ink-muted">{t.inquiries.quoteCount(i.quote_count)}</span>}
              <ChevronRight className="h-5 w-5 shrink-0 text-ink-muted" aria-hidden />
            </Link>
          </li>
        ))}</ul>
      )}
    </Card>
  );
}

/** The buyer's orders (made from Won quotes), newest first, with the Proforma Invoice number and status. */
export function BuyerOrders({ buyerId }: { buyerId: string }) {
  const on = hasRoute('GET', '/orders');
  const q = useQuery({ queryKey: ['orders', 'buyer', buyerId], enabled: on, queryFn: () => api.get<{ data: OrderRow[] }>(`/orders?buyer_id=${buyerId}&limit=50`).then((r) => r.data) });
  if (!on) return null;
  return (
    <Card>
      <h2 className="px-4 pt-4 text-[17px] font-bold leading-6 text-ink">{s.ordersTitle}</h2>
      {q.isPending ? <Spinner /> : q.isError ? <div className="p-4"><ErrorNote error={q.error} onRetry={() => void q.refetch()} /></div> : q.data.length === 0 ? <p className="px-4 py-4 text-base text-ink-muted">{s.noOrders}</p> : (
        <ul className="mt-2 divide-y divide-line pb-2">{q.data.map((o) => (
          <li key={o.id}>
            <Link to={`/orders/${o.id}`} className={rowCls}>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><span className="font-semibold text-ink">{o.order_no}</span><span className="rounded-full border border-line px-2 py-0.5 text-xs font-medium">{t.orders.status[o.status] ?? o.status}</span></div>
                <div className="break-words text-sm text-ink-secondary">{[o.pi_no ?? t.orders.piNone, o.quote_number].filter(Boolean).join(' · ')}</div>
              </div>
              <div className="shrink-0 text-right text-base font-semibold tabular-nums text-ink">{moneyShort(o.grand_total, o.currency)}</div>
              <ChevronRight className="h-5 w-5 shrink-0 text-ink-muted" aria-hidden />
            </Link>
          </li>
        ))}</ul>
      )}
    </Card>
  );
}
