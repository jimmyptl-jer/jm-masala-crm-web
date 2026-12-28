/**
 * Write an e-mail to one buyer, sent by the API from the business mailbox (never from the user's own mail app).
 * Used by pages/BuyerDetail.tsx (the Email contact button), pages/QuoteDetail.tsx and pages/InquiryDetail.tsx (Write e-mail, owner 28 Dec
 * 2026: `quoteId` / `inquiryId` link the e-mail to that quote or inquiry, and once it is sent the API logs it on the quote too).
 * API: POST /emails { buyer_id, subject, body, send? }. Administrators may "Send now" (send: true, after a confirm);
 * everyone else, and administrators who prefer it, "Send for approval": the e-mail waits on Ready to send.
 * The API adds the company signature and refuses a buyer without an e-mail address.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useAuth } from '@/auth/AuthProvider';
import { Button, Input, Sheet, Textarea, errorMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { t } from '@/strings';

const s = t.emails;

export function EmailComposeSheet({ open, onClose, buyerId, buyerName, to, replyTo, quoteId, inquiryId, subject: startSubject }: {
  open: boolean; onClose: () => void; buyerId: string; buyerName: string; to: string;
  /** The quote or inquiry the e-mail is about (POST /emails `quote_id` / `inquiry_id`); `subject` is the subject it starts with. */
  quoteId?: string; inquiryId?: string; subject?: string;
  /** Answering a buyer's e-mail from the Inbox: its Message-ID, References and subject, so the answer stays in the same thread. */
  replyTo?: { messageId: string | null; references: string | null; subject: string };
}) {
  const { isAdmin } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const replySubject = replyTo ? (/^re:/i.test(replyTo.subject) ? replyTo.subject : `Re: ${replyTo.subject}`) : (startSubject ?? '');
  const [subject, setSubject] = useState(replySubject);
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmNow, setConfirmNow] = useState(false);

  const reset = () => { setSubject(replySubject); setBody(''); setError(null); setConfirmNow(false); };
  const send = useMutation({
    mutationFn: (now: boolean) => api.post<{ status: string; to: string }>('/emails', { buyer_id: buyerId, subject: subject.trim(), body: body.trim(), ...(replyTo?.messageId ? { in_reply_to: replyTo.messageId, ...(replyTo.references ? { references: replyTo.references } : {}) } : {}), ...(quoteId ? { quote_id: quoteId } : {}), ...(inquiryId ? { inquiry_id: inquiryId } : {}), ...(now ? { send: true } : {}) }),
    onSuccess: (e) => {
      void qc.invalidateQueries({ queryKey: ['buyer', buyerId] });
      void qc.invalidateQueries({ queryKey: ['emails'] });
      if (quoteId) void qc.invalidateQueries({ queryKey: ['quote', quoteId] });
      toast(e.status === 'sent' ? s.sent(e.to) : s.written);
      reset();
      onClose();
    },
    onError: (e) => { setConfirmNow(false); setError(errorMessage(e)); },
  });
  const go = (now: boolean) => {
    if (!subject.trim() || !body.trim()) { setError(s.required); return; }
    if (now && !confirmNow) { setConfirmNow(true); return; }
    setError(null);
    send.mutate(now);
  };

  return (
    <Sheet
      open={open} onClose={() => { reset(); onClose(); }} title={s.composeTitle(buyerName)}
      footer={
        <div className="space-y-2">
          {confirmNow && <p role="alert" className="text-sm text-warning-ink">{s.sendNowConfirm}</p>}
          <div className="flex gap-2">
            <Button variant={isAdmin ? 'secondary' : 'primary'} className="flex-1" loading={send.isPending && !confirmNow} onClick={() => go(false)}>{s.sendForApproval}</Button>
            {isAdmin && <Button className="flex-1" loading={send.isPending && confirmNow} onClick={() => go(true)}>{s.sendNow}</Button>}
          </div>
        </div>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-ink-muted">{s.fromLine}</p>
        <Input label={s.to} value={to} readOnly />
        <Input label={s.subject} value={subject} maxLength={200} onChange={(e) => { setSubject(e.target.value); setConfirmNow(false); }} />
        <Textarea label={s.body} hint={s.bodyHint} value={body} rows={10} maxLength={10000} onChange={(e) => { setBody(e.target.value); setConfirmNow(false); }} />
        {error && <p role="alert" className="text-sm text-danger-ink">{error}</p>}
      </div>
    </Sheet>
  );
}
