/**
 * Trial balance (route `/accounting/trial-balance`; admin, accounts, auditor): every account with postings from `from` to `as of`: opening,
 * debits and credits in the dates, closing (Dr / Cr), the totals and whether debits equal credits, all from the API. A row opens the
 * account's ledger. API: GET /accounting/trial-balance?date=&from=.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FilterBar } from '@/components/accounting/foundation';
import { Card, EmptyState, ErrorNote, Input, PageHeader, Spinner, StatusChip } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { inr, inrCell } from '@/lib/accounting';
import { todayIST } from '@/lib/format';
import { acc } from '@/strings/accounting';

type Cols = { opening_dr: string; opening_cr: string; debit: string; credit: string; closing_dr: string; closing_cr: string };
interface TbAnswer { from: string; date: string; rows: (Cols & { account_id: string; code: string; name: string })[]; totals: Cols; balanced: boolean; difference: string }

export default function TrialBalance() {
  const [from, setFrom] = useState('2026-04-01');
  const [date, setDate] = useState(todayIST());
  const q = useQuery({ queryKey: ['accounting', 'tb', from, date], queryFn: () => api.get<TbAnswer>(`/accounting/trial-balance${qs({ from, date })}`) });
  const T = acc.tb;
  const nums = (c: Cols) => (['opening_dr', 'opening_cr', 'debit', 'credit', 'closing_dr', 'closing_cr'] as const).map((k) => <td key={k} className="px-3 py-2.5 text-right tabular-nums text-ink">{inrCell(c[k])}</td>);
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={T.title} subtitle={T.subtitle} />
      <FilterBar>
        <Input label={acc.from} type="date" value={from} onChange={(e) => setFrom(e.target.value || '2026-04-01')} />
        <Input label={acc.asOf} type="date" value={date} onChange={(e) => setDate(e.target.value || todayIST())} />
      </FilterBar>
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : q.data.rows.length === 0 ? <EmptyState title={T.empty} /> : (
        <>
          <StatusChip tone={q.data.balanced ? 'done' : 'overdue'}>{q.data.balanced ? T.balanced : `${T.unbalanced}: ${inr(q.data.difference)}`}</StatusChip>
          <Card className="overflow-hidden">
            <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[900px]">
              <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted">
                <th className="px-3 py-2.5 md:pl-5">{acc.account}</th>
                <th className="px-3 py-2.5 text-right">{T.opening} {acc.dr}</th><th className="px-3 py-2.5 text-right">{T.opening} {acc.cr}</th>
                <th className="px-3 py-2.5 text-right">{acc.debit}</th><th className="px-3 py-2.5 text-right">{acc.credit}</th>
                <th className="px-3 py-2.5 text-right">{T.closing} {acc.dr}</th><th className="px-3 py-2.5 text-right md:pr-5">{T.closing} {acc.cr}</th>
              </tr></thead>
              <tbody className="divide-y divide-line-soft">
                {q.data.rows.map((r) => (
                  <tr key={r.account_id} className="hover:bg-surface-hover">
                    <td className="px-3 py-2.5 md:pl-5"><Link to={`/accounting/ledger/${r.account_id}`} className="break-words font-bold text-paprika hover:underline">{r.code} {r.name}</Link></td>
                    {nums(r)}
                  </tr>
                ))}
                <tr className="bg-surface-muted font-bold"><td className="px-3 py-2.5 md:pl-5">{acc.totals}</td>{nums(q.data.totals)}</tr>
              </tbody>
            </table></div>
          </Card>
        </>
      )}
    </div>
  );
}
