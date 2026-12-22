/**
 * Agent commission card of the order page, for administrators and accounts (lib/roles.ts canSeeCommission). Shows the commission the API froze when the PI of a buyer introduced by
 * a commission agent was issued (agent, %, PI value before GST, amount, paid, owed), its payouts, and the actions: set or change it (another
 * agent or %) and remove it while nothing is paid (administrators only, `canSet`); record a payout and remove a payout (accounts too).
 * Amounts on screen with moneyShort (no decimals). Nothing is calculated here.
 * API: PUT / DELETE /orders/:id/commission, POST /orders/:id/commission/payouts, DELETE /orders/:id/commission/payouts/:pid; the commission
 * itself comes with GET /orders/:id (administrators and accounts). Agents: GET /partners?role=commission_agent.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, Card, Input, Select, Sheet, errorMessage, useToast } from '@/components/ui';
import { ApiError, api } from '@/lib/api';
import { date, moneyShort, todayIST } from '@/lib/format';
import { usePartners } from '@/lib/hooks';
import type { Commission } from '@/lib/partners';
import { t } from '@/strings';

const c = t.commission;
const MODES = ['neft', 'rtgs', 'imps', 'upi', 'cheque', 'tt', 'lc', 'cash', 'other'] as const;

/**
 * @param props.orderId the order. @param props.commission from GET /orders/:id (null when none). @param props.issued the PI is issued.
 * @param props.canSet may set, change or remove the commission (administrators); payouts are for everyone who sees the card.
 */
