/**
 * Journals (route `/accounting/journals`; admin, accounts, auditor). Every voucher in the books, newest first, filtered by dates, kind,
 * state and account (the URL may also carry ?party=, ?order= or ?source=, e.g. from a buyer's ledger), 50 a page. A row opens the journal.
 * "New journal" (admin, accounts) opens the manual journal form. API: GET /accounting/journals.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { AccountPicker, FilterBar, JournalStateChip, Pager } from '@/components/accounting/foundation';
import { Button, Card, EmptyState, ErrorNote, Input, PageHeader, Select, Spinner } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { inr, useAccounts, type Journal, type Paged } from '@/lib/accounting';
import { date as fmtDate } from '@/lib/format';
import { canKeepBooks } from '@/lib/roles';
import { acc } from '@/strings/accounting';

const j = acc.journals;

export default function Journals() {
  const { role } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const accounts = useAccounts();
  const f = { from: params.get('from') ?? '', to: params.get('to') ?? '', kind: params.get('kind') ?? '', state: params.get('state') ?? '', account: params.get('account') ?? '', party: params.get('party') ?? '', order: params.get('order') ?? '', source: params.get('source') ?? '', q: params.get('q') ?? '' };
  const set = (k: keyof typeof f, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }); setPage(1); };
  const query = useQuery({ queryKey: ['accounting', 'journals', f, page], queryFn: () => api.get<Paged<Journal>>(`/accounting/journals${qs({ ...f, page, limit: 50 })}`) });

  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={j.title} subtitle={j.subtitle} action={canKeepBooks(role) ? <Button onClick={() => navigate('/accounting/journals/new')}>{j.add}</Button> : undefined} />
      <FilterBar>
        <Input label={acc.from} type="date" value={f.from} onChange={(e) => set('from', e.target.value)} />
        <Input label={acc.to} type="date" value={f.to} onChange={(e) => set('to', e.target.value)} />
        <Select label={acc.kind} value={f.kind} onChange={(e) => set('kind', e.target.value)}>
          <option value="">{acc.any}</option>
          {Object.entries(acc.kinds).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select label={acc.state} value={f.state} onChange={(e) => set('state', e.target.value)}>
          <option value="">{acc.any}</option>
          {Object.entries(acc.states).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <div className="min-w-[14rem]"><AccountPicker label={acc.account} value={f.account} onChange={(v) => set('account', v)} accounts={accounts.data?.data ?? []} optional placeholder={acc.any} /></div>
        <Input label={acc.journals.colNo} value={f.q} onChange={(e) => set('q', e.target.value)} />
        {(f.account || f.party || f.order || f.source) && <Button variant="ghost" onClick={() => { setParams(new URLSearchParams(), { replace: true }); setPage(1); }}>{acc.all}</Button>}
      </FilterBar>
      {query.isPending ? <Spinner /> : query.isError ? <ErrorNote error={query.error} onRetry={() => void query.refetch()} /> : query.data.data.length === 0 ? <EmptyState title={j.empty} /> : (
        <>
          <Card className="overflow-hidden">
            <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[760px]">
              <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted">
                <th className="px-3 py-2.5 md:pl-5">{j.colNo}</th><th className="px-3 py-2.5">{acc.date}</th><th className="px-3 py-2.5">{acc.kind}</th>
                <th className="px-3 py-2.5">{acc.narration}</th><th className="px-3 py-2.5 text-right">{acc.total}</th><th className="px-3 py-2.5 md:pr-5">{acc.state}</th>
              </tr></thead>
              <tbody className="divide-y divide-line-soft">{query.data.data.map((r) => (
                <tr key={r.id} className="hover:bg-surface-hover">
                  <td className="px-3 py-2.5 md:pl-5"><Link to={`/accounting/journals/${r.id}`} className="break-words font-bold text-paprika hover:underline">{r.no}</Link></td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-ink-secondary">{fmtDate(r.date)}</td>
                  <td className="px-3 py-2.5 text-ink-secondary">{acc.kinds[r.kind] ?? r.kind}</td>
                  <td className="px-3 py-2.5 break-words text-ink">{r.narration}{r.source?.label ? <span className="text-ink-muted"> · {r.source.label}</span> : null}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-ink">{inr(r.total)}</td>
                  <td className="px-3 py-2.5 md:pr-5"><JournalStateChip j={r} /></td>
                </tr>
              ))}</tbody>
            </table></div>
          </Card>
          <Pager page={query.data.page} limit={query.data.limit} total={query.data.total} onPage={setPage} />
        </>
      )}
    </div>
  );
}
