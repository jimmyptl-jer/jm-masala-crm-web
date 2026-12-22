/**
 * Payments card of the order page (the Deal page of the design): what the PI asks for, what is received, what the buyer reported and the
 * balance (all worked out by the API), every payment with its proof, and the actions. Anyone signed in records a payment the buyer reports
 * and adds the payment advice; an administrator marks it received (seen in the bank) or rejects it with a reason, or records a payment as
 * received straight away. Nothing is added up here.
 * API: POST /orders/:id/payments, PUT /orders/:id/payments/:pid, POST .../receive, POST .../reject, PUT and GET .../proof.
 */
import clsx from 'clsx';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Paperclip } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, Input, Select, Sheet, Textarea, errorMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { hasRoute, PROBE_ID } from '@/lib/config';
import { date, money, todayIST } from '@/lib/format';
import type { Payment, PaymentKind, PaymentMode, PaymentsBlock } from '@/lib/types';
import { t } from '@/strings';

const s = t.payments;
const KINDS: PaymentKind[] = ['advance', 'balance', 'other'];
const MODES: PaymentMode[] = ['neft', 'rtgs', 'imps', 'upi', 'cheque', 'tt', 'lc', 'cash', 'other'];
/** Badge colours per payment state and per order payment status. */
export const PAY_TONE: Record<string, string> = {
  reported: 'bg-warning-bg text-warning-ink', received: 'bg-success-bg text-success-ink', rejected: 'bg-danger-bg text-danger-ink',
  unpaid: 'bg-danger-bg text-danger-ink', part_paid: 'bg-warning-bg text-warning-ink', paid: 'bg-success-bg text-success-ink', overpaid: 'bg-info-bg text-info-ink', not_due: 'bg-surface-muted text-ink-muted',
};

/** @param props.orderId — the order. @param props.block — its payments from GET /orders/:id. @param props.isAdmin — may receive / reject. @param props.issued — the PI is issued (payments only then). */
export function PaymentsCard({ orderId, block, isAdmin, issued }: { orderId: string; block: PaymentsBlock; isAdmin: boolean; issued: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState<Payment | 'new' | null>(null);
  const [reject, setReject] = useState<Payment | null>(null);
  const [reason, setReason] = useState('');
  const sum = block.summary;
  const done = () => { void qc.invalidateQueries({ queryKey: ['orders'] }); void qc.invalidateQueries({ queryKey: ['payments'] }); void qc.invalidateQueries({ queryKey: ['dashboard'] }); };
  const decide = useMutation({
    mutationFn: (a: { p: Payment; to: 'receive' | 'reject' }) => api.post(`/orders/${orderId}/payments/${a.p.id}/${a.to}`, a.to === 'reject' ? { reason } : {}),
    onSuccess: (_r, a) => { done(); toast(a.to === 'receive' ? s.receivedToast : s.rejectedToast); setReject(null); setReason(''); },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  const can = hasRoute('POST', `/orders/${PROBE_ID}/payments`);

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[17px] font-semibold text-ink">{s.title}</h2>
        <span className={clsx('rounded-md px-2 py-1 text-[11px] font-bold uppercase tracking-[0.06em]', PAY_TONE[sum.status])}>{s.status[sum.status]}</span>
      </div>
      {issued ? (
        <dl className="mt-3 text-sm">
          <Row label={s.piTotal} value={money(sum.total, sum.currency)} />
          <Row label={s.received} value={money(sum.received, sum.currency)} />
          {Number(sum.reported) > 0 && <Row label={s.reported} value={money(sum.reported, sum.currency)} tone="warning" />}
          <Row label={s.balance} value={money(sum.balance, sum.currency)} strong />
        </dl>
      ) : <p className="mt-2 text-sm text-ink-muted">{s.notIssued}</p>}

      {block.data.length > 0 && (
        <ul className="mt-3 divide-y divide-line-soft border-t border-line-soft">
          {block.data.map((p) => (
            <li key={p.id} className="py-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold tabular-nums text-ink">{money(p.amount, sum.currency)}</span>
                <span className="text-ink-muted">{s.kind[p.kind]} · {s.mode[p.mode]} · {date(p.date)}</span>
                <span className={clsx('ml-auto rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.06em]', PAY_TONE[p.status])}>{s.state[p.status]}</span>
              </div>
              <p className="mt-0.5 text-xs text-ink-muted">{[p.utr && s.utr(p.utr), p.bank, s.by(p.reported_by_name), p.decided_by_name && s.decidedBy(p.decided_by_name)].filter(Boolean).join(' · ')}</p>
              {p.rejected_reason && <p className="mt-0.5 text-xs text-danger-ink">{p.rejected_reason}</p>}
              {p.note && <p className="mt-0.5 text-xs text-ink-secondary">{p.note}</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                {p.proof && <button type="button" onClick={() => void api.openFile(p.proof!.url).catch((e) => toast(errorMessage(e), 'error'))} className="tap inline-flex items-center gap-1 text-xs font-semibold text-brandgreen hover:underline"><Paperclip className="h-3.5 w-3.5" aria-hidden />{p.proof.name}</button>}
                {p.status === 'reported' && can && <ProofButton orderId={orderId} p={p} onDone={done} />}
                {p.status === 'reported' && can && <Button variant="secondary" className="h-9 text-xs" onClick={() => setForm(p)}>{s.edit}</Button>}
                {p.status === 'reported' && isAdmin && <Button className="h-9 text-xs" loading={decide.isPending} onClick={() => decide.mutate({ p, to: 'receive' })}>{s.markReceived}</Button>}
                {p.status === 'reported' && isAdmin && <Button variant="secondary" className="h-9 text-xs text-danger-ink" onClick={() => setReject(p)}>{s.reject}</Button>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {issued && can && <Button variant="secondary" className="mt-3 w-full" onClick={() => setForm('new')}>{s.add}</Button>}
      <p className="mt-2 text-xs text-ink-muted">{s.rule}</p>

      {form && <PaymentForm orderId={orderId} currency={sum.currency} payment={form === 'new' ? null : form} isAdmin={isAdmin} onClose={() => setForm(null)} onSaved={() => { done(); setForm(null); toast(s.saved); }} />}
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

/** Record or correct a payment. An administrator may tick "seen in the bank" to record it as received at once. */
function PaymentForm({ orderId, currency, payment, isAdmin, onClose, onSaved }: { orderId: string; currency: string; payment: Payment | null; isAdmin: boolean; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ kind: payment?.kind ?? 'advance', amount: payment?.amount ?? '', date: payment?.date ?? todayIST(), mode: payment?.mode ?? 'neft', utr: payment?.utr ?? '', bank: payment?.bank ?? '', note: payment?.note ?? '', received: false });
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () => {
      const body = { kind: f.kind, amount: f.amount.trim(), date: f.date, mode: f.mode, utr: f.utr.trim() || null, bank: f.bank.trim() || null, note: f.note.trim() || null };
      return payment ? api.put(`/orders/${orderId}/payments/${payment.id}`, body) : api.post(`/orders/${orderId}/payments`, { ...body, received: isAdmin && f.received });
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
        {isAdmin && !payment && (
          <label className="flex min-h-tap items-center gap-2 text-sm text-ink-secondary"><input type="checkbox" checked={f.received} onChange={(e) => setF({ ...f, received: e.target.checked })} className="h-4 w-4 accent-brandgreen" />{s.seenInBank}</label>
        )}
        {error && <p role="alert" className="text-sm text-danger-ink">{error}</p>}
      </div>
    </Sheet>
  );
}
