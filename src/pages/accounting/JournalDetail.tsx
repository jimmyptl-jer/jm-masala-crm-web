/**
 * One journal (route `/accounting/journals/:id`; admin, accounts, auditor): number, date, kind, state, what it was made from, the narration,
 * the lines with totals, who entered, approved, rejected or reversed it, and links to its reversal / the journal it reverses. Administrators:
 * Approve and post (when the API says this person may: `you_may_approve`, maker-checker), Reject with a reason (pending), Reverse with a
 * reason and a date (posted, not yet reversed, not itself a reversal). A posted journal is never edited or deleted.
 * API: GET /accounting/journals/:id, POST .../approve, .../reject, .../reverse.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { JournalLinesTable, JournalStateChip } from '@/components/accounting/foundation';
import { Button, Card, ConfirmDialog, ErrorNote, ErrorState, Input, PageHeader, Sheet, Spinner, Textarea, errorMessage, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import type { Journal } from '@/lib/accounting';
import { date as fmtDate, dateTime, todayIST } from '@/lib/format';
import { t } from '@/strings';
import { acc } from '@/strings/accounting';

const j = acc.journals;

export default function JournalDetail() {
  const { id = '' } = useParams();
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const [dialog, setDialog] = useState<'approve' | 'reject' | 'reverse' | null>(null);
  const [reason, setReason] = useState('');
  const [revDate, setRevDate] = useState(todayIST());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const q = useQuery({ queryKey: ['accounting', 'journal', id], queryFn: () => api.get<Journal>(`/accounting/journals/${id}`) });
  const done = (msg: string, go?: string) => { void qc.invalidateQueries({ queryKey: ['accounting'] }); toast(msg); setDialog(null); setReason(''); if (go) navigate(go); };
  const fail = (e: unknown) => { if (e instanceof ApiError && e.fields) setErrors(e.fields); else { toast(errorMessage(e), 'error'); setDialog(null); } };
  const approve = useMutation({ mutationFn: () => api.post(`/accounting/journals/${id}/approve`), onSuccess: () => done(j.approved), onError: fail });
  const reject = useMutation({ mutationFn: () => api.post(`/accounting/journals/${id}/reject`, { reason: reason.trim() }), onSuccess: () => done(j.rejected), onError: fail });
  const reverse = useMutation({ mutationFn: () => api.post<Journal>(`/accounting/journals/${id}/reverse`, { reason: reason.trim(), date: revDate }), onSuccess: (r) => done(j.reversedToast, `/accounting/journals/${r.id}`), onError: fail });
  const open = (d: typeof dialog) => { setErrors({}); setReason(''); setDialog(d); };

  if (q.isPending) return <Spinner />;
  if (q.isError) return q.error instanceof ApiError && q.error.status === 404 ? <ErrorNote error={new Error(j.notFound)} /> : <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const r = q.data;
  const canReverse = isAdmin && r.state === 'posted' && !r.reversed_by && r.kind !== 'reversal';
  const who = (label: string, p: { name: string } | null | undefined, extra?: string) => p ? <p className="text-sm text-ink-secondary"><span className="text-ink-muted">{label}:</span> {p.name}{extra ? ` · ${extra}` : ''}</p> : null;

  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader eyebrow={`${fmtDate(r.date)} · ${acc.kinds[r.kind] ?? r.kind}`} title={r.no} subtitle={<JournalStateChip j={r} />}
        actions={isAdmin && r.state === 'pending' ? <Button variant="danger" onClick={() => open('reject')}>{j.reject}</Button> : canReverse ? <Button variant="secondary" onClick={() => open('reverse')}>{j.reverse}</Button> : undefined}
        action={r.you_may_approve ? <Button onClick={() => open('approve')}>{j.approve}</Button> : undefined} />
      {isAdmin && r.state === 'pending' && !r.you_may_approve && <p className="rounded-xl border border-warning-bg bg-warning-bg p-3 text-sm text-warning-ink">{j.selfApprove}</p>}
      <Card className="space-y-1.5 p-4">
        <p className="break-words text-[15px] text-ink">{r.narration}</p>
        {r.source && <p className="text-sm text-ink-secondary"><span className="text-ink-muted">{j.source}:</span> {r.source.label ?? r.source.kind}</p>}
        {who(j.createdBy, r.created_by, dateTime(r.created_at))}
        {who(j.approvedBy, r.approved_by)}
        {r.rejected && who(j.rejectedBy, r.rejected.by, `${dateTime(r.rejected.at)} · ${r.rejected.reason}`)}
        {r.reversed_by && <p className="text-sm"><span className="text-ink-muted">{j.reversedBy}:</span> <Link to={`/accounting/journals/${r.reversed_by}`} className="font-bold text-paprika hover:underline">{j.reversal}</Link></p>}
        {r.reversal_of && <p className="text-sm"><span className="text-ink-muted">{j.reversalOf}:</span> <Link to={`/accounting/journals/${r.reversal_of}`} className="font-bold text-paprika hover:underline">{j.reversal}</Link></p>}
      </Card>
      <JournalLinesTable lines={r.lines} total={r.total} />

      <ConfirmDialog open={dialog === 'approve'} title={j.approveTitle} message={j.approveText} confirmLabel={j.approve} busy={approve.isPending} onConfirm={() => approve.mutate()} onClose={() => setDialog(null)} />
      <Sheet open={dialog === 'reject' || dialog === 'reverse'} onClose={() => setDialog(null)} title={dialog === 'reject' ? j.rejectTitle : j.reverseTitle}
        footer={<div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={() => setDialog(null)}>{t.common.cancel}</Button>
          {dialog === 'reject'
            ? <Button variant="danger" loading={reject.isPending} onClick={() => { if (reason.trim().length < 3) { setErrors({ reason: j.reasonNeeded }); return; } reject.mutate(); }}>{j.reject}</Button>
            : <Button loading={reverse.isPending} onClick={() => { if (reason.trim().length < 3) { setErrors({ reason: j.reasonNeeded }); return; } reverse.mutate(); }}>{j.reverse}</Button>}
        </div>}>
        <div className="space-y-3">
          <p className="text-[15px] text-ink-secondary">{dialog === 'reject' ? j.rejectText : j.reverseText}</p>
          {dialog === 'reverse' && <Input label={j.reverseDate} type="date" value={revDate} min={r.date} onChange={(e) => setRevDate(e.target.value)} error={errors.date} />}
          <Textarea label={j.reason} value={reason} onChange={(e) => setReason(e.target.value)} error={errors.reason} maxLength={500} rows={3} />
        </div>
      </Sheet>
    </div>
  );
}
