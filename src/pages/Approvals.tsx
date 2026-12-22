/**
 * Inbox & approvals (route `/approvals`, the design's Inbox screen): everything waiting for an OK, with tabs Needs OK / Quotes / E-mails.
 * The approval queue: Each card is a draft quotation (new, or a revision) that someone, or Claude,
 * sent for approval: buyer, who sent it, the lines and totals exactly as the API worked them out, terms. An administrator approves it
 * (issue only, or issue and e-mail to the buyer) or returns it with a note; the sender can take it back.
 * The e-mails waiting for approval are listed below the quotations (components/emails/EmailQueue.tsx).
 * API: GET /approvals (key ['approvals']); POST /quotes/:id/approve { send }; POST /quotes/:id/return { note }.
 * Every money figure is shown as the API sent it (money() only formats). Approving cannot be undone, so it asks first.
 */
import { useMutation, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { Button, Card, EmptyState, ErrorNote, PageHeader, Sheet, Spinner, Textarea, errorMessage, useToast } from '@/components/ui';
import { EmailQueue } from '@/components/emails/EmailQueue';
import { useInvalidateQuote } from '@/components/quote/shared';
import { hasRoute } from '@/lib/config';
import { api } from '@/lib/api';
import { date, money } from '@/lib/format';
import type { ApprovalRow, QuoteDetail } from '@/lib/types';
import { t } from '@/strings';

const a = t.approvals;
type Pending = { row: ApprovalRow; action: 'send' | 'issue' | 'return' } | null;

/** A short "1 Dec 2026, 10:42" for when it was sent. */
const when = (iso: string) => `${date(iso)}, ${new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })}`;
const label = (r: ApprovalRow) => (r.draft && r.draft.revision > 0 ? `${r.quote_no ?? ''} ${a.revision(r.draft.revision)}`.trim() : a.draft);

export default function Approvals() {
  const { isAdmin, me } = useAuth();
  const toast = useToast();
  const invalidate = useInvalidateQuote();
  const [pending, setPending] = useState<Pending>(null);
  const [note, setNote] = useState('');
  const [tab, setTab] = useState<'all' | 'quotes' | 'emails'>('all');
  const mailCount = useQuery({ queryKey: ['emails', 'queue'], queryFn: () => api.get<{ data: { status: string }[]; total: number }>('/emails'), enabled: hasRoute('GET', '/emails') }).data?.data.filter((m) => m.status === 'pending').length ?? 0;
  const q = useQuery({ queryKey: ['approvals'], queryFn: () => api.get<{ data: ApprovalRow[]; total: number }>('/approvals') });

  const close = () => { setPending(null); setNote(''); };
  const act = useMutation({
    mutationFn: async (p: NonNullable<Pending>) => {
      if (p.action === 'return') return { kind: 'return' as const, out: await api.post<QuoteDetail>(`/quotes/${p.row.id}/return`, note.trim() ? { note: note.trim() } : {}) };
      return { kind: p.action, out: await api.post<QuoteDetail & { email: { status: 'sent'; to: string } | { status: 'not_sent'; error: string } | null }>(`/quotes/${p.row.id}/approve`, { send: p.action === 'send' }) };
    },
    onSuccess: ({ kind, out }) => {
      invalidate(out.id);
      if (kind === 'return') toast(a.returned);
      else {
        const number = out.number ?? '';
        const email = (out as { email?: { status: string; to?: string; error?: string } | null }).email;
        if (email?.status === 'sent') toast(a.approvedSent(number, email.to ?? ''));
        else if (email?.status === 'not_sent') toast(a.sendFailed(email.error ?? ''), 'error');
        else toast(a.approved(number));
      }
      close();
    },
    onError: (e) => { toast(errorMessage(e), 'error'); close(); },
  });

  const rows = q.data?.data ?? [];
  return (
    <div className="space-y-4">
      <PageHeader title={a.title} subtitle={a.subtitle} />
      {!isAdmin && <p className="text-sm text-fg-muted">{a.adminOnly}</p>}
      <div role="tablist" aria-label={a.title} className="flex flex-wrap gap-1.5">
        {([['all', a.tabAll, rows.length + mailCount], ['quotes', a.tabQuotes, rows.length], ['emails', a.tabEmails, mailCount]] as const).map(([k, l, n]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={clsx('tap rounded-full px-4 text-sm font-semibold', tab === k ? 'bg-brandgreen text-white' : 'border border-line bg-surface text-ink-secondary hover:bg-surface-hover')}>{l} · {n}</button>
        ))}
      </div>
      {tab !== 'emails' && <>
      <h2 className="text-lg font-semibold text-fg">{t.emails.sectionQuotes}</h2>
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : !rows.length ? (
        <EmptyState title={a.empty}>{a.emptyHint}</EmptyState>
      ) : rows.map((r) => (
        <Card key={r.id} className="space-y-3 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <Link to={`/quotes/${r.id}`} className="text-base font-semibold text-fg hover:underline">{r.buyer_name}</Link>
              <div className="text-sm text-fg-muted">{label(r)} · <Link to={`/buyers/${r.buyer_id}`} className="text-crm-blue hover:underline">{a.buyerLink}</Link>{[r.buyer_country, r.buyer_email ?? a.noEmail].filter(Boolean).map((x) => ` · ${x}`).join('')}</div>
              {r.approval && <div className="text-sm text-fg-muted">{a.sentBy(r.approval.submitted_by_name, when(r.approval.submitted_at))}</div>}
              {r.approval?.note && <p className="mt-1 text-sm text-fg">“{r.approval.note}”</p>}
            </div>
            <div className="text-right">
              <div className="text-lg font-semibold tabular-nums text-fg">{money(r.draft?.grand_total ?? r.grand_total, r.draft?.currency ?? r.currency)}</div>
              <div className="text-xs text-fg-muted">{a.total}</div>
            </div>
          </div>

          {r.draft && (
            <>
              <table className="rt w-full text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-fg-muted"><tr>
                  <th className="py-1 font-medium">{a.colProduct}</th><th className="py-1 text-right font-medium">{a.colQty}</th><th className="py-1 text-right font-medium">{a.colRate}</th><th className="py-1 text-right font-medium">{a.colAmount}</th>
                </tr></thead>
                <tbody className="divide-y divide-line">{r.draft.lines.map((l, i) => (
                  <tr key={i}>
                    <td className="py-1.5">{l.product_name}{l.grade ? ` – ${l.grade}` : ''}{l.packing ? <span className="block text-xs text-fg-muted">{l.packing}</span> : null}</td>
                    <td className="py-1.5 text-right tabular-nums">{l.quantity.replace(/\.?0+$/, '')} {l.unit}</td>
                    <td className="py-1.5 text-right tabular-nums">{money(l.rate, r.draft!.currency)}</td>
                    <td className="py-1.5 text-right tabular-nums">{money(l.amount, r.draft!.currency)}</td>
                  </tr>
                ))}</tbody>
              </table>
              <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
                {r.draft.incoterm && <div><dt className="inline text-fg-muted">{a.basis}: </dt><dd className="inline">{[r.draft.incoterm, r.draft.port_discharge || r.draft.port_loading].filter(Boolean).join(' ')}</dd></div>}
                {r.draft.payment_terms && <div><dt className="inline text-fg-muted">{a.payment}: </dt><dd className="inline">{r.draft.payment_terms}</dd></div>}
                {r.draft.delivery_time && <div><dt className="inline text-fg-muted">{a.delivery}: </dt><dd className="inline">{r.draft.delivery_time}</dd></div>}
                {r.draft.container_count && r.draft.container_type && <div><dt className="inline text-fg-muted">{a.container}: </dt><dd className="inline">{r.draft.container_count} x {r.draft.container_type}</dd></div>}
                <div className="text-fg-muted">{a.validity(r.draft.validity_days)}</div>
              </dl>
            </>
          )}

          <div className="flex flex-wrap gap-2">
            {isAdmin && <Button disabled={!r.buyer_email} onClick={() => setPending({ row: r, action: 'send' })}>{a.approveSend}</Button>}
            {isAdmin && <Button variant="secondary" onClick={() => setPending({ row: r, action: 'issue' })}>{a.approveOnly}</Button>}
            {/* the API lets only an administrator or the person who sent it take it off the queue */}
            {(isAdmin || !r.approval?.submitted_by || r.approval.submitted_by === me?.id) && <Button variant="secondary" onClick={() => setPending({ row: r, action: 'return' })}>{isAdmin ? a.giveBack : a.takeBack}</Button>}
            <Link to={`/quotes/${r.id}/edit`} className="tap inline-flex items-center rounded-md px-3 py-2 text-sm font-medium text-accent hover:underline">{a.open}</Link>
          </div>
        </Card>
      ))}
      </>}

      {tab !== 'quotes' && hasRoute('GET', '/emails') && <EmailQueue />}

      <Sheet
        open={pending !== null} onClose={close}
        title={pending?.action === 'return' ? a.returnTitle : pending?.action === 'send' ? a.confirmTitle : a.confirmIssueTitle}
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={close} disabled={act.isPending}>{t.common.cancel}</Button>
            <Button className="flex-[2]" loading={act.isPending} onClick={() => pending && act.mutate(pending)}>{pending?.action === 'return' ? a.returnConfirm : a.confirm}</Button>
          </div>
        }
      >
        {pending?.action === 'return' ? (
          <Textarea label={a.returnNote} hint={a.returnHint} value={note} maxLength={1000} rows={3} onChange={(e) => setNote(e.target.value)} />
        ) : pending ? (
          <p className="text-base text-fg-secondary">
            {pending.action === 'send'
              ? a.confirmText(`${pending.row.buyer_name}, ${money(pending.row.draft?.grand_total ?? pending.row.grand_total, pending.row.draft?.currency ?? pending.row.currency)}`, pending.row.buyer_email ?? '')
              : a.confirmIssueText(`${pending.row.buyer_name}, ${money(pending.row.draft?.grand_total ?? pending.row.grand_total, pending.row.draft?.currency ?? pending.row.currency)}`)}
          </p>
        ) : null}
      </Sheet>
    </div>
  );
}
