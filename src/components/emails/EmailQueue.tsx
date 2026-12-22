/**
 * The e-mail half of "Ready to send" (pages/Approvals.tsx): e-mails to buyers written in the CRM, by a person or by Claude, waiting for
 * an administrator. Each card shows the buyer, the address, who wrote it and the text exactly as it will go out (signature included).
 * API: GET /emails (key ['emails', 'queue']: pending and failed), POST /emails/:id/approve (admin, sends from the business mailbox),
 * POST /emails/:id/return { note } (admin, or the writer taking it back). Sending cannot be undone, so it asks first.
 * Exports: useEmailQueue (the query), EmailCard (one e-mail with its actions and confirm sheet; the Approvals detail pane uses it on
 * its own) and EmailQueue (the whole list, used on phones and narrow screens).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { Button, Card, Chip, ErrorNote, Sheet, Spinner, Textarea, errorMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { hasRoute } from '@/lib/config';
import { dateTime } from '@/lib/format';
import type { BuyerEmail } from '@/lib/types';
import { t } from '@/strings';

const s = t.emails;

/** GET /emails, key ['emails', 'queue'] (shared with the Today screen and the Approvals tab counts). Off while the route is not live. */
export function useEmailQueue() {
  return useQuery({ queryKey: ['emails', 'queue'], queryFn: () => api.get<{ data: BuyerEmail[]; total: number }>('/emails'), enabled: hasRoute('GET', '/emails') });
}

/**
 * One e-mail waiting for approval: buyer (linked), address, writer and time, subject, the text as it goes out, a failure note, and the
 * actions Approve & send (admin) and Return / Take back, each confirmed in a sheet. After an action the e-mail, approvals and buyer
 * caches are invalidated.
 * @param props.e — the e-mail. @param props.className — extra classes on the card.
 */
export function EmailCard({ e, className }: { e: BuyerEmail; className?: string }) {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [pending, setPending] = useState<'send' | 'return' | null>(null);
  const [note, setNote] = useState('');
  const close = () => { setPending(null); setNote(''); };
  const act = useMutation({
    mutationFn: (action: 'send' | 'return') => (action === 'send'
      ? api.post<BuyerEmail>(`/emails/${e.id}/approve`, {})
      : api.post<BuyerEmail>(`/emails/${e.id}/return`, note.trim() ? { note: note.trim() } : {})),
    onSuccess: (out, action) => {
      void qc.invalidateQueries({ queryKey: ['emails'] });
      void qc.invalidateQueries({ queryKey: ['approvals'] });
      void qc.invalidateQueries({ queryKey: ['buyer', out.buyer_id] });
      toast(action === 'send' ? s.approved(out.to) : s.returned);
      close();
    },
    onError: (err) => { toast(errorMessage(err), 'error'); close(); void qc.invalidateQueries({ queryKey: ['emails'] }); },
  });

  return (
    <Card className={className ?? 'space-y-2 p-4'}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <Link to={`/buyers/${e.buyer_id}`} className="break-words text-base font-bold text-ink hover:text-paprika hover:underline">{e.buyer_name ?? e.to}</Link>
          <div className="break-words text-sm text-ink-muted">{e.to} · {s.writtenBy(e.created_by_name, dateTime(e.created_at))}</div>
        </div>
        <Chip tone={e.status === 'failed' ? 'danger' : 'warning'}>{e.status === 'failed' ? s.statusFailed : s.statusWaiting}</Chip>
      </div>
      <div className="break-words text-sm font-bold text-ink">{e.subject}</div>
      <pre className="whitespace-pre-wrap break-words rounded-lg border border-line bg-surface-muted p-3 font-sans text-sm text-ink md:max-h-[28rem] md:overflow-auto">{e.preview ?? e.body}</pre>
      {e.status === 'failed' && e.error && <p role="alert" className="text-sm text-danger-ink">{s.failed(e.error)}</p>}
      <div className="flex flex-wrap gap-2">
        {isAdmin && <Button onClick={() => setPending('send')}>{s.approveSend}</Button>}
        <Button variant="secondary" onClick={() => setPending('return')}>{isAdmin ? t.approvals.giveBack : t.approvals.takeBack}</Button>
      </div>

      <Sheet
        open={pending !== null} onClose={close} title={pending === 'send' ? s.confirmTitle : t.approvals.returnTitle}
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={close} disabled={act.isPending}>{t.common.cancel}</Button>
            <Button className="flex-[2]" loading={act.isPending} onClick={() => pending && act.mutate(pending)}>{pending === 'send' ? t.approvals.confirm : t.approvals.returnConfirm}</Button>
          </div>
        }
      >
        {pending === 'send'
          ? <p className="text-base text-ink-secondary">{s.confirmText(e.to)}</p>
          : <Textarea label={t.approvals.returnNote} hint={t.approvals.returnHint} value={note} maxLength={1000} rows={3} onChange={(ev) => setNote(ev.target.value)} />}
      </Sheet>
    </Card>
  );
}

/** The whole e-mail queue: heading, loading / error-with-Retry / empty states, then one EmailCard per e-mail. */
export function EmailQueue() {
  const q = useEmailQueue();
  if (q.isPending) return <Spinner />;
  if (q.isError) return <ErrorNote error={q.error} onRetry={() => void q.refetch()} />;
  const rows = q.data.data;
  return (
    <section className="space-y-3" aria-label={s.sectionEmails}>
      <h2 className="text-lg font-bold text-ink">{s.sectionEmails}</h2>
      {!rows.length ? <p className="text-sm text-ink-muted">{s.emptyEmails}</p> : rows.map((e) => <EmailCard key={e.id} e={e} />)}
    </section>
  );
}
