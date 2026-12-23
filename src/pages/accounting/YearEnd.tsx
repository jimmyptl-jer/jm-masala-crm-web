/**
 * Year-end close (route `/accounting/year-end`; admin, accounts and auditor read it, only an administrator closes): for a financial year,
 * which of its twelve months are locked, the preview of the closing journal (every income and expense balance moved to Retained Earnings)
 * and the profit; "Post the closing journal" (admin, when every month is locked and the year is not closed yet).
 * API: GET /accounting/year-end?fy, POST /accounting/year-end { fy }. Every figure is the API's.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FilterBar } from '@/components/accounting/foundation';
import { FigureTable, Loaded } from '@/components/finreports/parts';
import { Button, Card, ConfirmDialog, PageHeader, Select, StatusChip, errorMessage, useToast } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { hasRoute } from '@/lib/config';
import { date, todayIST } from '@/lib/format';
import type { YearEnd as Ye } from '@/lib/finreports';
import { monthLabel } from '@/components/reports/parts';
import { fin } from '@/strings/finreports';

const Y = fin.ye;

/** The financial years since the books started (2026-27) up to the current one, newest first. */
function years(): string[] {
  const t = todayIST();
  const y = Number(t.slice(0, 4)), m = Number(t.slice(5, 7));
  const last = m >= 4 ? y : y - 1;
  const out: string[] = [];
  for (let s = last; s >= 2026; s--) out.push(`${s}-${String((s + 1) % 100).padStart(2, '0')}`);
  return out;
}

export default function YearEnd() {
  const toast = useToast();
  const qc = useQueryClient();
  const list = years();
  const [fy, setFy] = useState(list[list.length > 1 ? 1 : 0]!);
  const [confirm, setConfirm] = useState(false);
  const canClose = hasRoute('POST', '/accounting/year-end');
  const q = useQuery({ queryKey: ['accounting', 'year-end', fy], queryFn: () => api.get<Ye>(`/accounting/year-end${qs({ fy })}`) });
  const m = useMutation({
    mutationFn: () => api.post<{ journal_no: string }>('/accounting/year-end', { fy }),
    onSuccess: (j) => { toast(`${Y.done} ${j.journal_no}`); setConfirm(false); void qc.invalidateQueries({ queryKey: ['accounting'] }); },
    onError: (e: unknown) => toast(errorMessage(e), 'error'),
  });
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={Y.title} subtitle={Y.subtitle} />
      <FilterBar>
        <Select label={Y.fy} value={fy} onChange={(e) => setFy(e.target.value)}>{list.map((x) => <option key={x} value={x}>{x}</option>)}</Select>
      </FilterBar>
      <Loaded q={q}>{(r) => (
        <>
          <Card className="p-4 md:p-5">
            <h2 className="text-[16px] font-bold text-ink md:text-[17px]">{Y.months}</h2>
            <ul className="mt-3 grid grid-cols-3 gap-2 min-[480px]:grid-cols-4 md:grid-cols-6">
              {r.months.map((x) => (
                <li key={x.month} className="flex flex-col items-start gap-1 rounded-lg border border-line p-2">
                  <span className="text-sm font-bold text-ink">{monthLabel(x.month)}</span>
                  <StatusChip tone={x.locked ? 'done' : 'waiting'}>{x.locked ? Y.locked : Y.open}</StatusChip>
                </li>
              ))}
            </ul>
            {!r.all_locked && <p className="mt-3 text-sm text-ink-secondary"><Link to="/accounting/periods" className="font-semibold text-paprika hover:underline">{fin.ye.months}</Link>: {r.reason}</p>}
          </Card>
          {r.lines.length === 0 ? <p className="text-sm text-ink-muted">{Y.noLines}</p> : (
            <FigureTable title={Y.lines} head={[fin.account, Y.debit, Y.credit]} rows={[
              ...r.lines.map((l) => ({ key: l.account_id, label: `${l.code} ${l.name}`, values: [l.debit === '0.00' ? null : l.debit, l.credit === '0.00' ? null : l.credit] })),
              { key: 'p', label: Y.profit, values: [null, r.profit], strong: true },
            ]} />
          )}
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-sm text-ink-secondary">{r.closed ? Y.closed(r.closed.journal_no, date(r.closed.date)) : r.reason || (canClose ? '' : Y.adminOnly)}</p>
            {r.closed && <Link to={`/accounting/journals/${r.closed.journal_id}`} className="text-sm font-semibold text-paprika hover:underline">{r.closed.journal_no}</Link>}
            {canClose && !r.closed && <Button disabled={!r.can_close} onClick={() => setConfirm(true)}>{Y.close}</Button>}
          </Card>
          <ConfirmDialog open={confirm} title={Y.confirmTitle(fy)} message={Y.confirm} confirmLabel={Y.close} busy={m.isPending} onConfirm={() => m.mutate()} onClose={() => setConfirm(false)} />
        </>
      )}</Loaded>
    </div>
  );
}
