/**
 * Order detail (route `/orders/:id`): the order, its Proforma Invoice (PI) and the history.
 * A draft PI can be edited by anyone signed in; an administrator issues it (number, frozen); only an issued PI has the PDF and Send.
 * The page of the PI is the one the API made (shown in a frame). Nothing is calculated here. API: GET /orders/:id, PUT /orders/:id/pi,
 * POST /orders/:id/pi/{issue,send}, GET /orders/:id/pi/{document,pdf}, PATCH /orders/:id/status.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { Button, Card, ErrorNote, Input, Sheet, Spinner, Textarea, errorMessage, useToast } from '@/components/ui';
import { ExternalButton } from '@/components/quote/shared';
import { api } from '@/lib/api';
import { date, dateTime, money } from '@/lib/format';
import type { OrderDetailT } from '@/lib/types';
import { t } from '@/strings';

const s = t.orders;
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
  const step = NEXT[o.status];
  return (
    <div className="space-y-4">
      <Link to="/orders" className="tap inline-flex items-center gap-1 text-sm text-fg-secondary hover:text-fg"><ArrowLeft className="h-4 w-4" aria-hidden />{s.back}</Link>
      <Card className="p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-xl font-bold text-fg">{o.order_no}</h1>
          <span className="rounded-full border border-line px-2 py-0.5 text-xs font-medium">{s.status[o.status] ?? o.status}</span>
        </div>
        <Link to={`/buyers/${o.buyer_id}`} className="text-base font-semibold text-crm-blue hover:underline">{o.buyer_name}</Link>
        <div className="text-sm text-fg-muted"><Link to={`/quotes/${o.quote_id}`} className="text-crm-blue hover:underline">{s.fromQuote(o.quote_number)}</Link> · {date(o.created_at)}</div>
        <div className="mt-2 flex flex-wrap gap-2">
          {step && <Button variant="secondary" loading={act.isPending} onClick={() => act.mutate({ call: () => api.patch(`/orders/${id}/status`, { status: step }), msg: () => s.statusChanged })}>{s.next[o.status]}</Button>}
          {isAdmin && (o.status === 'draft' || o.status === 'confirmed') && <Button variant="secondary" className="text-red-700" onClick={() => setConfirm('cancel')}>{s.cancelOrder}</Button>}
        </div>
      </Card>

      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold">{s.piTitle}{pi.number ? ` ${pi.number}` : ''}</h2>
          <span className="text-sm font-semibold tabular-nums">{money(pi.grand_total, pi.currency)}</span>
        </div>
        <p className="text-sm text-fg-secondary">{draft ? s.piDraftNote : s.piIssuedNote(pi.number ?? '', pi.issued_by_name ?? '')}{draft && !isAdmin ? ` ${s.needAdmin}` : ''}</p>
        <div className="md:overflow-x-auto"><table className="rt w-full text-left text-sm">
          <thead className="text-xs uppercase text-fg-muted"><tr><th className="py-1">{s.lines}</th><th className="py-1 text-right">{s.qty}</th><th className="py-1 text-right">{s.rate}</th><th className="py-1 text-right">{s.amount}</th></tr></thead>
          <tbody className="divide-y divide-line">{pi.lines.map((l) => (
            <tr key={l.id}><td className="py-1.5">{l.product_name}{l.grade ? ` – ${l.grade}` : ''}{l.packing ? <span className="block text-xs text-fg-muted">{l.packing}</span> : null}</td>
              <td className="py-1.5 text-right tabular-nums">{l.quantity} {l.unit}</td><td className="py-1.5 text-right tabular-nums">{l.rate}</td><td className="py-1.5 text-right tabular-nums">{l.amount}</td></tr>
          ))}</tbody>
        </table></div>
        <div className="flex flex-wrap gap-2">
          {draft && o.status === 'draft' && <Button variant="secondary" onClick={() => setEdit(true)}>{s.editPi}</Button>}
          {draft && o.status === 'draft' && isAdmin && <Button onClick={() => setConfirm('issue')}>{s.issuePi}</Button>}
          {!draft && <Button variant="secondary" onClick={() => void api.download(`/orders/${id}/pi/pdf`, `${(pi.number ?? 'PI').replace(/[^A-Za-z0-9.-]+/g, '-')}.pdf`).catch((e) => toast(errorMessage(e), 'error'))}>{s.pdf}</Button>}
          {!draft && pi.drive_url && <ExternalButton href={pi.drive_url} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" aria-hidden />{s.openInDrive}</ExternalButton>}
          {!draft && o.status !== 'cancelled' && <Button onClick={() => setConfirm('send')}>{s.sendPi}</Button>}
        </div>
      </Card>

      <Card className="space-y-2 p-4">
        <h2 className="text-base font-semibold">{s.preview}</h2>
        {doc.isPending ? <Spinner /> : doc.isError ? <ErrorNote error={doc.error} /> : (
          <ScaledPage html={doc.data.html} title={s.piTitle} />
        )}
      </Card>

      <Card className="p-4">
        <h2 className="mb-2 text-base font-semibold">{s.activity}</h2>
        <ul className="space-y-1 text-sm">{o.activities.map((a) => <li key={a.id}><span className="text-fg-muted">{dateTime(a.happened_at)}</span> · {a.body}{a.user_name ? <span className="text-fg-muted"> ({a.user_name})</span> : null}</li>)}</ul>
      </Card>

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
