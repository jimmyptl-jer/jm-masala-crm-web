/**
 * Bank book (route `/accounting/bank-book?account=`) and cash book (route `/accounting/cash-book?account=`; admin, accounts, auditor): every
 * posted entry on one bank or cash account between two dates, with the other accounts, receipts, payments, a running balance and the
 * opening and closing balance, all from the API. The bank book also shows whether each entry is matched to the bank statement.
 * API: GET /accounting/bank/:id/book?from&to, GET /accounting/cash-book?account_id&from&to.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FilterBar } from '@/components/accounting/foundation';
import { Card, EmptyState, ErrorNote, Input, PageHeader, Select, Spinner, StatGrid, StatTile } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { inr, inrCell } from '@/lib/accounting';
import { useMoneyAccounts, type AccountBook } from '@/lib/banking';
import { date as fmtDate, todayIST } from '@/lib/format';
import { banking as b } from '@/strings/banking';

export default function MoneyBook({ kind }: { kind: 'bank' | 'cash' }) {
  const today = todayIST();
  const [params, setParams] = useSearchParams();
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const accts = useMoneyAccounts();
  const list = (accts.data ?? []).filter((a) => a.group === kind);
  const account = params.get('account') ?? (kind === 'bank' ? list[0]?.id ?? '' : '');
  const q = useQuery({
    queryKey: ['accounting', 'money-book', kind, account, from, to],
    queryFn: () => api.get<AccountBook>(kind === 'bank' ? `/accounting/bank/${account}/book${qs({ from, to })}` : `/accounting/cash-book${qs({ account_id: account || undefined, from, to })}`),
    enabled: kind === 'cash' || !!account,
  });
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={kind === 'bank' ? b.bankBookTitle : b.cashBookTitle} subtitle={b.bookSubtitle} />
      <FilterBar>
        <Select label={kind === 'bank' ? b.chooseBank : b.chooseCash} value={account} onChange={(e) => setParams(e.target.value ? { account: e.target.value } : {}, { replace: true })}>
          {kind === 'cash' && <option value="" />}
          {list.map((a) => <option key={a.id} value={a.id}>{a.code} {a.name}</option>)}
        </Select>
        <Input label={b.from} type="date" value={from} onChange={(e) => setFrom(e.target.value || `${today.slice(0, 7)}-01`)} />
        <Input label={b.to} type="date" value={to} onChange={(e) => setTo(e.target.value || today)} />
      </FilterBar>
      {kind === 'bank' && !account ? <EmptyState title={b.noAccounts} /> : q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : (
        <>
          <StatGrid>
            <StatTile label={b.opening} value={inr(q.data.opening)} />
            <StatTile label={b.receipts} value={inr(q.data.receipts)} />
            <StatTile label={b.payments} value={inr(q.data.payments)} />
            <StatTile label={b.closing} value={inr(q.data.closing)} />
          </StatGrid>
          {q.data.data.length === 0 ? <EmptyState title={b.noEntries} /> : (
            <Card className="overflow-hidden">
              <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[860px]">
                <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-semibold text-ink-muted">
                  <th className="px-5 py-2.5">{b.colDate}</th><th className="px-3 py-2.5">{b.colJournal}</th><th className="px-3 py-2.5">{b.colOther}</th>
                  <th className="px-3 py-2.5 text-right">{b.receipts}</th><th className="px-3 py-2.5 text-right">{b.payments}</th><th className="px-3 py-2.5 text-right">{b.colBalance}</th>
                  {kind === 'bank' && <th className="px-5 py-2.5">{b.colReconciled}</th>}
                </tr></thead>
                <tbody className="divide-y divide-line-soft">{q.data.data.map((r) => (
                  <tr key={r.journal_id} className="hover:bg-surface-hover">
                    <td className="px-5 py-2.5 text-ink">{fmtDate(r.date)}</td>
                    <td className="px-3 py-2.5"><Link to={`/accounting/journals/${r.journal_id}`} className="font-semibold text-paprika hover:underline">{r.no}</Link><div className="break-words text-xs text-ink-muted">{r.narration}</div></td>
                    <td className="px-3 py-2.5 break-words text-ink-secondary">{r.accounts.join(', ')}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink">{inrCell(r.receipt)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink">{inrCell(r.payment)}</td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-ink">{inr(r.balance)}</td>
                    {kind === 'bank' && <td className="px-5 py-2.5 text-ink-secondary">{r.reconciled ? b.yes : b.no}</td>}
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
