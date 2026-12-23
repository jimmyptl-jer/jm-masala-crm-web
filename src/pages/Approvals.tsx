/**
 * Inbox & approvals (route `/approvals`, the design's Inbox screen): everything waiting for an OK, with tabs Needs OK / Quotes / E-mails.
 * Wide screens (lg and up) show two panes like the canvas: the list on the left, the selected draft on the right. Phones and narrow
 * screens show the cards one under the other ("Ready to send").
 * A quotation card is a draft (new, or a revision) that someone, or Claude, sent for approval: buyer, who sent it, the lines and totals
 * exactly as the API worked them out, terms. An administrator approves it (issue only, or issue and e-mail to the buyer) or returns it
 * with a note; the sender can take it back. E-mails waiting for approval come from components/emails/EmailQueue.tsx.
 * API: GET /approvals (key ['approvals']); POST /quotes/:id/approve { send }; POST /quotes/:id/return { note }; GET /emails and the
 * e-mail actions through EmailCard. Every money figure is shown as the API sent it (moneyShort() for amounts, money() for per-unit rates; both only format). Approving cannot be undone,
 * so it asks first.
 */
import { useMutation, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { Button, Card, Chip, EmptyState, ErrorNote, PageHeader, Sheet, Spinner, Textarea, errorMessage, useToast } from '@/components/ui';
import { EmailCard, EmailQueue, useEmailQueue } from '@/components/emails/EmailQueue';
import { useInvalidateQuote, useMediaQuery } from '@/components/quote/shared';
import { hasRoute } from '@/lib/config';
import { api } from '@/lib/api';
import { date, dateTime, money, moneyShort, qty } from '@/lib/format';
import { useSettings } from '@/lib/hooks';
import type { ApprovalRow, BuyerEmail, QuoteDetail } from '@/lib/types';
import { t } from '@/strings';

const a = t.approvals;
type Action = 'send' | 'issue' | 'return';
type Pending = { row: ApprovalRow; action: Action } | null;
type Tab = 'all' | 'quotes' | 'emails';
type Item = { key: string; kind: 'quote'; row: ApprovalRow } | { key: string; kind: 'email'; e: BuyerEmail };

/** A short "1 Dec 2026, 10:42" for when it was sent. */
const when = (iso: string) => `${date(iso)}, ${new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })}`;
const label = (r: ApprovalRow) => (r.draft && r.draft.revision > 0 ? `${r.quote_no ?? ''} ${a.revision(r.draft.revision)}`.trim() : a.draft);
const total = (r: ApprovalRow) => moneyShort(r.draft?.grand_total ?? r.grand_total, r.draft?.currency ?? r.currency);

/**
 * One quotation waiting for approval: buyer (linked), the draft (linked to the quote), who sent it and the note, the API's total, the
 * lines (quantity with unit, rate per unit, amount), terms, and the actions. `onAction` opens the confirm sheet.
 */
function QuoteCard({ r, isAdmin, meId, onAction }: { r: ApprovalRow; isAdmin: boolean; meId: string | undefined; onAction: (row: ApprovalRow, action: Action) => void }) {
  // the waiting draft is issued valid Settings `quote_validity_hours` from that moment (23 Dec 2026); days only when the API has no hours
  const hours = useSettings().data?.quote_validity_hours;
  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <Link to={`/buyers/${r.buyer_id}`} className="break-words text-base font-bold text-ink hover:text-paprika hover:underline">{r.buyer_name}</Link>
          <div className="break-words text-sm text-ink-muted">
            <Link to={`/quotes/${r.id}`} className="font-bold text-paprika hover:underline">{label(r)}</Link>
            {[r.buyer_country, r.buyer_email ?? a.noEmail].filter(Boolean).map((x) => ` · ${x}`).join('')}
          </div>
          {r.approval && <div className="text-sm text-ink-muted">{a.sentBy(r.approval.submitted_by_name, when(r.approval.submitted_at))}</div>}
          {r.approval?.note && <p className="mt-1 break-words text-sm text-ink">“{r.approval.note}”</p>}
        </div>
        <div className="text-right">
          <div className="text-lg font-bold tabular-nums text-ink">{total(r)}</div>
          <div className="text-xs text-ink-muted">{a.total}</div>
        </div>
      </div>

      {r.draft && (
        <>
          <table className="rt w-full text-left text-sm">
            <thead className="text-xs font-bold text-ink-muted"><tr className="border-b-[1.5px] border-line-strong">
              <th className="py-1.5">{a.colProduct}</th><th className="py-1.5 text-right">{a.colQty}</th><th className="py-1.5 text-right">{a.colRate}</th><th className="py-1.5 text-right">{a.colAmount}</th>
            </tr></thead>
            <tbody className="divide-y divide-line-soft">{r.draft.lines.map((l, i) => (
              <tr key={i}>
                <td className="break-words py-1.5">{l.product_name}{l.grade ? ` – ${l.grade}` : ''}{l.packing ? <span className="block text-xs text-ink-muted">{l.packing}</span> : null}</td>
                <td className="py-1.5 text-right tabular-nums">{qty(l.quantity)} {l.unit}</td>
                <td className="py-1.5 text-right tabular-nums">{money(l.rate, r.draft!.currency)}/{l.unit}</td>
                <td className="py-1.5 text-right tabular-nums">{moneyShort(l.amount, r.draft!.currency)}</td>
              </tr>
            ))}</tbody>
          </table>
          <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
            {r.draft.incoterm && <div><dt className="inline text-ink-muted">{a.basis}: </dt><dd className="inline">{[r.draft.incoterm, r.draft.port_discharge || r.draft.port_loading].filter(Boolean).join(' ')}</dd></div>}
            {r.draft.payment_terms && <div><dt className="inline text-ink-muted">{a.payment}: </dt><dd className="inline">{r.draft.payment_terms}</dd></div>}
            {r.draft.delivery_time && <div><dt className="inline text-ink-muted">{a.delivery}: </dt><dd className="inline">{r.draft.delivery_time}</dd></div>}
            {r.draft.container_count && r.draft.container_type && <div><dt className="inline text-ink-muted">{a.container}: </dt><dd className="inline">{r.draft.container_count} x {r.draft.container_type}</dd></div>}
            <div className="text-ink-muted">{hours ? a.validityHours(hours) : a.validity(r.draft.validity_days)}</div>
          </dl>
        </>
      )}

      <div className="flex flex-wrap gap-2">
        {isAdmin && <Button disabled={!r.buyer_email} onClick={() => onAction(r, 'send')}>{a.approveSend}</Button>}
        {isAdmin && <Button variant="secondary" onClick={() => onAction(r, 'issue')}>{a.approveOnly}</Button>}
        {/* the API lets only an administrator or the person who sent it take it off the queue */}
        {(isAdmin || !r.approval?.submitted_by || r.approval.submitted_by === meId) && <Button variant="secondary" onClick={() => onAction(r, 'return')}>{isAdmin ? a.giveBack : a.takeBack}</Button>}
        <Link to={`/quotes/${r.id}/edit`} className="tap inline-flex min-h-[44px] items-center rounded-md px-3 text-sm font-bold text-paprika hover:underline">{a.open}</Link>
      </div>
    </Card>
  );
}

