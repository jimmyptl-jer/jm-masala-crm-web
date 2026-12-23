/**
 * Payables (route `/accounting/payables`; admin, accounts, auditor): what is owed to each supplier by days past the due date, advances
 * not yet applied, the net; a row shows its bills and lots. Below, the payable of lots with no supplier linked. API: GET /accounting/payables.
 */
import { useQuery } from '@tanstack/react-query';
import { Fragment, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, EmptyState, ErrorNote, PageHeader, Spinner, StatGrid, StatTile } from '@/components/ui';
import { api } from '@/lib/api';
import { inr, inrCell } from '@/lib/accounting';
import { date as fmtDate } from '@/lib/format';
import type { Ageing } from '@/lib/purchases';
import { pur } from '@/strings/purchases';

const s = pur.payables;
const BUCKETS = ['not_due', 'd1_30', 'd31_60', 'd61_90', 'd90_plus'] as const;
const th = 'px-3 py-2.5';
const num = 'px-3 py-2.5 text-right tabular-nums';

export default function Payables() {
  const [open, setOpen] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['accounting', 'payables'], queryFn: () => api.get<Ageing>('/accounting/payables') });
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={s.title} subtitle={s.subtitle} />
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : (
        <>
          <p className="text-sm text-ink-muted">{s.asOf(fmtDate(q.data.as_of))}</p>
          <StatGrid long className="md:grid-cols-4 lg:grid-cols-7">
            {BUCKETS.map((b) => <StatTile key={b} label={s.buckets[b]!} value={inr(q.data.totals[b])} tone={b === 'd90_plus' && q.data.totals[b] !== '0.00' ? 'danger' : 'default'} />)}
            <StatTile label={s.advances} value={inr(q.data.totals.advances)} />
            <StatTile label={s.net} value={inr(q.data.totals.net)} tone="paprika" />
          </StatGrid>
          {q.data.rows.length === 0 ? <EmptyState title={s.empty} /> : (
            <Card className="overflow-hidden">
              <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[980px]">
                <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted">
                  <th className={`${th} md:pl-5`}>{pur.common.supplier}</th>{BUCKETS.map((b) => <th key={b} className={num}>{s.buckets[b]}</th>)}<th className={num}>{s.open}</th><th className={num}>{s.advances}</th><th className={num}>{s.net}</th><th className={`${th} md:pr-5`} />
                </tr></thead>
                <tbody className="divide-y divide-line-soft">{q.data.rows.map((r) => (
                  <Fragment key={r.supplier_id}>
                    <tr className="hover:bg-surface-hover">
                      <td className={`${th} md:pl-5`}><Link to={`/accounting/suppliers/${r.supplier_id}`} className="break-words font-bold text-paprika hover:underline">{r.supplier}</Link></td>
                      {BUCKETS.map((b) => <td key={b} className={num}>{inrCell(r[b])}</td>)}
                      <td className={`${num} font-semibold`}>{inr(r.open)}</td><td className={num}>{inrCell(r.advances)}</td><td className={`${num} font-bold text-ink`}>{inr(r.net)}</td>
                      <td className={`${th} md:pr-5`}>{r.items.length > 0 && <Button variant="ghost" className="text-xs" onClick={() => setOpen(open === r.supplier_id ? null : r.supplier_id)}>{open === r.supplier_id ? s.hide : s.show}</Button>}</td>
                    </tr>
                    {open === r.supplier_id && r.items.map((i) => (
                      <tr key={`${i.kind}-${i.id}`} className="bg-surface-muted text-[13px]">
                        <td className="px-3 py-2 md:pl-8">{i.kind === 'bill' ? <Link to={`/accounting/purchase-bills/${i.id}`} className="font-semibold text-paprika hover:underline">{i.label}</Link> : <span className="font-semibold text-ink">{i.label}</span>}<div className="text-xs text-ink-muted">{fmtDate(i.date)} · {s.daysLate(i.days_late)}</div></td>
                        {BUCKETS.map((b) => <td key={b} className="px-3 py-2 text-right tabular-nums">{i.bucket === b ? inr(i.outstanding) : ''}</td>)}
                        <td className="px-3 py-2 text-right tabular-nums text-ink-secondary">{inr(i.amount)}</td><td colSpan={3} />
                      </tr>
                    ))}
                  </Fragment>
                ))}</tbody>
              </table></div>
            </Card>
          )}
          {q.data.unassigned.lots.length > 0 && (
            <Card className="p-4 md:px-5 md:py-[18px]">
              <h2 className="text-base font-bold text-ink">{s.unassigned}: {inr(q.data.unassigned.owed)}</h2>
              <p className="mt-1 text-sm text-ink-muted">{s.unassignedNote}</p>
              <ul className="mt-2 divide-y divide-line-soft text-sm">{q.data.unassigned.lots.map((l) => <li key={l.id} className="flex justify-between gap-2 py-1.5"><span>{l.lot_no} · {fmtDate(l.bought_on)}{l.seller ? ` · ${l.seller}` : ''}</span><span className="tabular-nums">{inr(l.owed)}</span></li>)}</ul>
              <Link to="/accounting/inventory" className="mt-2 inline-flex min-h-tap items-center text-sm font-semibold text-paprika hover:underline">{pur.nav.valuation}</Link>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
