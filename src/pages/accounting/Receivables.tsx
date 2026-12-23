/**
 * Receivables (route `/accounting/receivables`; admin, accounts, auditor). The ageing from the posted journals: per buyer what is owed,
 * invoice by invoice, aged from the invoice date (0-30, 31-60, 61-90, over 90 days), with receipts not yet matched to an invoice; a buyer
 * opens its customer ledger. "Needs attention" lists receipts posted to 1090 'Bank - not yet assigned' (admin and accounts choose the bank:
 * the API reverses the journal and posts it again) and orders shipped with no cost of goods sold. API: GET /accounting/receivables?as_of,
 * GET /accounting/receipts/checks, GET /accounting/receipts/bank-accounts, POST /accounting/receipts/:orderId/:paymentId/bank.
 * Every figure is the API's.
 */
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { Fragment, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { FilterBar } from '@/components/accounting/foundation';
import { Button, Card, EmptyState, ErrorNote, Input, PageHeader, Select, Spinner, StatGrid, StatTile, errorMessage, useToast } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { inr } from '@/lib/accounting';
import { hasRoute } from '@/lib/config';
import { date as fmtDate } from '@/lib/format';
import { bankLabel, useBankAccounts, type Ageing, type SalesChecks } from '@/lib/receivables';
import { canKeepBooks } from '@/lib/roles';
import { acc } from '@/strings/accounting';
import { rcv } from '@/strings/receivables';

const s = rcv.ageing;
const BUCKETS = ['0-30', '31-60', '61-90', '90+'] as const;

export default function Receivables() {
  const { role } = useAuth();
  const [params, setParams] = useSearchParams();
  const asOf = params.get('as_of') ?? '';
  const [open, setOpen] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['accounting', 'receivables', asOf], queryFn: () => api.get<Ageing>(`/accounting/receivables${qs({ as_of: asOf })}`) });
  const checksOn = hasRoute('GET', '/accounting/receipts/checks');
  const checks = useQuery({ queryKey: ['accounting', 'receipts', 'checks'], queryFn: () => api.get<SalesChecks>('/accounting/receipts/checks'), enabled: checksOn });

  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={s.title} subtitle={s.subtitle} />
      <FilterBar>
        <Input label={s.asOf} type="date" value={asOf || q.data?.as_of || ''} onChange={(e) => { const p = new URLSearchParams(params); if (e.target.value) p.set('as_of', e.target.value); else p.delete('as_of'); setParams(p, { replace: true }); }} />
      </FilterBar>
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : (
        <>
          <StatGrid long className="md:grid-cols-3 lg:grid-cols-6">
            {BUCKETS.map((b) => <StatTile key={b} label={s.bucket[b]} value={inr(q.data.totals[b])} tone={b === '90+' && q.data.totals[b] !== '0.00' ? 'danger' : 'default'} />)}
            <StatTile label={s.bucket.total} value={inr(q.data.totals.total)} />
            <StatTile label={s.bucket.unallocated} value={inr(q.data.totals.unallocated)} />
          </StatGrid>
          {q.data.data.length === 0 ? <EmptyState title={s.empty} /> : (
            <Card className="overflow-hidden">
              <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[960px]">
                <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted">
                  <th className="px-3 py-2.5 md:pl-5">{s.colBuyer}</th>
                  {BUCKETS.map((b) => <th key={b} className="px-3 py-2.5 text-right">{s.bucket[b]}</th>)}
                  <th className="px-3 py-2.5 text-right">{s.colTotal}</th><th className="px-3 py-2.5 text-right">{s.colUnalloc}</th><th className="px-3 py-2.5 text-right">{s.colNet}</th><th className="px-3 py-2.5 md:pr-5" />
                </tr></thead>
                <tbody className="divide-y divide-line-soft">{q.data.data.map((r) => (
                  <Fragment key={r.buyer_id}>
                    <tr className="hover:bg-surface-hover">
                      <td className="px-3 py-2.5 md:pl-5"><Link to={`/accounting/customers/${r.buyer_id}`} className="break-words font-bold text-paprika hover:underline">{r.buyer_name || r.buyer_id}</Link></td>
                      {BUCKETS.map((b) => <td key={b} className="px-3 py-2.5 text-right tabular-nums">{r.buckets[b] === '0.00' ? '' : inr(r.buckets[b])}</td>)}
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{inr(r.total)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{r.unallocated === '0.00' ? '' : inr(r.unallocated)}</td>
                      <td className="px-3 py-2.5 text-right font-bold tabular-nums text-ink">{inr(r.net)}</td>
                      <td className="px-3 py-2.5 md:pr-5">{r.invoices.length > 0 && <Button variant="ghost" className="text-xs" onClick={() => setOpen(open === r.buyer_id ? null : r.buyer_id)}>{open === r.buyer_id ? s.hide : s.show}</Button>}</td>
                    </tr>
                    {open === r.buyer_id && r.invoices.map((i) => (
                      <tr key={`${r.buyer_id}-${i.journal_no}-${i.ref}`} className="bg-surface-muted text-[13px]">
                        <td className="px-3 py-2 md:pl-8">
                          <span className="font-semibold text-ink">{i.ref}</span>
                          {i.order_id && i.order_no ? <> · <Link to={`/orders/${i.order_id}`} className="text-paprika hover:underline">{i.order_no}</Link></> : null}
                          <div className="text-xs text-ink-muted">{fmtDate(i.date)} · {acc.kinds[i.kind as keyof typeof acc.kinds] ?? i.kind} · {i.journal_no}</div>
                        </td>
                        {BUCKETS.map((b) => <td key={b} className="px-3 py-2 text-right tabular-nums">{i.bucket === b ? inr(i.open) : ''}</td>)}
                        <td className="px-3 py-2 text-right tabular-nums text-ink-secondary">{inr(i.amount)}</td>
                        <td className="px-3 py-2 text-right text-ink-muted">{s.days(i.days)}</td>
                        <td colSpan={2} />
                      </tr>
                    ))}
                  </Fragment>
                ))}</tbody>
              </table></div>
            </Card>
          )}
        </>
      )}
      {checksOn && <Attention q={checks} canAssign={canKeepBooks(role)} />}
    </div>
  );
}

