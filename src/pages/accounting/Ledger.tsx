/**
 * Ledger (routes `/accounting/ledger` and `/accounting/ledger/:accountId`; admin, accounts, auditor): pick an account and dates; the opening
 * balance, every posted line (date, journal, narration, party, Dr, Cr, running balance) and the closing balance, all from the API.
 * API: GET /accounting/accounts (the picker), GET /accounting/ledger/:accountId?from=&to=.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AccountPicker, FilterBar } from '@/components/accounting/foundation';
import { Card, EmptyState, ErrorNote, Input, PageHeader, Spinner } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { drCr, inrCell, useAccounts, type Account, type LineParty } from '@/lib/accounting';
import { date as fmtDate, todayIST } from '@/lib/format';
import { acc } from '@/strings/accounting';

interface LedgerAnswer {
  account: Account; from: string; to: string;
  opening: { dr: string; cr: string; date: string };
  lines: { journal_id: string; no: string; date: string; kind: string; narration: string; party: LineParty | null; debit: string; credit: string; balance_dr: string; balance_cr: string }[];
  totals: { debit: string; credit: string }; closing: { dr: string; cr: string };
}

export default function Ledger() {
  const { accountId = '' } = useParams();
  const navigate = useNavigate();
  const accounts = useAccounts();
  const [from, setFrom] = useState('2026-04-01');
  const [to, setTo] = useState(todayIST());
  const q = useQuery({
    queryKey: ['accounting', 'ledger', accountId, from, to],
    queryFn: () => api.get<LedgerAnswer>(`/accounting/ledger/${accountId}${qs({ from, to })}`),
    enabled: !!accountId,
  });
  const L = acc.ledger;
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={q.data ? `${q.data.account.code} ${q.data.account.name}` : L.title} subtitle={L.subtitle} />
      <FilterBar>
        <div className="min-w-[16rem]"><AccountPicker label={acc.account} value={accountId} onChange={(v) => navigate(`/accounting/ledger/${v}`)} accounts={accounts.data?.data ?? []} /></div>
        <Input label={acc.from} type="date" value={from} onChange={(e) => setFrom(e.target.value || '2026-04-01')} />
        <Input label={acc.to} type="date" value={to} onChange={(e) => setTo(e.target.value || todayIST())} />
      </FilterBar>
      {!accountId ? <EmptyState title={L.pick} /> : q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : (
        <Card className="overflow-hidden">
          <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[860px]">
            <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted">
              <th className="px-3 py-2.5 md:pl-5">{acc.date}</th><th className="px-3 py-2.5">{acc.journals.colNo}</th><th className="px-3 py-2.5">{acc.narration}</th><th className="px-3 py-2.5">{acc.party}</th>
              <th className="px-3 py-2.5 text-right">{acc.debit}</th><th className="px-3 py-2.5 text-right">{acc.credit}</th><th className="px-3 py-2.5 text-right md:pr-5">{acc.balance}</th>
            </tr></thead>
            <tbody className="divide-y divide-line-soft">
              <tr className="bg-surface-muted font-bold"><td className="px-3 py-2.5 md:pl-5">{fmtDate(q.data.opening.date)}</td><td className="px-3 py-2.5" colSpan={5}>{L.opening}</td><td className="px-3 py-2.5 text-right tabular-nums md:pr-5">{drCr(q.data.opening.dr, q.data.opening.cr)}</td></tr>
              {q.data.lines.length === 0 && <tr><td className="px-3 py-6 text-center text-ink-muted" colSpan={7}>{L.empty}</td></tr>}
              {q.data.lines.map((l, i) => (
                <tr key={`${l.journal_id}-${i}`} className="hover:bg-surface-hover">
                  <td className="whitespace-nowrap px-3 py-2.5 text-ink-secondary md:pl-5">{fmtDate(l.date)}</td>
                  <td className="px-3 py-2.5"><Link to={`/accounting/journals/${l.journal_id}`} className="break-words font-bold text-paprika hover:underline">{l.no}</Link></td>
                  <td className="px-3 py-2.5 break-words text-ink">{l.narration}</td>
                  <td className="px-3 py-2.5 break-words text-ink-secondary">{l.party?.name ?? ''}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-ink">{inrCell(l.debit)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-ink">{inrCell(l.credit)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-ink md:pr-5">{drCr(l.balance_dr, l.balance_cr)}</td>
                </tr>
              ))}
              <tr className="bg-surface-muted font-bold"><td className="px-3 py-2.5 md:pl-5">{fmtDate(q.data.to)}</td><td className="px-3 py-2.5" colSpan={3}>{L.closing}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{inrCell(q.data.totals.debit)}</td><td className="px-3 py-2.5 text-right tabular-nums">{inrCell(q.data.totals.credit)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums md:pr-5">{drCr(q.data.closing.dr, q.data.closing.cr)}</td></tr>
            </tbody>
          </table></div>
        </Card>
      )}
    </div>
  );
}
