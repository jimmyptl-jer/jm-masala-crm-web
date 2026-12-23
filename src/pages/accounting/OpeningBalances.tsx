/**
 * Opening balances (route `/accounting/opening-balances`; admin, accounts, auditor). Shows the current opening journal (dated 1 Apr 2026)
 * and, for administrators, the form to enter the CA's balances: one line per account (Dr or Cr), a buyer or supplier on debtor / creditor
 * lines, bank balances on their bank accounts. The API's live totals show the difference that will go to 3900 Opening Balance Difference.
 * Posting again replaces the opening journal: the API reverses the current one and posts the new one (nothing is deleted).
 * API: GET /accounting/opening-balances, POST /accounting/journals/check, POST /accounting/opening-balances.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { JournalLinesTable } from '@/components/accounting/foundation';
import { BalanceBar, blankLine, LinesEditor, linesBody, useBalanceCheck, type EditLine } from '@/components/accounting/LinesEditor';
import { Button, ConfirmDialog, EmptyState, ErrorNote, PageHeader, Spinner, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { inr, useAccounts, type Journal } from '@/lib/accounting';
import { acc } from '@/strings/accounting';

const O = acc.opening;

export default function OpeningBalances() {
  const { isAdmin } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const accounts = useAccounts(undefined, { enabled: isAdmin });
  const q = useQuery({ queryKey: ['accounting', 'opening'], queryFn: () => api.get<{ current: Journal | null }>('/accounting/opening-balances') });
  const [lines, setLines] = useState<EditLine[]>([blankLine()]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [fatal, setFatal] = useState<unknown>(null);
  const [confirm, setConfirm] = useState(false);
  const check = useBalanceCheck(lines);
  const post = useMutation({
    mutationFn: () => api.post<Journal>('/accounting/opening-balances', { lines: linesBody(lines) }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['accounting'] }); toast(O.posted); setLines([blankLine()]); setConfirm(false); },
    onError: (e) => { setConfirm(false); if (e instanceof ApiError && e.fields) setErrors(e.fields); else setFatal(e); },
  });
  const current = q.data?.current ?? null;
  const c = check.data;

  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={O.title} subtitle={O.subtitle} />
      <h2 className="text-[17px] font-bold text-ink">{O.current}</h2>
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : !current ? <EmptyState title={O.noneYet} /> : (
        <>
          <p className="text-sm text-ink-muted"><Link to={`/accounting/journals/${current.id}`} className="font-bold text-paprika hover:underline">{current.no}</Link> · {current.narration}</p>
          <JournalLinesTable lines={current.lines} total={current.total} />
        </>
      )}
      {!isAdmin ? <p className="text-sm text-ink-muted">{O.adminOnly}</p> : (
        <>
          <h2 className="pt-2 text-[17px] font-bold text-ink">{current ? O.replace : O.form}</h2>
          <p className="text-sm text-ink-muted">{O.partyHint}{current ? ` ${O.replaceHint}` : ''}</p>
          <LinesEditor lines={lines} onChange={setLines} accounts={accounts.data?.data ?? []} errors={errors} />
          <BalanceBar check={c} pending={check.isFetching} />
          {c && c.heavier && <p className="text-sm text-warning-ink">{O.differenceNote(c.heavier === 'debit' ? acc.cr : acc.dr, inr(c.difference))}</p>}
          {fatal !== null && <ErrorNote error={fatal} />}
          <div className="flex justify-end"><Button className="w-full md:w-auto" onClick={() => { setErrors({}); setFatal(null); setConfirm(true); }}>{O.post}</Button></div>
          <ConfirmDialog open={confirm} title={O.confirmTitle} message={current ? `${O.confirmText} ${O.confirmReplace}` : O.confirmText} confirmLabel={O.post}
            busy={post.isPending} onConfirm={() => post.mutate()} onClose={() => setConfirm(false)} />
        </>
      )}
    </div>
  );
}