function Attention({ q, canAssign }: { q: UseQueryResult<SalesChecks>; canAssign: boolean }) {
  const toast = useToast();
  const client = useQueryClient();
  const banks = useBankAccounts(canAssign);
  const [pick, setPick] = useState<Record<string, string>>({});
  const assign = useMutation({
    mutationFn: (a: { order_id: string; payment_id: string; bank: string }) => api.post(`/accounting/receipts/${a.order_id}/${a.payment_id}/bank`, { bank_account_id: a.bank }),
    onSuccess: () => { toast(s.assigned); void client.invalidateQueries({ queryKey: ['accounting'] }); },
    onError: (e) => toast(errorMessage(e)),
  });
  if (q.isPending) return <Spinner />;
  if (q.isError) return <ErrorNote error={q.error} onRetry={() => void q.refetch()} />;
  return (
    <Card className="space-y-4 p-4 md:p-5">
      <h2 className="text-base font-bold text-ink">{s.attention}</h2>
      <section className="space-y-2">
        <h3 className="text-sm font-bold text-ink">{s.suspenseTitle}</h3>
        {q.data.suspense.length === 0 ? <p className="text-sm text-ink-muted">{s.noSuspense}</p> : (
          <>
            <p className="text-xs text-ink-muted">{s.suspenseHelp}</p>
            <ul className="divide-y divide-line-soft">{q.data.suspense.map((r) => (
              <li key={r.journal_id} className="flex flex-wrap items-end gap-3 py-2.5">
                <div className="min-w-[12rem] flex-1">
                  <Link to={`/orders/${r.order_id}`} className="font-semibold text-paprika hover:underline">{r.buyer_name ?? r.order_id}</Link>
                  <div className="text-xs text-ink-muted">{fmtDate(r.date)} · {r.journal_no}{r.label ? ` · ${r.label}` : ''}</div>
                </div>
                <div className="font-bold tabular-nums text-ink">{inr(r.amount)}</div>
                {canAssign && (banks.data?.data.length ?? 0) > 0 && (
                  <>
                    <Select label={s.bankLabel} value={pick[r.journal_id] ?? ''} onChange={(e) => setPick({ ...pick, [r.journal_id]: e.target.value })} wrapperClassName="min-w-[12rem]">
                      <option value="">—</option>
                      {banks.data!.data.map((b) => <option key={b.id} value={b.id}>{bankLabel(b)}</option>)}
                    </Select>
                    <Button variant="secondary" disabled={!pick[r.journal_id]} loading={assign.isPending && assign.variables?.payment_id === r.payment_id}
                      onClick={() => assign.mutate({ order_id: r.order_id, payment_id: r.payment_id, bank: pick[r.journal_id]! })}>{s.assign}</Button>
                  </>
                )}
              </li>
            ))}</ul>
          </>
        )}
      </section>
      <section className="space-y-2">
        <h3 className="text-sm font-bold text-ink">{s.noCogsTitle}</h3>
        {q.data.no_cogs.length === 0 ? <p className="text-sm text-ink-muted">{s.noCogs}</p> : (
          <>
            <p className="text-xs text-ink-muted">{s.noCogsHelp}</p>
            <ul className="divide-y divide-line-soft">{q.data.no_cogs.map((r) => (
              <li key={r.order_id} className="flex flex-wrap items-center gap-3 py-2.5">
                <Link to={`/orders/${r.order_id}`} className="font-semibold text-paprika hover:underline">{r.pi_no ?? r.order_no}</Link>
                <span className="text-xs text-ink-muted">{fmtDate(r.shipped_on)}</span>
                <span className="rounded-md bg-warning-bg px-2 py-0.5 text-[11.5px] font-bold text-warning-ink">{s.reason[r.reason]}{r.detail ? `: ${r.detail}` : ''}</span>
              </li>
            ))}</ul>
          </>
        )}
      </section>
    </Card>
  );
}
