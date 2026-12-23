/**
 * Customer ledger (route `/accounting/customers/:buyerId`; admin, accounts, auditor). One buyer's lines on 1100 Receivable and 2100 Customer
 * Advances from the posted journals: the opening balance, every line with a running balance (Dr = due from the buyer, Cr = in the buyer's
 * favour) and the receivable and advance held at the end. Dates default to the financial year to today. API:
 * GET /accounting/customers/:buyerId/ledger?from&to. Every figure is the API's.
 */
import { useQuery } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { FilterBar } from '@/components/accounting/foundation';
import { Card, EmptyState, ErrorNote, Input, PageHeader, Spinner, StatGrid, StatTile } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { inr, inrCell } from '@/lib/accounting';
import { date as fmtDate } from '@/lib/format';
import type { CustomerLedger as Ledger } from '@/lib/receivables';
import { acc } from '@/strings/accounting';
import { rcv } from '@/strings/receivables';

const s = rcv.ledger;
/** '8,43,150.00' Dr / Cr from a signed balance (positive = Dr). */
const signed = (v: string) => (v.startsWith('-') ? `${inr(v.slice(1))} Cr` : v === '0.00' ? '—' : `${inr(v)} Dr`);

export default function CustomerLedger() {
  const { buyerId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const f = { from: params.get('from') ?? '', to: params.get('to') ?? '' };
  const set = (k: keyof typeof f, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }); };
  const q = useQuery({ queryKey: ['accounting', 'customer-ledger', buyerId, f], queryFn: () => api.get<Ledger>(`/accounting/customers/${buyerId}/ledger${qs(f)}`) });

  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={q.data ? `${s.title} · ${q.data.buyer.company_name}` : s.title} subtitle={s.subtitle}
        action={q.data ? <Link to={`/buyers/${buyerId}`} className="text-sm font-semibold text-paprika hover:underline">{q.data.buyer.company_name}</Link> : undefined} />
      <FilterBar>
        <Input label={acc.from} type="date" value={f.from || q.data?.from || ''} onChange={(e) => set('from', e.target.value)} />
        <Input label={acc.to} type="date" value={f.to || q.data?.to || ''} onChange={(e) => set('to', e.target.value)} />
      </FilterBar>
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : (
        <>
          <StatGrid className="md:grid-cols-4">
            <StatTile label={s.opening} value={signed(q.data.opening)} />
            <StatTile label={s.closing} value={signed(q.data.closing)} />
            <StatTile label={s.receivable} value={signed(q.data.receivable)} />
            <StatTile label={s.advance} value={inr(q.data.advance)} />
          </StatGrid>
          {q.data.data.length === 0 ? <EmptyState title={s.empty} /> : (
            <Card className="overflow-hidden">
              <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[900px]">
                <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted">
                  <th className="px-3 py-2.5 md:pl-5">{s.colDate}</th><th className="px-3 py-2.5">{s.colJournal}</th><th className="px-3 py-2.5">{s.colAccount}</th>
                  <th className="px-3 py-2.5">{s.colParticulars}</th><th className="px-3 py-2.5 text-right">{s.colDebit}</th><th className="px-3 py-2.5 text-right">{s.colCredit}</th>
                  <th className="px-3 py-2.5 text-right md:pr-5">{s.colBalance}</th>
                </tr></thead>
                <tbody className="divide-y divide-line-soft">
                  <tr className="bg-surface-muted"><td className="px-3 py-2.5 md:pl-5 text-ink-secondary">{fmtDate(q.data.from)}</td><td colSpan={5} className="px-3 py-2.5 font-semibold text-ink">{s.opening}</td><td className="px-3 py-2.5 text-right tabular-nums md:pr-5">{signed(q.data.opening)}</td></tr>
                  {q.data.data.map((r, i) => (
                    <tr key={`${r.journal_id}-${i}`} className="hover:bg-surface-hover">
                      <td className="whitespace-nowrap px-3 py-2.5 md:pl-5 text-ink-secondary">{fmtDate(r.date)}</td>
                      <td className="px-3 py-2.5"><Link to={`/accounting/journals/${r.journal_id}`} className="font-bold text-paprika hover:underline">{r.journal_no}</Link></td>
                      <td className="px-3 py-2.5 text-ink-secondary">{s.account[r.account]}</td>
                      <td className="px-3 py-2.5 break-words text-ink">
                        {acc.kinds[r.kind as keyof typeof acc.kinds] ?? r.kind}{r.ref ? ` · ${r.ref}` : ''}
                        {r.order_id && r.order_no ? <> · <Link to={`/orders/${r.order_id}`} className="text-paprika hover:underline">{r.order_no}</Link></> : null}
                        <div className="text-xs text-ink-muted">{r.narration}{r.fx ? ` · ${r.fx.currency} ${r.fx.amount} @ ${r.fx.rate}` : ''}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{inrCell(r.debit)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{inrCell(r.credit)}</td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums md:pr-5">{signed(r.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