export function CommissionCard({ orderId, commission, issued, canSet }: { orderId: string; commission: Commission | null; issued: boolean; canSet: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [sheet, setSheet] = useState<'set' | 'pay' | null>(null);
  const done = (msg: string) => { for (const k of ['orders', 'partner', 'commissions']) void qc.invalidateQueries({ queryKey: [k] }); toast(msg); setSheet(null); };
  const remove = useMutation({ mutationFn: () => api.del(`/orders/${orderId}/commission`), onSuccess: () => done(c.removedToast), onError: (e) => toast(errorMessage(e), 'error') });
  const unpay = useMutation({ mutationFn: (pid: string) => api.del(`/orders/${orderId}/commission/payouts/${pid}`), onSuccess: () => done(c.payoutRemovedToast), onError: (e) => toast(errorMessage(e), 'error') });
  const k = commission;

  return (
    <Card className="p-4 md:px-5 md:py-[18px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-ink">{c.cardTitle}</h2>
        {issued && canSet && <Button variant="secondary" onClick={() => setSheet('set')}>{k ? c.setAgain : c.setTitle}</Button>}
      </div>
      {!issued ? <p className="mt-2 text-sm text-ink-muted">{c.issueFirst}</p> : !k ? <p className="mt-2 text-sm text-ink-muted">{c.none}</p> : (
        <>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div className="col-span-2"><dt className="text-xs font-medium text-ink-muted">{c.agent}</dt><dd className="font-semibold text-ink">{k.agent_name} · {k.pct}%</dd></div>
            <div><dt className="text-xs font-medium text-ink-muted">{c.base}</dt><dd className="break-words tabular-nums text-ink">{moneyShort(k.base, k.currency)}</dd></div>
            <div><dt className="text-xs font-medium text-ink-muted">{c.amount}</dt><dd className="break-words font-semibold tabular-nums text-ink">{moneyShort(k.amount, k.currency)}</dd></div>
            <div><dt className="text-xs font-medium text-ink-muted">{c.paid}</dt><dd className="break-words tabular-nums text-ink">{moneyShort(k.paid, k.currency)}</dd></div>
            <div><dt className="text-xs font-medium text-ink-muted">{c.owed}</dt><dd className="break-words font-semibold tabular-nums text-ink">{moneyShort(k.owed, k.currency)}</dd></div>
          </dl>
          <h3 className="mt-4 text-sm font-semibold text-ink">{c.payouts}</h3>
          {k.payouts.length === 0 ? <p className="mt-1 text-sm text-ink-muted">{c.noPayouts}</p> : (
            <ul className="mt-1 divide-y divide-line">{k.payouts.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <div><div className="font-semibold tabular-nums text-ink">{moneyShort(p.amount, k.currency)}</div><div className="text-xs text-ink-muted">{date(p.date)} · {t.payments.mode[p.mode] ?? p.mode}{p.reference ? ` · ${p.reference}` : ''}</div></div>
                <Button variant="ghost" aria-label={c.removePayout} loading={unpay.isPending} onClick={() => { if (window.confirm(c.removePayoutConfirm)) unpay.mutate(p.id); }}>×</Button>
              </li>
            ))}</ul>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {Number(k.owed) > 0 && <Button onClick={() => setSheet('pay')}>{c.recordPayout}</Button>}
            {k.payouts.length === 0 && canSet && <Button variant="ghost" className="text-danger-ink" loading={remove.isPending} onClick={() => { if (window.confirm(c.removeConfirm)) remove.mutate(); }}>{c.remove}</Button>}
          </div>
        </>
      )}
      {sheet === 'set' && canSet && <SetSheet orderId={orderId} current={k} onClose={() => setSheet(null)} onDone={() => done(c.setToast)} />}
      {sheet === 'pay' && k && <PaySheet orderId={orderId} commission={k} onClose={() => setSheet(null)} onDone={() => done(c.paidToast)} />}
    </Card>
  );
}

function SetSheet({ orderId, current, onClose, onDone }: { orderId: string; current: Commission | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const agents = usePartners({ role: 'commission_agent' });
  const [partnerId, setPartnerId] = useState(current?.partner_id ?? '');
  const [pct, setPct] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: () => api.put(`/orders/${orderId}/commission`, { partner_id: partnerId, ...(pct.trim() ? { pct: pct.trim() } : {}) }),
    onSuccess: onDone,
    onError: (e) => { if (e instanceof ApiError && e.fields) setFields(e.fields); toast(errorMessage(e), 'error'); },
  });
  return (
    <Sheet open onClose={onClose} title={c.setTitle} footer={<Button className="w-full" loading={save.isPending} disabled={!partnerId} onClick={() => { setFields({}); save.mutate(); }}>{c.save}</Button>}>
      <div className="space-y-4">
        <Select label={c.agent} value={partnerId} error={fields.partner_id} onChange={(e) => setPartnerId(e.target.value)}>
          <option value="">{c.chooseAgent}</option>
          {(agents.data ?? []).map((a) => <option key={a.id} value={a.id}>{a.company_name}{a.agent?.commission_pct ? ` · ${a.agent.commission_pct}%` : ''}</option>)}
        </Select>
        <Input label={c.pctOptional} inputMode="decimal" value={pct} error={fields.pct} onChange={(e) => setPct(e.target.value)} />
      </div>
    </Sheet>
  );
}

function PaySheet({ orderId, commission, onClose, onDone }: { orderId: string; commission: Commission; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ amount: commission.owed, date: todayIST(), mode: 'tt' as (typeof MODES)[number], reference: '', note: '' });
  const [fields, setFields] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: () => api.post(`/orders/${orderId}/commission/payouts`, { amount: f.amount.trim(), date: f.date, mode: f.mode, reference: f.reference.trim() || null, note: f.note.trim() || null }),
    onSuccess: onDone,
    onError: (e) => { if (e instanceof ApiError && e.fields) setFields(e.fields); toast(errorMessage(e), 'error'); },
  });
  return (
    <Sheet open onClose={onClose} title={c.recordPayout} footer={<Button className="w-full" loading={save.isPending} onClick={() => { setFields({}); save.mutate(); }}>{c.save}</Button>}>
      <div className="space-y-4">
        <Input label={`${c.payAmount} (${commission.currency})`} inputMode="decimal" value={f.amount} error={fields.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
        <Input label={c.payDate} type="date" max={todayIST()} value={f.date} error={fields.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        <Select label={c.payMode} value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value as (typeof MODES)[number] })}>{MODES.map((m) => <option key={m} value={m}>{t.payments.mode[m]}</option>)}</Select>
        <Input label={c.payReference} optional value={f.reference} error={fields.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} />
        <Input label={c.payNote} optional value={f.note} error={fields.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
      </div>
    </Sheet>
  );
}
