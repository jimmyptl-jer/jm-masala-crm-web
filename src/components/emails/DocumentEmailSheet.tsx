/**
 * The e-mail composer (owner, 24 Dec 2026): before a quotation, a Proforma Invoice or a tax invoice is e-mailed, the person checks the
 * message and may change To, CC (up to 5), Subject and the whole text. It is prefilled from the API: `draftPath` is the GET …/email route
 * (GET /quotes/:id/revisions/:rev/email, /orders/:id/pi/email, /orders/:id/invoice/email) that answers with the template the API would
 * send. Send posts `{ to, cc, subject, body }` (plus `extra`, e.g. `{ channel: 'email' }`) to `sendPath`; the API checks the addresses
 * again and turns the plain text into the HTML e-mail itself (no HTML is ever sent from here). From (the business mailbox) and the PDF
 * attachment cannot be changed: the attachment's file name is only shown.
 * Used by components/quote/ShareSheet.tsx, pages/QuoteForm.tsx (after Issue & send by email), pages/OrderDetail.tsx (the PI) and
 * components/orders/DispatchCard.tsx (the tax invoice). Sending needs the same role and state as before: the API decides.
 */
import { useMutation, useQuery } from '@tanstack/react-query';
import { Paperclip } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, ErrorNote, Input, Sheet, Spinner, Textarea, errorMessage, useToast } from '@/components/ui';
import { ApiError, api } from '@/lib/api';
import type { EmailDraft, SendResult } from '@/lib/types';
import { t } from '@/strings';

const s = t.composer;
const MAX_CC = 5;
/** The app's usual address check; the API checks again. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Anything that would make one address several. */
const SEPARATOR = /[\s,;<>"]/;
const EMPTY = { to: '', cc: '', subject: '', body: '' };

/** The CC text as a list of addresses (commas or semicolons; blanks dropped). */
const ccList = (text: string): string[] => text.split(/[,;]/).map((a) => a.trim()).filter(Boolean);

/** The messages of what is missing or not valid, per field (empty when it can be sent). */
function check(f: { to: string; cc: string; subject: string; body: string }): Record<string, string> {
  const e: Record<string, string> = {};
  const to = f.to.trim();
  if (!to) e.to = s.needTo;
  else if (SEPARATOR.test(to)) e.to = s.oneTo;
  else if (!EMAIL.test(to)) e.to = s.badAddress(to);
  const cc = ccList(f.cc);
  const bad = cc.find((a) => SEPARATOR.test(a) || !EMAIL.test(a));
  if (bad) e.cc = s.badAddress(bad);
  else if (cc.length > MAX_CC) e.cc = s.tooManyCc;
  if (!f.subject.trim()) e.subject = s.needSubject;
  if (!f.body.trim()) e.body = s.needBody;
  return e;
}

/**
 * @param props.open / onClose — shown or not; Cancel, Escape or a tap outside closes it without sending.
 * @param props.title — the document as the title names it, e.g. "JMPI/26-27/0004" (shown as "E-mail JMPI/26-27/0004").
 * @param props.draftPath — the GET …/email route of the document. @param props.sendPath — its POST …/send route.
 * @param props.extra — fields the send route also needs (the quote's `{ channel: 'email' }`).
 * @param props.onSent — after a successful send (the sheet closes itself), e.g. to refresh the page.
 * @param props.onCancel — when closed without sending (QuoteForm says "issued, not sent"); defaults to onClose.
 */
export function DocumentEmailSheet({ open, onClose, title, draftPath, sendPath, extra, onSent, onCancel }: {
  open: boolean;
  onClose: () => void;
  title: string;
  draftPath: string;
  sendPath: string;
  extra?: Record<string, unknown>;
  onSent?: (r: SendResult) => void;
  onCancel?: () => void;
}) {
  // the template, asked for every time the sheet opens (nothing is kept between openings)
  const draft = useQuery({ queryKey: ['email-draft', draftPath], queryFn: () => api.get<EmailDraft>(draftPath), enabled: open, staleTime: 0, gcTime: 0, refetchOnWindowFocus: false });
  const cancel = onCancel ?? onClose;
  const toast = useToast();
  const [f, setF] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const fromDraft = (d: EmailDraft | undefined) => (d ? { to: d.to ?? '', cc: d.cc.join(', '), subject: d.subject, body: d.body } : EMPTY);
  // the fields start from the template each time it arrives and each time the sheet opens (edits are not kept after Cancel)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setF(fromDraft(draft.data)); setErrors({}); setFailure(null); }, [open, draft.data, draft.dataUpdatedAt]);
  const set = (k: keyof typeof EMPTY) => (v: string) => { setF((x) => ({ ...x, [k]: v })); setErrors((e) => ({ ...e, [k]: '' })); setFailure(null); };

  const send = useMutation({
    mutationFn: () => api.post<SendResult>(sendPath, { ...extra, to: f.to.trim(), cc: ccList(f.cc), subject: f.subject.trim(), body: f.body }),
    onSuccess: (r) => { toast(s.sentTo(r.to, r.cc?.length ?? 0)); onSent?.(r); onClose(); },
    onError: (e) => {
      // the API names the field that is wrong (a missing buyer address comes back on `email`: that is the To field here)
      const fields = e instanceof ApiError && e.fields ? e.fields : {};
      const mapped: Record<string, string> = {};
      for (const [k, v] of Object.entries(fields)) mapped[k === 'email' ? 'to' : k] = v;
      setErrors(mapped);
      setFailure(errorMessage(e));
    },
  });
  const go = () => {
    const e = check(f);
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    setFailure(null);
    send.mutate();
  };

  return (
    <Sheet
      open={open} onClose={cancel} title={s.title(title)} wide
      footer={
        <div className="space-y-2">
          {failure && <p role="alert" className="text-sm text-danger-ink">{failure}</p>}
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={cancel} disabled={send.isPending}>{s.cancel}</Button>
            <Button className="flex-[2]" loading={send.isPending} disabled={!draft.data} onClick={go}>{s.send}</Button>
          </div>
        </div>
      }
    >
      {draft.isLoading && <Spinner label={s.loading} />}
      {draft.isError && <ErrorNote error={draft.error} onRetry={() => void draft.refetch()} />}
      {draft.data && (
        <div className="space-y-3">
          <p className="text-sm text-ink-muted">{s.fromLine}</p>
          <Input label={s.to} type="email" inputMode="email" autoComplete="off" value={f.to} maxLength={254} error={errors.to || undefined} onChange={(e) => set('to')(e.target.value)} />
          <Input label={s.cc} optional hint={s.ccHint} inputMode="email" autoComplete="off" value={f.cc} maxLength={1300} error={errors.cc || undefined} onChange={(e) => set('cc')(e.target.value)} />
          <Input label={s.subject} value={f.subject} maxLength={200} error={errors.subject || undefined} onChange={(e) => set('subject')(e.target.value)} />
          <Textarea label={s.body} hint={s.bodyHint} value={f.body} rows={12} maxLength={10000} error={errors.body || undefined} onChange={(e) => set('body')(e.target.value)} />
          <div className="flex min-w-0 items-start gap-2 rounded-lg bg-surface-muted px-3 py-2 text-sm text-ink">
            <Paperclip className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" aria-hidden />
            <span className="min-w-0 break-all"><span className="font-bold text-ink-muted">{s.attachment}: </span>{draft.data.attachment}</span>
          </div>
          <button type="button" className="tap text-sm font-semibold text-ink-secondary underline" onClick={() => { setF(fromDraft(draft.data)); setErrors({}); setFailure(null); }}>{s.reset}</button>
        </div>
      )}
    </Sheet>
  );
}
