/**
 * Period closing (route `/accounting/periods`; admin, accounts, auditor): one card per month from Apr 2026, newest first: Open / Locked (by
 * whom, when), posted and pending journal counts and the month-end checklist. Admin and accounts tick the checklist while the month is open;
 * administrators lock a month (refused by the API while journals wait for approval) and reopen it with a reason (audited).
 * API: GET /accounting/periods, POST /accounting/periods/:ym/lock, POST .../unlock { reason }, PUT .../checklist { items }.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useAuth } from '@/auth/AuthProvider';
import { Button, Card, ConfirmDialog, ErrorNote, PageHeader, Sheet, Spinner, StatusChip, Textarea, errorMessage, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { canKeepBooks } from '@/lib/roles';
import { t } from '@/strings';
import { acc } from '@/strings/accounting';

interface Period {
  ym: string; locked: boolean; locked_at: string | null; locked_by: { id: string; name: string } | null;
  checklist: { key: string; done: boolean; by: string | null; at: string | null }[]; journals: number; pending: number;
}
const P = acc.periods;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthName = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;

export default function Periods() {
  const { isAdmin, role } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [lockYm, setLockYm] = useState<Period | null>(null);
  const [unlockYm, setUnlockYm] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [reasonErr, setReasonErr] = useState<string | undefined>();
  const q = useQuery({ queryKey: ['accounting', 'periods'], queryFn: () => api.get<{ data: Period[] }>('/accounting/periods') });
  const after = (msg: string) => (data: { data: Period[] }) => { qc.setQueryData(['accounting', 'periods'], data); void qc.invalidateQueries({ queryKey: ['accounting'] }); toast(msg); setLockYm(null); setUnlockYm(null); setReason(''); };
  const onError = (e: unknown) => { if (e instanceof ApiError && e.fields?.reason) setReasonErr(e.fields.reason); else toast(errorMessage(e), 'error'); };
  const lock = useMutation({ mutationFn: (ym: string) => api.post<{ data: Period[] }>(`/accounting/periods/${ym}/lock`), onSuccess: after(P.lockedToast), onError });
  const unlock = useMutation({ mutationFn: (ym: string) => api.post<{ data: Period[] }>(`/accounting/periods/${ym}/unlock`, { reason: reason.trim() }), onSuccess: after(P.unlockedToast), onError });
  const tick = useMutation({
    mutationFn: ({ ym, key, done }: { ym: string; key: string; done: boolean }) => api.put<{ data: Period[] }>(`/accounting/periods/${ym}/checklist`, { items: { [key]: done } }),
    onSuccess: (data) => qc.setQueryData(['accounting', 'periods'], data), onError,
  });
  const keeps = canKeepBooks(role);

  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={P.title} subtitle={P.subtitle} />
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : (
        <div className="grid gap-3 lg:grid-cols-2">
          {q.data.data.map((p) => {
            const done = p.checklist.filter((c) => c.done).length;
            return (
              <Card key={p.ym} className="space-y-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-[17px] font-bold text-ink">{monthName(p.ym)}</h2>
                    <p className="text-[13px] text-ink-muted">{P.journals(p.journals)}{p.pending ? ` · ${P.pending(p.pending)}` : ''}</p>
                    {p.locked && p.locked_by && p.locked_at && <p className="text-[13px] text-ink-muted">{P.lockedBy(p.locked_by.name, dateTime(p.locked_at))}</p>}
                  </div>
                  <StatusChip tone={p.locked ? 'done' : 'neutral'}>{p.locked ? P.locked : P.open}</StatusChip>
                </div>
                <div>
                  <p className="text-[12.5px] font-bold text-ink-muted">{P.checklist} · {P.ticked(done, p.checklist.length)}</p>
                  <ul className="mt-1 space-y-0.5">
                    {p.checklist.map((c) => (
                      <li key={c.key}>
                        <label className="flex min-h-11 items-center gap-2 text-sm text-ink-secondary">
                          <input type="checkbox" className="h-4 w-4 shrink-0 accent-paprika" checked={c.done} disabled={!keeps || p.locked || tick.isPending} onChange={(e) => tick.mutate({ ym: p.ym, key: c.key, done: e.target.checked })} />
                          <span className="min-w-0 flex-1 break-words">{P.items[c.key] ?? c.key}{c.done && c.by && c.at ? <span className="text-ink-muted"> · {P.tickedBy(c.by, dateTime(c.at))}</span> : null}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
                {isAdmin && (
                  <div className="flex flex-wrap justify-end gap-2">
                    {p.locked
                      ? <Button variant="secondary" onClick={() => { setReason(''); setReasonErr(undefined); setUnlockYm(p.ym); }}>{P.unlock}</Button>
                      : <Button onClick={() => setLockYm(p)}>{P.lock}</Button>}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
      <ConfirmDialog open={!!lockYm} title={lockYm ? P.lockTitle(monthName(lockYm.ym)) : ''} busy={lock.isPending}
        message={<>{P.lockText}{lockYm && lockYm.checklist.some((c) => !c.done) ? <><br /><b className="text-warning-ink">{P.lockNotDone}</b></> : null}</>}
        confirmLabel={P.lock} onConfirm={() => lockYm && lock.mutate(lockYm.ym)} onClose={() => setLockYm(null)} />
      <Sheet open={!!unlockYm} onClose={() => setUnlockYm(null)} title={unlockYm ? P.unlockTitle(monthName(unlockYm)) : ''}
        footer={<div className="flex flex-wrap justify-end gap-2"><Button variant="ghost" onClick={() => setUnlockYm(null)}>{t.common.cancel}</Button>
          <Button loading={unlock.isPending} onClick={() => { if (reason.trim().length < 3) { setReasonErr(acc.journals.reasonNeeded); return; } if (unlockYm) unlock.mutate(unlockYm); }}>{P.unlock}</Button></div>}>
        <div className="space-y-3">
          <p className="text-[15px] text-ink-secondary">{P.unlockText}</p>
          <Textarea label={acc.journals.reason} value={reason} onChange={(e) => setReason(e.target.value)} error={reasonErr} rows={3} maxLength={500} />
        </div>
      </Sheet>
    </div>
  );
}
