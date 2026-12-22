/**
 * Commissions (route `/commissions`, administrators only): every order that earns a commission agent commission, newest first, with the
 * agent, %, amount, paid and owed, and the totals per currency, all worked out by the API. "Only owed" keeps those with something still to
 * pay. A row opens its deal, where the commission is changed and payouts are recorded. API: GET /commissions?owed=true.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, EmptyState, ErrorNote, PageHeader, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import type { CommissionRow, CommissionTotal } from '@/lib/partners';
import { t } from '@/strings';

const c = t.commission;

export default function Commissions() {
  const [owed, setOwed] = useState(false);
  const q = useQuery({ queryKey: ['commissions', owed], queryFn: () => api.get<{ data: CommissionRow[]; totals: CommissionTotal[] }>(`/commissions${owed ? '?owed=true' : ''}`) });
  return (
    <div className="space-y-5">
      <PageHeader title={c.pageTitle} subtitle={c.pageSubtitle} />
      <label className="inline-flex items-center gap-2 text-sm text-ink-secondary"><input type="checkbox" className="h-4 w-4" checked={owed} onChange={(e) => setOwed(e.target.checked)} />{c.onlyOwed}</label>
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : (
        <>
          {q.data.totals.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-3">
              {q.data.totals.map((x) => <Card key={x.currency} className="p-4 sm:col-span-3"><div className="grid grid-cols-3 gap-3 text-sm">
                <div><div className="text-xs font-medium text-ink-muted">{c.earned}</div><div className="font-semibold text-ink">{money(x.earned, x.currency)}</div></div>
                <div><div className="text-xs font-medium text-ink-muted">{c.paid}</div><div className="font-semibold text-ink">{money(x.paid, x.currency)}</div></div>
                <div><div className="text-xs font-medium text-ink-muted">{c.owed}</div><div className="font-semibold text-ink">{money(x.owed, x.currency)}</div></div>
              </div></Card>)}
            </div>
          )}
          {q.data.data.length === 0 ? <EmptyState title={c.noCommissions} /> : (
            <Card className="overflow-x-auto p-0">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-line text-left text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  <th className="px-4 py-3">{c.colDeal}</th><th className="px-4 py-3">{c.colBuyer}</th><th className="px-4 py-3">{c.agent}</th><th className="px-4 py-3 text-right">{c.amount}</th><th className="px-4 py-3 text-right">{c.paid}</th><th className="px-4 py-3 text-right">{c.owed}</th>
                </tr></thead>
                <tbody>{q.data.data.map((r) => (
                  <tr key={r.order_id} className="border-b border-line last:border-0">
                    <td className="px-4 py-3"><Link to={`/orders/${r.order_id}`} className="font-semibold text-paprika hover:underline">{r.pi_no ?? r.order_no}</Link></td>
                    <td className="px-4 py-3 text-ink">{r.buyer_name}</td>
                    <td className="px-4 py-3"><Link to={`/partners/${r.partner_id}`} className="text-ink hover:underline">{r.agent_name}</Link> <span className="text-ink-muted">· {r.pct}%</span></td>
                    <td className="px-4 py-3 text-right text-ink">{money(r.amount, r.currency)}</td>
                    <td className="px-4 py-3 text-right text-ink">{money(r.paid, r.currency)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-ink">{money(r.owed, r.currency)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
