/**
 * Payments card of the order page (the Deal page of the design): what the PI asks for, what is received, what the buyer reported and the
 * balance (all worked out by the API), every payment with its proof, and the actions. Sales and accounts record a payment the buyer reports
 * and add the payment advice (canRecordPayments); accounts and administrators mark it received (seen in the bank) or reject it with a reason,
 * or record a payment as received straight away (canConfirmPayments). Never shown to warehouse (no money). Amounts on screen with
 * moneyShort (no decimals); nothing is added up here. A received payment has a "Receipt" for accounts and administrators: it opens the
 * print preview, and the API numbers the receipt the first time, so the order is then refreshed to show the number.
 * A received payment can be corrected by accounts and administrators ("Edit": the fields plus a required reason, then a confirm); it stays
 * received, the API keeps the figures before, and the row shows "Edited" with who, when and why. Rejected payments never change.
 * API: POST /orders/:id/payments, PUT /orders/:id/payments/:pid, POST .../receive, POST .../reject, POST .../correct, PUT and GET .../proof,
 * GET .../receipt/{document,pdf}.
 */
import clsx from 'clsx';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Paperclip, Printer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, Card, ConfirmDialog, Input, Select, Sheet, Textarea, errorMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { hasRoute, PROBE_ID } from '@/lib/config';
import { date, dateTime, moneyShort, todayIST } from '@/lib/format';
import type { Payment, PaymentKind, PaymentMode, PaymentsBlock } from '@/lib/types';
import { t } from '@/strings';
import { LetterheadPrintSheet } from './LetterheadPrintSheet';
import { bankLabel, useBankAccounts } from '@/lib/receivables';
import { rcv } from '@/strings/receivables';

const s = t.payments;
const KINDS: PaymentKind[] = ['advance', 'balance', 'other'];
const MODES: PaymentMode[] = ['neft', 'rtgs', 'imps', 'upi', 'cheque', 'tt', 'lc', 'cash', 'other'];
/** Badge colours per payment state and per order payment status. */
export const PAY_TONE: Record<string, string> = {
  reported: 'bg-warning-bg text-warning-ink', received: 'bg-success-bg text-success-ink', rejected: 'bg-danger-bg text-danger-ink',
  unpaid: 'bg-danger-bg text-danger-ink', part_paid: 'bg-warning-bg text-warning-ink', paid: 'bg-success-bg text-success-ink', overpaid: 'bg-info-bg text-info-ink', not_due: 'bg-surface-muted text-ink-muted',
};

/**
 * @param props.orderId — the order. @param props.block — its payments from GET /orders/:id. @param props.canConfirm — may mark received /
 * reject (lib/roles.ts canConfirmPayments). @param props.canRecord — may record and correct payments (canRecordPayments). @param props.issued —
 * the PI is issued (payments only then). @param props.canReceipt — may print the receipt of a received payment (canPrintReceipt).
 */
