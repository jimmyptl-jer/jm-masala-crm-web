/**
 * Control checks (route `/accounting/checks`; admin, accounts, auditor): every journal balances, trial balance totals equal, 1100 Debtors =
 * buyer ledgers, 2000 Creditors = supplier ledgers, 1200 Inventory = stock valuation (or "not available yet"), journals waiting for approval;
 * each OK / Check / Not available with the API's figures. Administrators run the catch-up (posts every record since 1 Apr 2026 that has no
 * journal yet; safe to repeat) and see its result per step. API: GET /accounting/checks, POST /accounting/catch-up.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { Button, Card, ConfirmDialog, ErrorNote, PageHeader, Spinner, StatusChip, errorMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { drCr, inr } from '@/lib/accounting';
import { acc } from '@/strings/accounting';

interface Check { key: string; ok: boolean | null; figures: Record<string, string | number>; items: string[] }
interface CatchUp { auto_post: boolean; results: { step: string; posted: number; skipped: number; problems: string[] }[] }
const C = acc.checks;

/** One line of figures per check, from the API's numbers. */
function figures(c: Check): string {
  const f = c.figures as Record<string, string>;
  switch (c.key) {
    case 'journals_balance': return C.journalsFig(String(f.journals), String(f.unbalanced));
    case 'trial_balance': return `${acc.debit} ${inr(f.debit)} · ${acc.credit} ${inr(f.credit)}`;
    case 'receivables': case 'payables': return f.account ? `${f.account}: ${drCr(f.balance_dr ?? '0.00', f.balance_cr ?? '0.00')} · ${acc.party}: ${drCr(f.parties_dr ?? '0.00', f.parties_cr ?? '0.00')}${f.difference !== '0.00' ? ` · ${acc.form.difference} ${inr(f.difference)}` : ''}` : '';
    case 'inventory': return `${f.account}: ${inr(f.balance)}${f.stock ? ` · ${C.stock} ${inr(f.stock)}` : ''}`;
    case 'pending': return `${f.pending}`;
    default: return '';
  }
}

export default function Checks() {
  const { isAdmin } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const q = useQuery({ queryKey: ['accounting', 'checks'], queryFn: () => api.get<{ as_of: string; checks: Check[] }>('/accounting/checks') });
  const run = useMutation({
    mutationFn: () => api.post<CatchUp>('/accounting/catch-up'),
    onSuccess: () => { setConfirm(false); toast(C.catchUpDone); void qc.invalidateQueries({ queryKey: ['accounting'] }); },
    onError: (e) => { setConfirm(false); toast(errorMessage(e), 'error'); },
  });
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={C.title} subtitle={C.subtitle} action={isAdmin ? <Button onClick={() => setConfirm(true)} loading={run.isPending}>{C.catchUp}</Button> : undefined} />
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : (
        <Card className="divide-y divide-line-soft">
          {q.data.checks.map((c) => (
            <div key={c.key} className="flex flex-wrap items-start gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="break-words text-[14.5px] font-bold text-ink">{C.labels[c.key] ?? c.key}</p>
                <p className="break-words text-[13px] text-ink-muted">{figures(c)}</p>
                {c.items.length > 0 && (
                  <p className="mt-1 flex flex-wrap gap-x-2 text-[13px]">
                    {c.items.map((no) => <Link key={no} to={`/accounting/journals?q=${encodeURIComponent(no)}`} className="font-bold text-paprika hover:underline">{no}</Link>)}
                  </p>
                )}
              </div>
              <StatusChip tone={c.ok === null ? 'neutral' : c.ok ? 'done' : c.key === 'pending' ? 'waiting' : 'overdue'}>{c.ok === null ? C.notAvailable : c.ok ? C.ok : C.problem}</StatusChip>
            </div>
          ))}
        </Card>
      )}
      {run.data && (
        <Card className="space-y-1 p-4">
          <p className="text-[12.5px] font-bold text-ink-muted">{C.catchUpResult}</p>
          {run.data.results.length === 0 ? <p className="text-sm text-ink-muted">{C.noSteps}</p> : run.data.results.map((r) => (
            <p key={r.step} className="break-words text-sm text-ink-secondary"><b className="text-ink">{r.step}</b>: {r.posted} {C.posted}, {r.skipped} {C.skipped}{r.problems.length ? ` · ${r.problems.slice(0, 3).join('; ')}` : ''}</p>
          ))}
        </Card>
      )}
      <ConfirmDialog open={confirm} title={C.catchUpTitle} message={C.catchUpText} confirmLabel={C.catchUp} busy={run.isPending} onConfirm={() => run.mutate()} onClose={() => setConfirm(false)} />
    </div>
  );
}
