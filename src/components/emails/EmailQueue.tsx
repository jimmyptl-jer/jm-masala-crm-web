/**
 * The e-mail half of "Ready to send" (pages/Approvals.tsx): e-mails to buyers written in the CRM, by a person or by Claude, waiting for
 * an administrator. Each card shows the buyer, the address, who wrote it and the text exactly as it will go out (signature included).
 * API: GET /emails (key ['emails', 'queue']: pending and failed), POST /emails/:id/approve (admin, sends from the business mailbox),
 * POST /emails/:id/return { note } (admin, or the writer taking it back). Sending cannot be undone, so it asks first.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { Button, Card, ErrorNote, Sheet, Spinner, Textarea, errorMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';
import type { BuyerEmail } from '@/lib/types';
import { t } from '@/strings';

const s = t.emails;

export function EmailQueue() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [pending, setPending] = useState<{ e: BuyerEmail; action: 'send' | 'return' } | null>(null);
  const [note, setNote] = useState('');
  const q = useQuery({ queryKey: ['emails', 'queue'], queryFn: () => api.get<{ data: BuyerEmail[]; total: number }>('/emails') });
  const close = () => { setPending(null); setNote(''); };
  const act = useMutation({
    mutationFn: (p: NonNullable<typeof pending>) => (p.action === 'send'
      ? api.post<BuyerEmail>(`/emails/${p.e.id}/approve`, {})
      : api.post<BuyerEmail>(`/emails/${p.e.id}/return`, note.trim() ? { note: note.trim() } : {})),
    onSuccess: (e, p) => {
      void qc.invalidateQueries({ queryKey: ['emails'] });
      void qc.invalidateQueries({ queryKey: ['approvals'] });
      void qc.invalidateQueries({ queryKey: ['buyer', e.buyer_id] });
      toast(p.action === 'send' ? s.approved(e.to) : s.returned);
      close();
    },
    onError: (err) => { toast(errorMessage(err), 'error'); close(); void qc.invalidateQueries({ queryKey: ['emails'] }); },
  });

  if (q.isPending) return <Spinner />;
  if (q.isError) return <ErrorNote error={q.error} onRetry={() => void q.refetch()} />;
  const rows = q.data.data;
  return (
    <section className="space-y-3" aria-label={s.sectionEmails}>
      <h2 className="text-lg font-semibold text-fg">{s.sectionEmails}</h2>
      {!rows.length ? <p className="text-sm text-fg-muted">{s.emptyEmails}</p> : rows.map((e) => (
        <Card key={e.id} className="space-y-2 p-4">
          <div>
            <Link to={`/buyers/${e.buyer_id}`} className="text-base font-semibold text-fg hover:underline">{e.buyer_name ?? e.to}</Link>
            <div className="text-sm text-fg-muted">{e.to} · {s.writtenBy(e.created_by_name, dateTime(e.created_at))}</div>
          </div>
          <div className="text-sm font-semibold text-fg">{e.subject}</div>
          <pre className="whitespace-pre-wrap md:max-h-72 md:overflow-auto rounded-lg border border-line bg-surface-muted p-3 font-sans text-sm text-fg">{e.preview ?? e.body}</pre>
          {e.status === 'failed' && e.error && <p role="alert" className="text-sm text-red-700">{s.failed(e.error)}</p>}
          <div className="flex flex-wrap gap-2">
            {isAdmin && <Button onClick={() => setPending({ e, action: 'send' })}>{s.approveSend}</Button>}
            <Button variant="secondary" onClick={() => setPending({ e, action: 'return' })}>{isAdmin ? t.approvals.giveBack : t.approvals.takeBack}</Button>
          </div>
        </Card>
      ))}

      <Sheet
        open={pending !== null} onClose={close} title={pending?.action === 'send' ? s.confirmTitle : t.approvals.returnTitle}
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={close} disabled={act.isPending}>{t.common.cancel}</Button>
            <Button className="flex-[2]" loading={act.isPending} onClick={() => pending && act.mutate(pending)}>{pending?.action === 'send' ? t.approvals.confirm : t.approvals.returnConfirm}</Button>
          </div>
        }
      >
        {pending?.action === 'send'
          ? <p className="text-base text-fg-secondary">{s.confirmText(pending.e.to)}</p>
          : <Textarea label={t.approvals.returnNote} hint={t.approvals.returnHint} value={note} maxLength={1000} rows={3} onChange={(ev) => setNote(ev.target.value)} />}
      </Sheet>
    </section>
  );
}
