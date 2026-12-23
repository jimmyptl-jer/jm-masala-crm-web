/**
 * Banking (route `/accounting/banking`; admin, accounts, auditor): the bank and cash accounts with their balance in the books, the last
 * imported statement balance and how many statement lines still need reconciling. A bank account opens its statement screen; cash opens
 * the cash book. Bank accounts are added in Settings › Banking (not here). API: GET /accounting/bank/accounts.
 */
import { Link } from 'react-router-dom';
import { Card, EmptyState, ErrorNote, PageHeader, Spinner, StatusChip } from '@/components/ui';
import { inr } from '@/lib/accounting';
import { useMoneyAccounts } from '@/lib/banking';
import { date as fmtDate } from '@/lib/format';
import { banking as b } from '@/strings/banking';

export default function Banking() {
  const q = useMoneyAccounts();
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={b.title} subtitle={b.subtitle} />
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : q.data.length === 0 ? <EmptyState title={b.noAccounts} /> : (
        <Card className="overflow-hidden">
          <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[720px]">
            <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-semibold text-ink-muted">
              <th className="px-5 py-2.5">{b.colAccount}</th><th className="px-3 py-2.5 text-right">{b.colBook}</th><th className="px-3 py-2.5 text-right">{b.colStatement}</th><th className="px-5 py-2.5 text-right">{b.colUnmatched}</th>
            </tr></thead>
            <tbody className="divide-y divide-line-soft">{q.data.map((a) => (
              <tr key={a.id} className="hover:bg-surface-hover">
                <td className="px-5 py-2.5">
                  <Link to={a.group === 'bank' ? `/accounting/banking/${a.id}` : `/accounting/cash-book?account=${a.id}`} className="break-words font-semibold text-paprika hover:underline">{a.code} {a.name}</Link>
                  <div className="break-words text-xs text-ink-muted">{a.bank ? `${a.bank.bank_name} · ${a.bank.account_no}${a.bank.currency !== 'INR' ? ` · ${a.bank.currency}` : ''}` : b.cash}</div>
                </td>
                <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-ink">{inr(a.book_balance)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-ink">{a.statement_balance ? <span>{inr(a.statement_balance)} <span className="text-xs text-ink-muted">{a.last_statement_date ? b.asOf(fmtDate(a.last_statement_date)) : ''}</span></span> : '—'}</td>
                <td className="px-5 py-2.5 text-right">{a.group === 'bank' ? (a.unmatched_lines > 0 ? <StatusChip tone="waiting">{a.unmatched_lines}</StatusChip> : <StatusChip tone="done">0</StatusChip>) : '—'}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </Card>
      )}
    </div>
  );
}