export function PaymentsCard({ orderId, block, canConfirm, canRecord, issued, canReceipt = false }: { orderId: string; block: PaymentsBlock; canConfirm: boolean; canRecord: boolean; issued: boolean; canReceipt?: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState<Payment | 'new' | null>(null);
  const [reject, setReject] = useState<Payment | null>(null);
  // "Seen in bank" marks money received: asked first (owner's UI rules)
  const [receive, setReceive] = useState<Payment | null>(null);
  // the books' fields of "seen in bank": the bank account and, for a USD PI, the rupees credited
  const [recvBooks, setRecvBooks] = useState<BooksValue>({ bank: '', inr: '' });
  const [reason, setReason] = useState('');
  // the payment whose receipt is in the print preview (its id: the row is re-read after the refresh that brings the receipt number)
  const [receiptId, setReceiptId] = useState<string | null>(null);
  // the received payment being corrected (accounts, administrators)
  const [correcting, setCorrecting] = useState<Payment | null>(null);
  const sum = block.summary;
  // every screen that shows this payment: the deal, Payments, Today, the buyer, Dispatch (paid check)
  const done = () => { for (const k of ['orders', 'payments', 'dashboard', 'buyers', 'dispatch']) void qc.invalidateQueries({ queryKey: [k] }); };
  const decide = useMutation({
    mutationFn: (a: { p: Payment; to: 'receive' | 'reject' }) => api.post(`/orders/${orderId}/payments/${a.p.id}/${a.to}`, a.to === 'reject' ? { reason } : booksBody(recvBooks, sum.currency, false)),
    onSuccess: (_r, a) => { done(); toast(a.to === 'receive' ? s.receivedToast : s.rejectedToast); setReject(null); setReceive(null); setReason(''); setRecvBooks({ bank: '', inr: '' }); },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  const can = canRecord && hasRoute('POST', `/orders/${PROBE_ID}/payments`);
  const confirmOk = canConfirm && hasRoute('POST', `/orders/${PROBE_ID}/payments/${PROBE_ID}/receive`);
  const correctOk = canConfirm && hasRoute('POST', `/orders/${PROBE_ID}/payments/${PROBE_ID}/correct`);
  // the receipt of a received payment: accounts and administrators
  const receiptOk = canReceipt && hasRoute('GET', `/orders/${PROBE_ID}/payments/${PROBE_ID}/receipt/document`) && hasRoute('GET', `/orders/${PROBE_ID}/payments/${PROBE_ID}/receipt/pdf`);
  const receiptOf = receiptId ? block.data.find((x) => x.id === receiptId) ?? null : null;

  return (
    <Card className="p-4 md:px-5 md:py-[18px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-ink">{s.title}</h2>
        <span className={clsx('rounded-md px-2 py-1 text-[11px] font-bold uppercase tracking-[0.06em]', PAY_TONE[sum.status])}>{s.status[sum.status]}</span>
      </div>
      {issued ? (
        <>
          {/* received vs still due, both from the API (PI side panel of the design) */}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="min-w-0 rounded-lg bg-success-bg px-3 py-2.5"><div className="text-xs font-semibold text-success-ink">{s.received}</div><div className="mt-0.5 break-words text-base font-bold tabular-nums text-success-ink">{moneyShort(sum.received, sum.currency)}</div></div>
            <div className={clsx('min-w-0 rounded-lg px-3 py-2.5', Number(sum.balance) > 0 ? 'bg-paprika-50' : 'bg-surface-muted')}><div className={clsx('text-xs font-semibold', Number(sum.balance) > 0 ? 'text-paprika-700' : 'text-ink-muted')}>{s.stillDue}</div><div className={clsx('mt-0.5 break-words text-base font-bold tabular-nums', Number(sum.balance) > 0 ? 'text-paprika' : 'text-ink')}>{moneyShort(sum.balance, sum.currency)}</div></div>
          </div>
          <dl className="mt-2 text-sm">
            <Row label={s.piTotal} value={moneyShort(sum.total, sum.currency)} />
            {Number(sum.reported) > 0 && <Row label={s.reported} value={moneyShort(sum.reported, sum.currency)} tone="warning" />}
          </dl>
        </>
      ) : <p className="mt-2 text-sm text-ink-muted">{s.notIssued}</p>}

      {block.data.length > 0 && (
        <ul className="mt-3 divide-y divide-line-soft border-t border-line-soft">
          {block.data.map((p) => (
            <li key={p.id} className="py-3 text-sm">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-bold tabular-nums text-ink">{moneyShort(p.amount, sum.currency)}</span>
                <span className="text-ink-muted">{s.kind[p.kind]} · {s.mode[p.mode]} · {date(p.date)}</span>
                <span className={clsx('ml-auto rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.06em]', PAY_TONE[p.status])}>{s.state[p.status]}</span>
              </div>
              <p className="mt-0.5 text-xs text-ink-muted">{[p.utr && s.utr(p.utr), p.bank, s.by(p.reported_by_name), p.decided_by_name && s.decidedBy(p.decided_by_name)].filter(Boolean).join(' · ')}</p>
              {p.rejected_reason && <p className="mt-0.5 text-xs text-danger-ink">{p.rejected_reason}</p>}
              {p.note && <p className="mt-0.5 text-xs text-ink-secondary">{p.note}</p>}
              {p.edits && p.edits.length > 0 && (
                <details className="mt-1 text-xs">
                  <summary className="cursor-pointer font-semibold text-warning-ink">{s.edited(p.edits.length)}</summary>
                  <ul className="mt-1 space-y-0.5 text-ink-muted">
                    {p.edits.map((e, i) => <li key={i}>{s.editLine(dateTime(e.at), e.by_name, e.reason, `${moneyShort(e.before.amount, sum.currency)}, ${date(e.before.date)}, ${s.mode[e.before.mode] ?? e.before.mode}${e.before.utr ? `, ${s.utr(e.before.utr)}` : ''}`)}</li>)}
                  </ul>
                </details>
              )}
              <div className="mt-2 flex flex-wrap gap-2">
                {p.proof && <button type="button" onClick={() => void api.openFile(p.proof!.url).catch((e) => toast(errorMessage(e), 'error'))} className="tap inline-flex items-center gap-1 text-xs font-semibold text-brandgreen hover:underline"><Paperclip className="h-3.5 w-3.5" aria-hidden />{p.proof.name}</button>}
                {p.status === 'reported' && can && <ProofButton orderId={orderId} p={p} onDone={done} />}
                {p.status === 'reported' && can && <Button variant="secondary" className="min-h-10 text-xs" onClick={() => setForm(p)}>{s.edit}</Button>}
                {p.status === 'reported' && confirmOk && <Button className="min-h-10 text-xs" onClick={() => setReceive(p)}>{s.markReceived}</Button>}
                {p.status === 'reported' && confirmOk && <Button variant="secondary" className="min-h-10 text-xs text-danger-ink" onClick={() => setReject(p)}>{s.reject}</Button>}
                {p.status === 'received' && correctOk && <Button variant="secondary" className="min-h-10 text-xs" onClick={() => setCorrecting(p)}>{s.correctReceived}</Button>}
                {p.status === 'received' && receiptOk && <Button variant="secondary" className="text-xs" onClick={() => setReceiptId(p.id)}><Printer className="h-4 w-4" aria-hidden />{p.receipt_no ? s.receiptNo(p.receipt_no) : s.receipt}</Button>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {issued && can && <Button className="mt-3 w-full" onClick={() => setForm('new')}>{s.add}</Button>}
      <p className="mt-2 text-xs text-ink-muted">{s.rule}</p>

      {correcting && <CorrectReceivedForm orderId={orderId} currency={sum.currency} payment={correcting} onClose={() => setCorrecting(null)}
        onSaved={(warnings) => { done(); setCorrecting(null); toast(s.corrected); for (const w of warnings) toast(w); }} />}
      {form && <PaymentForm orderId={orderId} currency={sum.currency} payment={form === 'new' ? null : form} canConfirm={confirmOk} onClose={() => setForm(null)} onSaved={() => { done(); setForm(null); toast(s.saved); }} />}
      <Sheet open={receive !== null} onClose={() => setReceive(null)} title={s.receiveTitle}
        footer={<div className="flex gap-2"><Button variant="secondary" className="flex-1" onClick={() => setReceive(null)}>{t.orders.cancel}</Button><Button className="flex-[2]" loading={decide.isPending} onClick={() => receive && decide.mutate({ p: receive, to: 'receive' })}>{s.markReceived}</Button></div>}>
        {receive && <p className="text-base text-ink-secondary">{s.receiveText(moneyShort(receive.amount, sum.currency), date(receive.date))}</p>}
        {receive && <div className="mt-3"><BooksFields value={recvBooks} onChange={setRecvBooks} currency={sum.currency} enabled={confirmOk} /></div>}
      </Sheet>
      {receiptOf && receiptOk && <LetterheadPrintSheet open onClose={() => setReceiptId(null)} title={receiptOf.receipt_no ?? s.receipt} docPath={`/orders/${orderId}/payments/${receiptOf.id}/receipt/document`}
        pdfPath={`/orders/${orderId}/payments/${receiptOf.id}/receipt/pdf`} fileName={receiptOf.receipt_no ?? `${s.receipt}-${receiptOf.id}`} onFirstLoad={() => void qc.invalidateQueries({ queryKey: ['orders', orderId] })} />}
      <Sheet open={reject !== null} onClose={() => setReject(null)} title={s.rejectTitle}
        footer={<Button className="w-full" loading={decide.isPending} disabled={!reason.trim()} onClick={() => reject && decide.mutate({ p: reject, to: 'reject' })}>{s.reject}</Button>}>
        <Textarea label={s.rejectReason} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Sheet>
    </Card>
  );
}

function Row({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: 'warning' }) {
  return (
    <div className="flex justify-between gap-3 border-t border-line-soft py-2 first:border-t-0">
      <dt className="text-ink-muted">{label}</dt>
      <dd className={clsx('tabular-nums', strong ? 'font-bold text-ink' : tone === 'warning' ? 'font-semibold text-warning-ink' : 'text-ink')}>{value}</dd>
    </div>
  );
}

/** Attaches the payment advice (image or PDF, up to 5 MB). */
function ProofButton({ orderId, p, onDone }: { orderId: string; p: Payment; onDone: () => void }) {
  const toast = useToast();
  const up = useMutation({
    mutationFn: (f: File) => api.putFile(`/orders/${orderId}/payments/${p.id}/proof`, f),
    onSuccess: () => { onDone(); toast(s.proofSaved); },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  return (
    <label className={clsx('tap inline-flex cursor-pointer items-center gap-1 rounded-lg border border-line px-3 text-xs font-semibold text-ink-secondary hover:bg-surface-hover', up.isPending && 'opacity-60')}>
      <Paperclip className="h-3.5 w-3.5" aria-hidden />{p.proof ? s.replaceProof : s.addProof}
      <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" disabled={up.isPending}
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; if (f.size > 5 * 1024 * 1024) { toast(s.tooBig, 'error'); return; } up.mutate(f); }} />
    </label>
  );
}

/** Record or correct a payment. Accounts and administrators (canConfirm) may tick "seen in the bank" to record it as received at once. */
function PaymentForm({ orderId, currency, payment, canConfirm, onClose, onSaved }: { orderId: string; currency: string; payment: Payment | null; canConfirm: boolean; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ kind: payment?.kind ?? 'advance', amount: payment?.amount ?? '', date: payment?.date ?? todayIST(), mode: payment?.mode ?? 'neft', utr: payment?.utr ?? '', bank: payment?.bank ?? '', note: payment?.note ?? '', received: false });
  const [books, setBooks] = useState<BooksValue>({ bank: payment?.bank_account_id ?? '', inr: payment?.inr_amount ?? '' });
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () => {
      const body = { kind: f.kind, amount: f.amount.trim(), date: f.date, mode: f.mode, utr: f.utr.trim() || null, bank: f.bank.trim() || null, note: f.note.trim() || null, ...(canConfirm ? booksBody(books, currency, true) : {}) };
      return payment ? api.put(`/orders/${orderId}/payments/${payment.id}`, body) : api.post(`/orders/${orderId}/payments`, { ...body, received: canConfirm && f.received });
    },
    onSuccess: onSaved,
    onError: (e) => { setError(errorMessage(e)); setFields((e as { fields?: Record<string, string> }).fields ?? {}); },
  });
  return (
    <Sheet open onClose={onClose} title={payment ? s.editTitle : s.addTitle} footer={<Button className="w-full" loading={save.isPending} onClick={() => { setError(null); setFields({}); save.mutate(); }}>{s.save}</Button>}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <Select label={s.kindLabel} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as PaymentKind })}>{KINDS.map((k) => <option key={k} value={k}>{s.kind[k]}</option>)}</Select>
          <Input label={`${s.amount} (${currency})`} inputMode="decimal" value={f.amount} error={fields.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
          <Input label={s.date} type="date" max={todayIST()} value={f.date} error={fields.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
          <Select label={s.modeLabel} value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value as PaymentMode })}>{MODES.map((m) => <option key={m} value={m}>{s.mode[m]}</option>)}</Select>
        </div>
        <Input label={s.utrLabel} optional value={f.utr} error={fields.utr} onChange={(e) => setF({ ...f, utr: e.target.value })} />
        <Input label={s.bankLabel} optional value={f.bank} onChange={(e) => setF({ ...f, bank: e.target.value })} />
        <Textarea label={s.noteLabel} optional rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        {canConfirm && !payment && (
          <label className="flex min-h-tap items-center gap-2 text-sm text-ink-secondary"><input type="checkbox" checked={f.received} onChange={(e) => setF({ ...f, received: e.target.checked })} className="h-4 w-4 accent-brandgreen" />{s.seenInBank}</label>
        )}
        {canConfirm && <BooksFields value={books} onChange={setBooks} currency={currency} enabled fields={fields} />}
        {error && <p role="alert" className="text-sm text-danger-ink">{error}</p>}
      </div>
    </Sheet>
  );
}

/**
 * Corrects a payment already seen in the bank (accounts, administrators): amount, date, mode, UTR, bank and note, with a required reason,
 * confirmed before it is sent. The API keeps the values before; its warnings (an invoice or receipt already printed) are shown as toasts.
 */
function CorrectReceivedForm({ orderId, currency, payment, onClose, onSaved }: { orderId: string; currency: string; payment: Payment; onClose: () => void; onSaved: (warnings: string[]) => void }) {
  const [f, setF] = useState({ amount: payment.amount, date: payment.date, mode: payment.mode, utr: payment.utr ?? '', bank: payment.bank ?? '', note: payment.note ?? '', reason: '' });
  const [books, setBooks] = useState<BooksValue>({ bank: payment.bank_account_id ?? '', inr: payment.inr_amount ?? '' });
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const save = useMutation({
    mutationFn: () => api.post<{ warnings?: string[] }>(`/orders/${orderId}/payments/${payment.id}/correct`, {
      amount: f.amount.trim(), date: f.date, mode: f.mode, utr: f.utr.trim() || null, bank: f.bank.trim() || null, note: f.note.trim() || null, reason: f.reason.trim(),
      ...booksBody(books, currency, true),
    }),
    onSuccess: (r) => onSaved(r?.warnings ?? []),
    onError: (e) => { setAsking(false); setError(errorMessage(e)); setFields((e as { fields?: Record<string, string> }).fields ?? {}); },
  });
  const reasonOk = f.reason.trim().length >= 3;
  const ask = () => {
    setError(null); setFields({});
    if (!reasonOk) { setFields({ reason: s.needReason }); return; }
    setAsking(true);
  };
  return (
    <>
      <Sheet open onClose={onClose} title={s.correctTitle} footer={<Button className="w-full" onClick={ask}>{s.correctSave}</Button>}>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Input label={`${s.amount} (${currency})`} inputMode="decimal" value={f.amount} error={fields.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
            <Input label={s.date} type="date" max={todayIST()} value={f.date} error={fields.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
            <Select label={s.modeLabel} value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value as PaymentMode })}>{MODES.map((m) => <option key={m} value={m}>{s.mode[m]}</option>)}</Select>
            <Input label={s.utrLabel} optional value={f.utr} error={fields.utr} onChange={(e) => setF({ ...f, utr: e.target.value })} />
          </div>
          <Input label={s.bankLabel} optional value={f.bank} onChange={(e) => setF({ ...f, bank: e.target.value })} />
          <Textarea label={s.noteLabel} optional rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
          <BooksFields value={books} onChange={setBooks} currency={currency} enabled fields={fields} />
          <Textarea label={s.correctReason} hint={s.correctReasonHint} rows={2} maxLength={300} value={f.reason} error={fields.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
          {error && <p role="alert" className="text-sm text-danger-ink">{error}</p>}
        </div>
      </Sheet>
      <ConfirmDialog open={asking} title={s.correctConfirmTitle} busy={save.isPending} confirmLabel={s.correctSave}
        message={s.correctConfirmText(moneyShort(payment.amount, currency), moneyShort(f.amount.trim() || '0', currency))}
        onClose={() => setAsking(false)} onConfirm={() => save.mutate()} />
    </>
  );
}

/** The books' fields of a received payment (23 Dec 2026): the bank account it came into and, for a USD PI, the rupees the bank credited. */
type BooksValue = { bank: string; inr: string };

/** The request body part: `clear` sends null for an empty field (forms that show the stored value), else leaves it out (unchanged). */
function booksBody(v: BooksValue, currency: string, clear: boolean): { bank_account_id?: string | null; inr_amount?: string | null } {
  const out: { bank_account_id?: string | null; inr_amount?: string | null } = {};
  if (v.bank || clear) out.bank_account_id = v.bank || null;
  if (currency !== 'INR' && (v.inr.trim() || clear)) out.inr_amount = v.inr.trim() || null;
  return out;
}

/** Bank account picker (only the bank accounts in Settings › Banking; defaults to the only one) and, for a USD PI, the rupees credited. */
function BooksFields({ value, onChange, currency, enabled, fields = {} }: { value: BooksValue; onChange: (v: BooksValue) => void; currency: string; enabled: boolean; fields?: Record<string, string> }) {
  const banks = useBankAccounts(enabled);
  const list = banks.data?.data ?? [];
  const only = list.length === 1 ? list[0]!.id : '';
  // the only bank account is the default (owner's rule for part B); the person can still clear it
  const [defaulted, setDefaulted] = useState(false);
  useEffect(() => { if (only && !value.bank && !defaulted) { setDefaulted(true); onChange({ ...value, bank: only }); } }, [only]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!list.length && currency === 'INR') return null;
  return (
    <div className="space-y-3 rounded-lg border border-line-soft p-3">
      {list.length > 0 && (
        <Select label={rcv.pay.bankAccount} optional hint={rcv.pay.bankHint} value={value.bank} error={fields.bank_account_id} onChange={(e) => onChange({ ...value, bank: e.target.value })}>
          <option value="">{rcv.pay.bankAuto}</option>
          {list.map((b) => <option key={b.id} value={b.id}>{bankLabel(b)}</option>)}
        </Select>
      )}
      {currency !== 'INR' && <Input label={rcv.pay.inrCredited} optional hint={rcv.pay.inrHint} inputMode="decimal" value={value.inr} error={fields.inr_amount} onChange={(e) => onChange({ ...value, inr: e.target.value })} />}
    </div>
  );
}
