/**
 * FX gains and losses (route `/accounting/fx`; admin, accounts, auditor) for a period, by invoice: the lines posted to the FX gain / loss
 * accounts when a foreign-currency receipt was booked at the bank's rate, grouped by order, with the buyer filter (the buyers of the
 * period). Outstanding advances are part B's page (/accounting/advances). API: GET /accounting/reports/fx?from&to&buyer_id (CSV, Excel,
 * print page). Figures and totals are the API's.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Loaded, PeriodFilter, ReportActions, amt } from '@/components/finreports/parts';
import { Card, EmptyState, PageHeader, Select } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { periodOf } from '@/lib/analytics';
import { date } from '@/lib/format';
import { partiesOf, type FxReport as Fx } from '@/lib/finreports';
import { fin } from '@/strings/finreports';

const F = fin.fx;
const PATH = '/accounting/reports/fx';
const th = 'px-3 py-2.5';
const num = 'px-3 py-2.5 text-right tabular-nums';

export default function FxReport() {
  const [period, setPeriod] = useState(() => periodOf('fy'));
  const [buyer, setBuyer] = useState('');
  const base = { from: period.from, to: period.to };
  const query = { ...base, buyer_id: buyer || undefined };
  const all = useQuery({ queryKey: ['accounting', 'fx', base.from, base.to, ''], queryFn: () => api.get<Fx>(`${PATH}${qs(base)}`) });
  const q = useQuery({ queryKey: ['accounting', 'fx', base.from, base.to, buyer], queryFn: () => api.get<Fx>(`${PATH}${qs(query)}`) });
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={F.title} subtitle={F.subtitle} action={<ReportActions path={PATH} q={query} filename={`fx-gains-losses-${period.from}-to-${period.to}`} />} />
      <PeriodFilter from={period.from} to={period.to} onFrom={(from) => setPeriod((p) => ({ ...p, from }))} onTo={(to) => setPeriod((p) => ({ ...p, to }))}>
        <Select label={fin.buyer} value={buyer} onChange={(e) => setBuyer(e.target.value)}>
          <option value="">{fin.allParties}</option>
          {partiesOf(all.data?.rows ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
      </PeriodFilter>
      <Loaded q={q}>{(r) => r.rows.length === 0 ? <EmptyState title={fin.empty} /> : (
        <Card className="overflow-hidden">
          <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px]">
            <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted">
              <th className={`${th} md:pl-5`}>{F.invoice}</th><th className={th}>{fin.buyer}</th><th className={th}>{F.last}</th>
              <th className={num}>{F.gain}</th><th className={num}>{F.loss}</th><th className={`${num} md:pr-5`}>{F.net}</th>
            </tr></thead>
            <tbody className="divide-y divide-line-soft">
              {r.rows.map((x, i) => (
                <tr key={x.order_id ?? `j${i}`} className="hover:bg-surface-hover">
                  <td className={`${th} md:pl-5`}>
                    {x.order_id ? <Link to={`/orders/${x.order_id}`} className="break-words font-bold text-paprika hover:underline">{x.invoice_no ?? x.order_no ?? '—'}</Link> : <span>—</span>}
                    <span className="block text-xs text-ink-muted">{[x.order_no ? `${F.order} ${x.order_no}` : null, `${F.journals}: ${x.journals.join(', ')}`].filter(Boolean).join(' · ')}</span>
                  </td>
                  <td className={`${th} break-words`}>{x.party_name || '—'}</td>
                  <td className={th}>{date(x.last_date)}</td>
                  <td className={num}>{amt(x.gain)}</td><td className={num}>{amt(x.loss)}</td>
                  <td className={`${num} font-bold md:pr-5 ${x.net.startsWith('-') ? 'text-danger-ink' : 'text-ink'}`}>{amt(x.net)}</td>
                </tr>
              ))}
              <tr className="bg-surface-muted font-bold"><td className={`${th} md:pl-5`} colSpan={3}>{fin.total}</td><td className={num}>{amt(r.totals.gain)}</td><td className={num}>{amt(r.totals.loss)}</td><td className={`${num} md:pr-5`}>{amt(r.totals.net)}</td></tr>
            </tbody>
          </table></div>
        </Card>
      )}</Loaded>
      <p className="text-xs text-ink-muted">{F.advancesLink} {fin.fromJournals}</p>
    </div>
  );
}
