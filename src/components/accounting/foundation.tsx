/**
 * Shared pieces of the books' screens (accounting part A): the account picker, the date / filter bar, the pager, the journal state chip and
 * the journal lines table (a card list on phones through the `rt` class). Presentation only; amounts are the API's text.
 */
import clsx from 'clsx';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { SearchSelect } from '@/components/SearchSelect';
import { Button, Card, StatusChip } from '@/components/ui';
import { accountLabel, inrCell, type Account, type Journal, type JournalLine } from '@/lib/accounting';
import { acc } from '@/strings/accounting';

/** Searchable account picker: '1100 Accounts Receivable (Debtors)'. Inactive accounts are offered only when already chosen. */
export function AccountPicker({ label, value, onChange, accounts, error, optional, placeholder }: {
  label: string; value: string; onChange: (id: string) => void; accounts: Account[]; error?: string; optional?: boolean; placeholder?: string;
}) {
  const options = accounts.filter((a) => a.active || a.id === value).map((a) => ({ value: a.id, label: accountLabel(a), sub: acc.accounts.groups[a.group] ?? a.group }));
  return <SearchSelect label={label} value={value} onChange={onChange} options={options} error={error} optional={optional} placeholder={placeholder ?? acc.chooseAccount} />;
}

/** A row of filters that wraps on a phone; the last child is usually the Show button. */
export function FilterBar({ children }: { children: ReactNode }) {
  return <Card className="p-3 md:p-4"><div className="flex flex-wrap items-end gap-3 [&>*]:min-w-[9.5rem] [&>*]:flex-1 md:[&>*]:flex-none">{children}</div></Card>;
}

/** Previous / next with "Page x of y". Hidden when everything fits on one page. */
export function Pager({ page, limit, total, onPage }: { page: number; limit: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  if (pages <= 1) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Button variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>{acc.previous}</Button>
      <span className="text-sm text-ink-muted">{acc.pageOf(page, pages)}</span>
      <Button variant="secondary" disabled={page >= pages} onClick={() => onPage(page + 1)}>{acc.next}</Button>
    </div>
  );
}

/** Posted (green), waiting for approval (yellow), rejected (red); a reversed journal says so. */
export function JournalStateChip({ j }: { j: Pick<Journal, 'state' | 'reversed_by'> }) {
  if (j.state === 'posted' && j.reversed_by) return <StatusChip tone="neutral">{acc.journals.reversed}</StatusChip>;
  return <StatusChip tone={j.state === 'posted' ? 'done' : j.state === 'pending' ? 'waiting' : 'overdue'}>{acc.states[j.state] ?? j.state}</StatusChip>;
}

const th = 'px-3 py-2.5';
const num = 'px-3 py-2.5 text-right tabular-nums';

/** The lines of a journal: account (link to its ledger), party, Dr, Cr, line note; totals under them. */
export function JournalLinesTable({ lines, total, className }: { lines: JournalLine[]; total: string; className?: string }) {
  return (
    <Card className={clsx('overflow-hidden', className)}>
      <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[680px]">
        <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted">
          <th className={th}>{acc.account}</th><th className={th}>{acc.party}</th><th className={clsx(num)}>{acc.debit}</th><th className={num}>{acc.credit}</th><th className={th}>{acc.narration}</th>
        </tr></thead>
        <tbody className="divide-y divide-line-soft">
          {lines.map((l, i) => (
            <tr key={i} className="hover:bg-surface-hover">
              <td className={th}><Link to={`/accounting/ledger/${l.account_id}`} className="break-words font-bold text-paprika hover:underline">{l.account_code} {l.account_name}</Link></td>
              <td className={clsx(th, 'break-words text-ink-secondary')}>{l.party?.name ?? ''}</td>
              <td className={clsx(num, 'text-ink')}>{inrCell(l.debit)}</td>
              <td className={clsx(num, 'text-ink')}>{inrCell(l.credit)}</td>
              <td className={clsx(th, 'break-words text-ink-muted')}>{[l.narration, l.fx ? `${l.fx.currency} ${l.fx.amount} @ ${l.fx.rate}` : null, l.tax ? `${l.tax.kind.toUpperCase()} ${l.tax.rate}%` : null].filter(Boolean).join(' · ')}</td>
            </tr>
          ))}
          <tr className="font-bold">
            <td className={th}>{acc.total}</td><td className={th} /><td className={clsx(num, 'text-ink')}>{inrCell(total)}</td><td className={clsx(num, 'text-ink')}>{inrCell(total)}</td><td className={th} />
          </tr>
        </tbody>
      </table></div>
    </Card>
  );
}
