/**
 * Order detail (route `/orders/:id`), the Deal page of the design: the buyer and order header, a stage strip (Quote → PI issued → Payment →
 * Shipped → Closed), the Proforma Invoice (PI) with its lines and actions, and beside it Payments (components/orders/PaymentsCard.tsx),
 * Lots allocated to the order (components/orders/LotsCard.tsx), the agent's commission for administrators (components/orders/CommissionCard.tsx), Dispatch and tax invoice for a domestic order (components/orders/DispatchCard.tsx),
 * Terms and History; the PI page itself below.
 * A domestic order is shipped only from the Dispatch card (the API refuses Mark shipped for it).
 * A draft PI can be edited by anyone signed in; an administrator issues it (number, frozen); only an issued PI has the PDF and Send.
 * The page of the PI is the one the API made (shown in a frame). Nothing is calculated here. API: GET /orders/:id, PUT /orders/:id/pi,
 * POST /orders/:id/pi/{issue,send}, GET /orders/:id/pi/{document,pdf}, PATCH /orders/:id/status.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { Button, Card, ErrorNote, Input, Sheet, Spinner, Textarea, errorMessage, useToast } from '@/components/ui';
import { ExternalButton } from '@/components/quote/shared';
import { PaymentsCard } from '@/components/orders/PaymentsCard';
import { DispatchCard } from '@/components/orders/DispatchCard';
import { LotsCard } from '@/components/orders/LotsCard';
import { CommissionCard } from '@/components/orders/CommissionCard';
import { hasRoute, PROBE_ID } from '@/lib/config';
import clsx from 'clsx';
import { Check } from 'lucide-react';
import { api } from '@/lib/api';
import { date, dateTime, money } from '@/lib/format';
import type { OrderDetailT, PaymentSummary } from '@/lib/types';
import { t } from '@/strings';

const s = t.orders;
const g = t.stages;
const NEXT: Record<string, string> = { confirmed: 'in_progress', in_progress: 'shipped', shipped: 'closed' };

export default function OrderDetail() {
  const { id = '' } = useParams();
  const { isAdmin } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [edit, setEdit] = useState(false);
  const [confirm, setConfirm] = useState<'issue' | 'send' | 'cancel' | null>(null);
  const q = useQuery({ queryKey: ['orders', id], queryFn: () => api.get<OrderDetailT>(`/orders/${id}`) });
  const doc = useQuery({ queryKey: ['orders', id, 'document', q.data?.pi.state, q.data?.updated_at], enabled: !!q.data, queryFn: () => api.get<{ html: string }>(`/orders/${id}/pi/document`) });
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['orders'] }); };
  const act = useMutation({
    mutationFn: (a: { call: () => Promise<unknown>; msg: (r: never) => string }) => a.call().then((r) => ({ r, msg: a.msg })),
    onSuccess: ({ r, msg }) => { refresh(); toast(msg(r as never)); setConfirm(null); },
    onError: (e) => { toast(errorMessage(e), 'error'); setConfirm(null); },
  });
  if (q.isPending) return <Spinner />;
  if (q.isError || !q.data) return <ErrorNote error={q.error} onRetry={() => void q.refetch()} />;
  const o = q.data;
  const pi = o.pi;
  const draft = pi.state === 'draft';
  // a domestic order is shipped from the Dispatch card, not with the status button
  const step = o.type === 'domestic' && NEXT[o.status] === 'shipped' ? undefined : NEXT[o.status];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Link to="/orders" className="text-sm font-semibold text-brandgreen hover:underline">{g.allDeals}</Link>
          <h1 className="mt-1 text-[26px] font-bold leading-tight tracking-tight text-ink">
            <Link to={`/buyers/${o.buyer_id}`} className="hover:underline">{o.buyer_name}</Link> <span className="font-normal text-ink-muted">· {o.order_no}</span>
          </h1>
          <p className="mt-1 text-sm text-ink-muted">{[o.buyer_country, s.fromQuote(o.quote_number), date(o.created_at)].filter(Boolean).join(' · ')} · <Link to={`/quotes/${o.quote_id}`} className="font-semibold text-brandgreen hover:underline">{o.quote_number}</Link></p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="inline-flex h-9 items-center rounded-lg border border-line bg-surface px-3 text-sm font-semibold text-ink-secondary">{s.status[o.status] ?? o.status}</span>
          {step && <Button variant="secondary" loading={act.isPending} onClick={() => act.mutate({ call: () => api.patch(`/orders/${id}/status`, { status: step }), msg: () => s.statusChanged })}>{s.next[o.status]}</Button>}
          {isAdmin && (o.status === 'draft' || o.status === 'confirmed') && <Button variant="secondary" className="text-danger-ink" onClick={() => setConfirm('cancel')}>{s.cancelOrder}</Button>}
        </div>
      </div>

      <StageStrip status={o.status} issued={!draft} pay={o.payments?.summary} />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-5">
          <Card className="p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[17px] font-semibold text-ink">{s.piTitle}{pi.number ? ` ${pi.number}` : ''}</h2>
              <span className="text-xs text-ink-muted">{draft ? s.piNone : s.piIssued}</span>
            </div>
            <p className="mt-1 text-sm text-ink-muted">{draft ? s.piDraftNote : s.piIssuedNote(pi.number ?? '', pi.issued_by_name ?? '')}{draft && !isAdmin ? ` ${s.needAdmin}` : ''}</p>
            <div className="mt-3 md:overflow-x-auto"><table className="rt w-full text-left text-[13.5px]">
              <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-semibold text-ink-muted"><th className="py-2 pr-3">{s.lines}</th><th className="py-2 pr-3 text-right">{s.qty}</th><th className="py-2 pr-3 text-right">{s.rate}</th><th className="py-2 text-right">{s.amount}</th></tr></thead>
              <tbody className="divide-y divide-line-soft">{pi.lines.map((l) => (
                <tr key={l.id}><td className="py-2.5 pr-3 font-semibold text-ink">{l.product_name}{l.grade ? ` · ${l.grade}` : ''}{l.packing ? <span className="block text-xs font-normal text-ink-muted">{l.packing}</span> : null}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{l.quantity} {l.unit}</td><td className="py-2.5 pr-3 text-right tabular-nums">{l.rate}</td><td className="py-2.5 text-right tabular-nums">{l.amount}</td></tr>
              ))}</tbody>
            </table></div>
            <dl className="mt-2 border-t border-line-soft pt-2 text-sm">
              {Number(pi.gst_total) > 0 && <div className="flex justify-between py-1"><dt className="text-ink-muted">GST</dt><dd className="tabular-nums">{money(pi.gst_total, pi.currency)}</dd></div>}
              {Number(pi.freight) > 0 && <div className="flex justify-between py-1"><dt className="text-ink-muted">{s.freight}</dt><dd className="tabular-nums">{money(pi.freight, pi.currency)}</dd></div>}
              <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2 rounded-lg bg-surface-muted px-3 py-2.5">
                <dt className="text-xs text-ink-muted">{pi.amount_words ?? s.total}</dt>
                <dd className="text-lg font-bold tabular-nums text-ink">{money(pi.grand_total, pi.currency)}</dd>
              </div>
            </dl>
            <div className="mt-3 flex flex-wrap gap-2">
              {draft && o.status === 'draft' && <Button variant="secondary" onClick={() => setEdit(true)}>{s.editPi}</Button>}
              {draft && o.status === 'draft' && isAdmin && <Button onClick={() => setConfirm('issue')}>{s.issuePi}</Button>}
              {!draft && <Button variant="secondary" onClick={() => void api.download(`/orders/${id}/pi/pdf`, `${(pi.number ?? 'PI').replace(/[^A-Za-z0-9.-]+/g, '-')}.pdf`).catch((e) => toast(errorMessage(e), 'error'))}>{s.pdf}</Button>}
              {!draft && pi.drive_url && <ExternalButton href={pi.drive_url} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" aria-hidden />{s.openInDrive}</ExternalButton>}
              {!draft && o.status !== 'cancelled' && <Button onClick={() => setConfirm('send')}>{s.sendPi}</Button>}
            </div>
          </Card>

          <Card className="space-y-2 p-5">
            <h2 className="text-[17px] font-semibold text-ink">{s.preview}</h2>
            {doc.isPending ? <Spinner /> : doc.isError ? <ErrorNote error={doc.error} /> : (
              <ScaledPage html={doc.data.html} title={s.piTitle} />
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-5">
          {isAdmin && o.commission !== undefined && o.status !== 'cancelled' && <CommissionCard orderId={o.id} commission={o.commission} issued={!draft} />}
          {o.payments && <PaymentsCard orderId={o.id} block={o.payments} isAdmin={isAdmin} issued={!draft && o.status !== 'cancelled'} />}
          {!draft && o.status !== 'cancelled' && hasRoute('GET', `/orders/${PROBE_ID}/lots`) && <LotsCard orderId={o.id} open={o.status === 'confirmed' || o.status === 'in_progress'} />}
          {o.type === 'domestic' && !draft && o.status !== 'cancelled' && o.dispatch_checks !== undefined && <DispatchCard orderId={o.id} isAdmin={isAdmin} buyerPhone={o.buyer_phone} buyerEmail={o.buyer_email} />}
          <Card className="p-5">
            <h2 className="text-[17px] font-semibold text-ink">{g.terms}</h2>
            <dl className="mt-2 text-sm">
              {[[g.basis, [pi.incoterm, pi.port_loading].filter(Boolean).join(' ')], [g.paymentTerms, pi.payment_terms], [g.delivery, pi.delivery_time], [g.validity, g.validityDays(pi.validity_days)]]
                .filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-t border-line-soft py-2 first:border-t-0"><dt className="text-ink-muted">{k}</dt><dd className="text-right text-ink">{v}</dd></div>)}
            </dl>
          </Card>
          <Card className="p-5">
            <h2 className="text-[17px] font-semibold text-ink">{s.activity}</h2>
            <ul className="mt-2 space-y-2.5 text-sm">{o.activities.map((a) => (
              <li key={a.id} className="flex gap-2"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brandgreen-400" aria-hidden /><span><span className="text-ink-muted">{dateTime(a.happened_at)}</span> · {a.body}{a.user_name ? <span className="text-ink-muted"> ({a.user_name})</span> : null}</span></li>
            ))}</ul>
          </Card>
        </div>
      </div>

      {edit && <EditPi order={o} onClose={() => setEdit(false)} onSaved={() => { refresh(); toast(s.piSaved); setEdit(false); }} />}
      <Sheet open={confirm !== null} onClose={() => setConfirm(null)} title={confirm === 'issue' ? s.issueTitle : confirm === 'send' ? s.sendTitle : s.cancelTitle}
        footer={<div className="flex gap-2"><Button variant="secondary" className="flex-1" onClick={() => setConfirm(null)}>{s.cancel}</Button>
          <Button className="flex-[2]" loading={act.isPending} onClick={() => {
            // the PI is issued even when its PDF could not be made: say so, the PDF is made again on Open PDF
            if (confirm === 'issue') act.mutate({ call: () => api.post<{ pdf?: { status: string; error?: string } }>(`/orders/${id}/pi/issue`, {}), msg: (r: { pdf?: { status: string; error?: string } }) => (r.pdf?.status === 'failed' ? s.issuedPdfFailed(r.pdf.error ?? '') : s.issued) });
            else if (confirm === 'send') act.mutate({ call: () => api.post<{ to: string }>(`/orders/${id}/pi/send`, {}), msg: (r: { to: string }) => s.sent(r.to) });
            else act.mutate({ call: () => api.patch(`/orders/${id}/status`, { status: 'cancelled' }), msg: () => s.statusChanged });
          }}>{s.yes}</Button></div>}>
        <p className="text-base text-fg-secondary">{confirm === 'issue' ? s.issueText : confirm === 'send' ? s.sendText(o.buyer_email ?? '') : s.cancelText}</p>
      </Sheet>
    </div>
  );
}

function EditPi({ order, onClose, onSaved }: { order: OrderDetailT; onClose: () => void; onSaved: () => void }) {
  const p = order.pi;
  const [f, setF] = useState({
    payment_terms: p.payment_terms ?? '', delivery_time: p.delivery_time ?? '', freight: p.freight, insurance: p.insurance, discount: p.discount, notes: p.notes ?? '', tolerance: String(order.tolerance_pct),
    lines: p.lines.map((l) => ({ product_id: l.product_id, packing: l.packing ?? '', quantity: l.quantity, rate: l.rate, name: `${l.product_name}${l.grade ? ` – ${l.grade}` : ''}`, unit: l.unit })),
  });
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () => api.put(`/orders/${order.id}/pi`, {
      buyer_id: order.buyer_id, type: order.type, currency: p.currency, incoterm: p.incoterm, port_loading: p.port_loading, port_discharge: p.port_discharge,
      payment_terms: f.payment_terms.trim() || null, delivery_time: f.delivery_time.trim() || null, validity_days: p.validity_days,
      container_count: p.container_count, container_type: p.container_type, freight: f.freight || '0', insurance: f.insurance || '0', discount: f.discount || '0', notes: f.notes.trim() || null,
      terms: p.terms, terms_template_id: p.terms_template_id ?? null, ...(f.tolerance.trim() ? { tolerance_pct: Number(f.tolerance) } : {}),
      lines: f.lines.map((l) => ({ product_id: l.product_id, packing: l.packing.trim() || null, quantity: l.quantity, rate: l.rate, cost_rate: null })),
    }),
    onSuccess: onSaved,
    onError: (e) => { setError(errorMessage(e)); setFields((e as { fields?: Record<string, string> }).fields ?? {}); },
  });
  const setLine = (i: number, patch: Partial<(typeof f.lines)[number]>) => setF((x) => ({ ...x, lines: x.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) }));
  return (
    <Sheet open onClose={onClose} title={s.editPi} wide footer={<Button className="w-full" loading={save.isPending} onClick={() => { setError(null); setFields({}); save.mutate(); }}>{s.savePi}</Button>}>
      <div className="space-y-3">
        {f.lines.map((l, i) => (
          <div key={l.product_id + i} className="space-y-1 rounded-lg border border-line p-2">
            <div className="text-sm font-semibold">{l.name}</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Input label={`${s.qty} (${l.unit})`} inputMode="decimal" value={l.quantity} error={fields[`lines.${i}.quantity`]} onChange={(e) => setLine(i, { quantity: e.target.value })} />
              <Input label={s.rate} inputMode="decimal" value={l.rate} error={fields[`lines.${i}.rate`]} onChange={(e) => setLine(i, { rate: e.target.value })} />
              <Input label={s.packing} wrapperClassName="col-span-2 sm:col-span-1" value={l.packing} onChange={(e) => setLine(i, { packing: e.target.value })} />
            </div>
          </div>
        ))}
        <Textarea label={s.payment} rows={2} value={f.payment_terms} error={fields.payment_terms} onChange={(e) => setF({ ...f, payment_terms: e.target.value })} />
        <Input label={s.delivery} value={f.delivery_time} onChange={(e) => setF({ ...f, delivery_time: e.target.value })} />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Input label={s.freight} inputMode="decimal" value={f.freight} error={fields.freight} onChange={(e) => setF({ ...f, freight: e.target.value })} />
          <Input label={s.insurance} inputMode="decimal" value={f.insurance} error={fields.insurance} onChange={(e) => setF({ ...f, insurance: e.target.value })} />
          <Input label={s.discount} inputMode="decimal" value={f.discount} error={fields.discount} onChange={(e) => setF({ ...f, discount: e.target.value })} />
        </div>
        <Input label={s.tolerance} inputMode="numeric" value={f.tolerance} error={fields.tolerance_pct} onChange={(e) => setF({ ...f, tolerance: e.target.value })} />
        <Textarea label={s.notes} rows={2} value={f.notes} error={fields.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </div>
    </Sheet>
  );
}

/** The PI page as the API made it (A4, 794 px wide), scaled down to the width of its box so it never slides sideways on a phone. */
function ScaledPage({ html, title }: { html: string; title: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(794);
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const fit = () => setWidth(el.clientWidth || 794);
    fit();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scale = Math.min(1, width / 794);
  return (
    <div ref={box} className="overflow-hidden rounded-lg border border-line bg-white" style={{ height: 1123 * scale }}>
      <iframe title={title} srcDoc={html} sandbox="allow-same-origin" scrolling="no" style={{ width: 794, height: 1123, border: 0, transform: `scale(${scale})`, transformOrigin: 'top left' }} />
    </div>
  );
}

/** The deal's stages as chips: done (green tick), now (gold), to come (muted). Payment comes from the API's summary. */
function StageStrip({ status, issued, pay }: { status: string; issued: boolean; pay?: PaymentSummary }) {
  const paid = pay ? pay.status === 'paid' || pay.status === 'overpaid' : false;
  const shipped = status === 'shipped' || status === 'closed';
  const steps: { label: string; state: 'done' | 'now' | 'next' }[] = status === 'cancelled' ? [] : [
    { label: g.quote, state: 'done' },
    { label: g.pi, state: issued ? 'done' : 'now' },
    { label: pay?.to_confirm ? g.paymentChecking : pay?.status === 'part_paid' ? g.paymentPart : g.payment, state: !issued ? 'next' : paid || shipped ? 'done' : 'now' },
    { label: g.shipped, state: shipped ? 'done' : issued && (paid || status === 'in_progress') ? 'now' : 'next' },
    { label: g.closed, state: status === 'closed' ? 'done' : status === 'shipped' ? 'now' : 'next' },
  ];
  if (steps.length === 0) return null;
  return (
    <ol aria-label={g.label} className="flex flex-wrap gap-2">
      {steps.map((st) => (
        <li key={st.label} className={clsx('inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold',
          st.state === 'done' ? 'bg-success-bg text-success-ink' : st.state === 'now' ? 'bg-harvest-100 text-harvest-700 ring-1 ring-harvest-300' : 'bg-surface-muted text-ink-muted')}>
          {st.state === 'done' && <Check className="h-3.5 w-3.5" aria-hidden />}{st.label}<span className="sr-only"> ({g[st.state]})</span>
        </li>
      ))}
    </ol>
  );
}
