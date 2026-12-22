/**
 * Commissions (route `/commissions`, administrators and accounts): every order that earns a commission agent commission, newest first, with the
 * agent, %, amount, paid and owed, and the totals per currency, all worked out by the API. "Only owed" keeps those with something still to
 * pay. A row opens its deal, where payouts are recorded (accounts too) and an administrator changes the commission. Amounts with
 * moneyShort (no decimals). API: GET /commissions?owed=true.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, EmptyState, ErrorNote, PageHeader, Spinner, StatGrid, StatTile } from '@/components/ui';
import { api } from '@/lib/api';
import { moneyShort } from '@/lib/format';
import type { CommissionRow, CommissionTotal } from '@/lib/partners';
import { t } from '@/strings';

const c = t.commission;

export default function Commissions() {
  const [owed, setOwed] = useState(false);
  const q = useQuery({ queryKey: ['commissions', owed], queryFn: () => api.get<{ data: CommissionRow[]; totals: CommissionTotal[] }>(`/commissions${owed ? '?owed=true' : ''}`) });
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={c.pageTitle} subtitle={c.pageSubtitle} />
      <label className="inline-flex min-h-10 items-center gap-2 text-sm text-ink-secondary"><input type="checkbox" className="h-4 w-4 accent-paprika" checked={owed} onChange={(e) => setOwed(e.target.checked)} />{c.onlyOwed}</label>
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : (
        <>
          {q.data.totals.map((x) => (
            <StatGrid long key={x.currency} label={x.currency} className="md:grid-cols-3 lg:grid-cols-3">
              <StatTile label={`${c.earned}${q.data.totals.length > 1 ? ` · ${x.currency}` : ''}`} value={moneyShort(x.earned, x.currency)} />
              <StatTile label={c.paid} value={moneyShort(x.paid, x.currency)} />
              <StatTile label={c.owed} value={moneyShort(x.owed, x.currency)} tone={Number(x.owed) > 0 ? 'paprika' : 'default'} className="col-span-2 md:col-span-1" />
            </StatGrid>
          ))}
          {q.data.data.length === 0 ? <EmptyState title={c.noCommissions} /> : (
            <Card className="overflow-hidden">
              <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[720px]">
                <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-semibold text-ink-muted">
                  <th className="px-5 py-2.5">{c.colDeal}</th><th className="px-3 py-2.5">{c.colBuyer}</th><th className="px-3 py-2.5">{c.agent}</th><th className="px-3 py-2.5 text-right">{c.amount}</th><th className="px-3 py-2.5 text-right">{c.paid}</th><th className="px-5 py-2.5 text-right">{c.owed}</th>
                </tr></thead>
                <tbody className="divide-y divide-line-soft">{q.data.data.map((r) => (
                  <tr key={r.order_id} className="hover:bg-surface-hover">
                    <td className="px-5 py-2.5"><Link to={`/orders/${r.order_id}`} className="break-words font-semibold text-paprika hover:underline">{r.pi_no ?? r.order_no}</Link></td>
                    <td className="px-3 py-2.5 text-ink">{r.buyer_name}</td>
                    <td className="px-3 py-2.5"><span><Link to={`/partners/${r.partner_id}`} className="text-ink hover:underline">{r.agent_name}</Link> <span className="text-ink-muted">· {r.pct}%</span></span></td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink">{moneyShort(r.amount, r.currency)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink">{moneyShort(r.paid, r.currency)}</td>
                    <td className="px-5 py-2.5 text-right font-semibold tabular-nums text-ink">{moneyShort(r.owed, r.currency)}</td>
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