export default function Approvals() {
  const { isAdmin, me } = useAuth();
  const toast = useToast();
  const invalidate = useInvalidateQuote();
  const wide = useMediaQuery('(min-width: 1024px)');
  const [pending, setPending] = useState<Pending>(null);
  const [note, setNote] = useState('');
  const [tab, setTab] = useState<Tab>('all');
  const [selected, setSelected] = useState<string | null>(null);
  const emailsOn = hasRoute('GET', '/emails');
  const mails = useEmailQueue();
  const mailRows = mails.data?.data ?? [];
  const mailCount = mailRows.filter((m) => m.status === 'pending').length;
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
  const onAction = (row: ApprovalRow, action: Action) => setPending({ row, action });

  // the list for the two-pane layout, filtered by the tab; the selection falls back to the first item
  const items: Item[] = [
    ...(tab !== 'emails' ? rows.map((row) => ({ key: `q:${row.id}`, kind: 'quote' as const, row })) : []),
    ...(tab !== 'quotes' && emailsOn ? mailRows.map((e) => ({ key: `e:${e.id}`, kind: 'email' as const, e })) : []),
  ];
  const current = items.find((i) => i.key === selected) ?? items[0];
  const listPending = (tab !== 'emails' && q.isPending) || (tab !== 'quotes' && emailsOn && mails.isPending);
  const listError = (tab !== 'emails' && q.error) || (tab !== 'quotes' && emailsOn && mails.error) || null;

  return (
    <div className="space-y-4">
      <PageHeader title={a.title} subtitle={a.subtitle} />
      {!isAdmin && <p className="text-sm text-ink-muted">{a.adminOnly}</p>}
      <div role="tablist" aria-label={a.title} className="flex flex-wrap gap-1.5">
        {([['all', a.tabAll, rows.length + mailCount], ['quotes', a.tabQuotes, rows.length], ['emails', a.tabEmails, mailCount]] as const).map(([k, l, n]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={clsx('inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-sm font-bold', tab === k ? 'bg-paprika text-white' : 'border border-line bg-surface text-ink-secondary hover:bg-surface-hover')}>
            {l}<span className={clsx('tabular-nums', tab === k ? 'text-white/85' : 'text-ink-muted')}>{n}</span>
          </button>
        ))}
      </div>

      {wide ? (
        /* two panes: list left, the selected draft right */
        listPending ? <Spinner /> : listError ? <ErrorNote error={listError} onRetry={() => { void q.refetch(); if (emailsOn) void mails.refetch(); }} /> : !items.length ? (
          tab === 'emails' && !emailsOn ? <p className="text-sm text-ink-muted">{a.emailsOff}</p> : <EmptyState title={a.empty}>{a.emptyHint}</EmptyState>
        ) : (
          <div className="grid grid-cols-[minmax(280px,360px)_minmax(0,1fr)] items-start gap-4">
            <nav aria-label={a.listLabel} className="overflow-hidden rounded-xl border border-line bg-surface">
              <ul className="divide-y divide-line-soft">
                {items.map((it) => {
                  const on = current?.key === it.key;
                  return (
                    <li key={it.key}>
                      <button type="button" aria-current={on ? 'true' : undefined} onClick={() => setSelected(it.key)}
                        className={clsx('block w-full min-h-[44px] px-4 py-3 text-left transition-colors', on ? 'bg-paprika-50' : 'hover:bg-surface-hover')}>
                        <div className="flex items-start justify-between gap-2">
                          <span className="min-w-0 break-words text-sm font-bold text-ink">{it.kind === 'quote' ? it.row.buyer_name : (it.e.buyer_name ?? it.e.to)}</span>
                          <Chip tone={it.kind === 'quote' ? 'paprika' : it.e.status === 'failed' ? 'danger' : 'info'} caps>{it.kind === 'quote' ? a.kindQuote : a.kindEmail}</Chip>
                        </div>
                        <p className="mt-0.5 break-words text-[13px] text-ink-secondary">{it.kind === 'quote' ? `${label(it.row)} · ${total(it.row)}` : it.e.subject}</p>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          {it.kind === 'quote' ? (it.row.approval ? a.sentBy(it.row.approval.submitted_by_name, when(it.row.approval.submitted_at)) : '') : t.emails.writtenBy(it.e.created_by_name, dateTime(it.e.created_at))}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>
            <section aria-live="polite" className="min-w-0">
              {!current ? <p className="text-sm text-ink-muted">{a.pickOne}</p>
                : current.kind === 'quote' ? <QuoteCard key={current.key} r={current.row} isAdmin={isAdmin} meId={me?.id} onAction={onAction} />
                : <EmailCard key={current.key} e={current.e} className="space-y-3 p-4" />}
            </section>
          </div>
        )
      ) : (
        /* phones and narrow screens: the cards one under the other */
        <>
          {tab !== 'emails' && <>
            <h2 className="text-lg font-bold text-ink">{t.emails.sectionQuotes}</h2>
            {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : !rows.length ? (
              <EmptyState title={a.empty}>{a.emptyHint}</EmptyState>
            ) : rows.map((r) => <QuoteCard key={r.id} r={r} isAdmin={isAdmin} meId={me?.id} onAction={onAction} />)}
          </>}
          {tab !== 'quotes' && emailsOn && <EmailQueue />}
        </>
      )}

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
          <p className="text-base text-ink-secondary">
            {pending.action === 'send'
              ? a.confirmText(`${pending.row.buyer_name}, ${total(pending.row)}`, pending.row.buyer_email ?? '')
              : a.confirmIssueText(`${pending.row.buyer_name}, ${total(pending.row)}`)}
          </p>
        ) : null}
      </Sheet>
    </div>
  );
}
