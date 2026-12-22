/**
 * Order detail (route `/orders/:id`), the Deal page of the design: the buyer and order header (on a phone the paprika header of PhoneDeal), a
 * stage strip (Quote → PI issued → Payment → Shipped → Closed; thin bars on a phone), the Proforma Invoice (PI) with its lines and actions, and beside it Payments (components/orders/PaymentsCard.tsx),
 * Lots allocated to the order (components/orders/LotsCard.tsx), the agent's commission for administrators and accounts (components/orders/CommissionCard.tsx), Dispatch and tax invoice for a domestic order (components/orders/DispatchCard.tsx),
 * Terms and History; the PI page itself below.
 * A domestic order is shipped only from the Dispatch card (the API refuses Mark shipped for it).
 * A draft PI can be edited by sales and administrators; an administrator issues it (number, frozen); only an issued PI has the PDF and Send.
 * The page of the PI is the one the API made (shown in a frame). Nothing is calculated here. API: GET /orders/:id, PUT /orders/:id/pi,
 * POST /orders/:id/pi/{issue,send}, GET /orders/:id/pi/{document,pdf}, PATCH /orders/:id/status.
 * Roles (lib/roles.ts): editing and sending the PI and the status button are sales work (canSell); issuing it and cancelling stay admin.
 * Warehouse sees no money: the API leaves every amount out of its answer (the fields are missing, not null), so this page then shows the
 * lines as product, grade, packing and quantity only, with no rates, totals, payments, PI page, PDF or print. Commission for admin and
 * accounts (canSeeCommission); Lots for the stock roles (hasRoute); amounts on screen with moneyShort (no decimals).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronLeft, MessageCircle, Phone, Printer } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { Button, Card, ErrorNote, Input, Sheet, Spinner, Textarea, errorMessage, useToast } from '@/components/ui';
import { PaymentsCard } from '@/components/orders/PaymentsCard';
import { DispatchCard } from '@/components/orders/DispatchCard';
import { LotsCard } from '@/components/orders/LotsCard';
import { CommissionCard } from '@/components/orders/CommissionCard';
import { ScaledPage } from '@/components/orders/ScaledPage';
import { LetterheadPrintSheet } from '@/components/orders/LetterheadPrintSheet';
import { hasRoute, PROBE_ID } from '@/lib/config';
import { canConfirmPayments, canDispatch, canIssueInvoice, canPrintChallan, canPrintReceipt, canReadBuyers, canRecordPayments, canSeeCommission, canSeeMoney, canSell } from '@/lib/roles';
import clsx from 'clsx';
import { api } from '@/lib/api';
import { date, dateTime, moneyShort, waLink } from '@/lib/format';
import type { OrderDetailT, PaymentSummary } from '@/lib/types';
import { t } from '@/strings';
import { printPreview as pp } from '@/strings/printPreview';
import { ExternalChip } from '@/components/record/ExternalOriginal';
import { RecordExistingForm } from '@/components/record/RecordExistingForm';
import { CorrectionsList } from '@/components/record/CorrectionsList';
import { corrections as cs } from '@/strings/corrections';

const s = t.orders;
const g = t.stages;
const NEXT: Record<string, string> = { confirmed: 'in_progress', in_progress: 'shipped', shipped: 'closed' };

export default function OrderDetail() {
  const { id = '' } = useParams();
  const { isAdmin, role } = useAuth();
  // warehouse: no amounts anywhere (the API leaves them out); sales work: edit / send the PI and move the status
  const seeMoney = canSeeMoney(role);
  const sells = canSell(role);
  const piDoc = seeMoney && hasRoute('GET', `/orders/${PROBE_ID}/pi/document`);
  const toast = useToast();
  const qc = useQueryClient();
  const [edit, setEdit] = useState(false);
  // correcting the issued PI in place (admin; the form replaces the page while open)
  const [correcting, setCorrecting] = useState(false);
  // the print preview of the issued PI (Print / PDF)
  const [letterhead, setLetterhead] = useState(false);
  const [confirm, setConfirm] = useState<'issue' | 'send' | 'cancel' | null>(null);
  const q = useQuery({ queryKey: ['orders', id], queryFn: () => api.get<OrderDetailT>(`/orders/${id}`) });
  const doc = useQuery({ queryKey: ['orders', id, 'document', q.data?.pi.state, q.data?.updated_at], enabled: !!q.data && piDoc, queryFn: () => api.get<{ html: string }>(`/orders/${id}/pi/document`) });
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
  // recorded from an existing document (its own printed number): marked with a chip, otherwise printed, sent and paid like any PI
  const external = !!(pi.external ?? o.external);
  // an administrator corrects the issued PI in place (same number); never once a tax invoice was made from it
  const invoiced = o.invoice_no ?? o.invoice?.number ?? null;
  const canCorrect = isAdmin && !draft && o.status !== 'cancelled' && hasRoute('PUT', `/orders/${PROBE_ID}/pi/correct`);
  if (correcting && canCorrect && !invoiced) {
    return <RecordExistingForm kind="pi" correct={{
      kind: 'pi', order: o, onCancel: () => setCorrecting(false),
      onDone: (u) => { setCorrecting(false); refresh(); const w = (u as { warnings?: string[] }).warnings; if (w?.length) toast(w.join(' ')); },
    }} />;
  }
  // a domestic order is shipped from the Dispatch card, not with the status button
  const step = o.type === 'domestic' && NEXT[o.status] === 'shipped' ? undefined : NEXT[o.status];
  // the buyer page and the quote are not open to every role: plain text then
  const title = <>{canReadBuyers(role) ? <Link to={`/buyers/${o.buyer_id}`} className="hover:underline">{o.buyer_name}</Link> : o.buyer_name} <span className="font-normal opacity-80">· {o.order_no}</span></>;
  const quoteLink = hasRoute('GET', `/quotes/${PROBE_ID}`);
  const subline = [o.buyer_country, s.fromQuote(o.quote_number), date(o.created_at)].filter(Boolean).join(' · ');
  const taxMode = o.type === 'domestic' && pi.tax_mode && pi.tax_mode !== 'none' ? t.quoteForm.taxMode[pi.tax_mode] ?? pi.tax_mode : null;
  const phone = o.buyer_phone;
  const contact = phone && (
    <>
      <a href={`tel:${phone}`} aria-label={g.callAria(o.buyer_name ?? '')} className="tap inline-flex items-center justify-center gap-1.5 rounded-lg border border-paprika bg-surface px-3 text-sm font-semibold text-paprika hover:bg-paprika-50"><Phone className="h-4 w-4" aria-hidden />{g.call}</a>
      <a href={waLink(phone)} target="_blank" rel="noopener noreferrer" aria-label={g.whatsappAria(o.buyer_name ?? '')} className="tap inline-flex items-center justify-center gap-1.5 rounded-lg border border-paprika bg-surface px-3 text-sm font-semibold text-paprika hover:bg-paprika-50"><MessageCircle className="h-4 w-4" aria-hidden />{g.whatsapp}</a>
    </>
  );
  const actions = (
    <div className="flex flex-wrap gap-2">
      <span className="inline-flex min-h-11 items-center rounded-lg border border-line bg-surface px-3 text-sm font-semibold text-ink-secondary">{s.status[o.status] ?? o.status}</span>
      {step && sells && <Button variant="secondary" loading={act.isPending} onClick={() => act.mutate({ call: () => api.patch(`/orders/${id}/status`, { status: step }), msg: () => s.statusChanged })}>{s.next[o.status]}</Button>}
      {isAdmin && (o.status === 'draft' || o.status === 'confirmed') && <Button variant="secondary" className="text-danger-ink" onClick={() => setConfirm('cancel')}>{s.cancelOrder}</Button>}
      {/* the one main action once the PI is issued (owner's UI rules): the print preview */}
      {!draft && piDoc && <Button onClick={() => setLetterhead(true)}><Printer className="h-4 w-4" aria-hidden />{pp.open}</Button>}
    </div>
  );
  return (
    <div className="space-y-4 md:space-y-5">
      {/* phone: the paprika deal header of the design (PhoneDeal) */}
      <div className="rounded-2xl bg-paprika px-4 pb-4 pt-3 text-onpaprika md:hidden">
        <Link to="/orders" className="tap -ml-1 inline-flex items-center gap-1 text-sm font-semibold text-onpaprika"><ChevronLeft className="h-5 w-5" aria-hidden />{g.allDeals.replace(/^←\s*/, '')}</Link>
        <h1 className="mt-1 break-words text-[22px] font-black leading-tight">{title}</h1>
        <p className="mt-1 break-words text-[13px] text-onpaprika-soft">{subline}{quoteLink && <> · <Link to={`/quotes/${o.quote_id}`} className="font-semibold text-onpaprika underline">{o.quote_number}</Link></>}</p>
        {contact && <div className="mt-3 grid grid-cols-2 gap-2">{contact}</div>}
      </div>
      <div className="md:hidden">{actions}</div>

      {/* desktop header */}
      <div className="hidden flex-wrap items-end justify-between gap-3 md:flex">
        <div className="min-w-0">
          <Link to="/orders" className="text-[13px] font-semibold text-paprika hover:underline">{g.allDeals}</Link>
          <h1 className="mt-1.5 break-words text-[26px] font-bold leading-tight tracking-tight text-ink">{title}</h1>
          <p className="mt-1 text-[13.5px] text-ink-muted">{subline}{quoteLink && <> · <Link to={`/quotes/${o.quote_id}`} className="font-semibold text-paprika hover:underline">{o.quote_number}</Link></>}</p>
        </div>
        <div className="flex flex-wrap gap-2">{contact}{actions}</div>
      </div>

      <StageStrip status={o.status} issued={!draft} pay={o.payments?.summary} showPay={seeMoney} />

      <div className="grid items-start gap-4 md:gap-[18px] xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-4 md:space-y-[18px]">
          <Card className="p-4 md:px-[22px] md:py-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="break-words text-base font-bold text-ink md:text-[17px]">{s.piTitle}{pi.number ? ` ${pi.number}` : ''}</h2>
              <span className="flex flex-wrap gap-1.5">
                {external && <ExternalChip />}
                {taxMode && <span className="rounded-md bg-success-bg px-2 py-0.5 text-xs font-semibold text-success-ink">{taxMode}</span>}
                <span className={clsx('rounded-md px-2 py-0.5 text-xs font-semibold', draft ? 'bg-surface-muted text-ink-muted' : 'bg-paprika-50 text-paprika-700')}>{draft ? s.piNone : s.piIssued}</span>
              </span>
            </div>
            <p className="mt-1 text-sm text-ink-muted">{draft ? s.piDraftNote : s.piIssuedNote(pi.number ?? '', pi.issued_by_name ?? '')}{draft && sells && !isAdmin ? ` ${s.needAdmin}` : ''}</p>

            {/* phone: one row per line (PhoneDeal) */}
            <ul className="mt-3 divide-y divide-line-soft border-t border-line-soft md:hidden">{pi.lines.map((l) => (
              <li key={l.id} className="flex justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="break-words text-[14.5px] font-bold text-ink">{l.product_name}{l.grade ? ` · ${l.grade}` : ''}</div>
                  <div className="mt-0.5 break-words text-[12.5px] text-ink-muted">{seeMoney && l.rate != null ? g.lineSub(l.quantity, l.unit, l.rate) : `${l.quantity} ${l.unit}`}{l.packing ? ` · ${l.packing}` : ''}</div>
                </div>
                {seeMoney && <div className="shrink-0 text-right text-[14.5px] font-bold tabular-nums text-ink">{moneyShort(l.amount, pi.currency)}</div>}
              </li>
            ))}</ul>
            {/* desktop: the lines table */}
            <div className="mt-3.5 hidden overflow-x-auto md:block"><table className="w-full text-left text-sm">
              <thead><tr className="text-[12.5px] text-ink-muted"><th className="border-b-[1.5px] border-ink px-1.5 py-2 font-semibold">{s.lines}</th><th className="border-b-[1.5px] border-ink px-1.5 py-2 text-right font-semibold">{s.qty}</th>{seeMoney && <><th className="border-b-[1.5px] border-ink px-1.5 py-2 text-right font-semibold">{s.rate}</th><th className="border-b-[1.5px] border-ink px-1.5 py-2 text-right font-semibold">{s.amount}</th></>}</tr></thead>
              <tbody>{pi.lines.map((l) => (
                <tr key={l.id}><td className="border-b border-line-soft px-1.5 py-2.5 font-bold text-ink">{l.product_name}{l.grade ? ` · ${l.grade}` : ''}{l.packing ? <span className="block text-[12.5px] font-normal text-ink-muted">{l.packing}</span> : null}</td>
                  <td className="whitespace-nowrap border-b border-line-soft px-1.5 py-2.5 text-right tabular-nums">{l.quantity} {l.unit}</td>{seeMoney && <><td className="whitespace-nowrap border-b border-line-soft px-1.5 py-2.5 text-right tabular-nums">{l.rate ?? '—'}</td><td className="whitespace-nowrap border-b border-line-soft px-1.5 py-2.5 text-right tabular-nums">{moneyShort(l.amount, pi.currency)}</td></>}</tr>
              ))}</tbody>
            </table></div>
            {seeMoney && pi.grand_total != null && <>
              <dl className="ml-auto mt-1.5 max-w-sm text-sm">
                {pi.gst_total != null && Number(pi.gst_total) > 0 && <div className="flex justify-between gap-3 py-1.5"><dt className="text-ink-muted">GST</dt><dd className="tabular-nums">{moneyShort(pi.gst_total, pi.currency)}</dd></div>}
                {pi.freight != null && Number(pi.freight) > 0 && <div className="flex justify-between gap-3 border-t border-line-soft py-1.5"><dt className="text-ink-muted">{o.type === 'domestic' ? s.transport : s.freight}</dt><dd className="tabular-nums">{moneyShort(pi.freight, pi.currency)}</dd></div>}
              </dl>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-paprika px-4 py-3.5 text-onpaprika">
                <span className="min-w-0 break-words text-[13px] text-onpaprika-soft">{pi.amount_words ?? g.grandTotal}</span>
                <span className="break-words text-xl font-bold tabular-nums md:text-[22px]">{moneyShort(pi.grand_total, pi.currency)}</span>
              </div>
            </>}
            <div className="mt-3.5 flex flex-wrap gap-2">
              {draft && o.status === 'draft' && sells && <Button variant="secondary" onClick={() => setEdit(true)}>{s.editPi}</Button>}
              {draft && o.status === 'draft' && isAdmin && <Button onClick={() => setConfirm('issue')}>{s.issuePi}</Button>}
              {!draft && seeMoney && hasRoute('GET', `/orders/${PROBE_ID}/pi/pdf`) && <Button variant="secondary" onClick={() => void api.download(`/orders/${id}/pi/pdf`, `${(pi.number ?? 'PI').replace(/[^A-Za-z0-9.-]+/g, '-')}.pdf`).catch((e) => toast(errorMessage(e), 'error'))}>{s.pdf}</Button>}
              {!draft && o.status !== 'cancelled' && sells && <Button variant="secondary" onClick={() => setConfirm('send')}>{s.sendPi}</Button>}
              {canCorrect && !invoiced && <Button variant="secondary" onClick={() => setCorrecting(true)}>{cs.correctPi}</Button>}
            </div>
            {canCorrect && invoiced && <p className="mt-2 text-xs text-ink-muted">{cs.piLockedInvoiced(invoiced)}</p>}
          </Card>

          {piDoc && <Card className="space-y-2 p-4 md:p-5">
            <h2 className="text-base font-bold text-ink md:text-[17px]">{s.preview}</h2>
            {doc.isPending ? <Spinner /> : doc.isError ? <ErrorNote error={doc.error} /> : (
              <ScaledPage html={doc.data.html} title={s.piTitle} />
            )}
          </Card>}
        </div>

        <div className="min-w-0 space-y-4 md:space-y-[18px]">
          {seeMoney && o.payments && <PaymentsCard orderId={o.id} block={o.payments} canConfirm={canConfirmPayments(role)} canRecord={canRecordPayments(role)} canReceipt={canPrintReceipt(role)} issued={!draft && o.status !== 'cancelled'} />}
          <Card className="p-4 md:px-5 md:py-[18px]">
            <h2 className="mb-2 text-base font-bold text-ink">{g.terms}</h2>
            <dl className="text-sm">
              {[[g.basis, [pi.incoterm, pi.port_loading].filter(Boolean).join(' ')], [g.paymentTerms, pi.payment_terms], [g.delivery, pi.delivery_time], [g.validity, pi.validity_days != null ? g.validityDays(pi.validity_days) : null]]
                .filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-t border-line-soft py-[7px]"><dt className="shrink-0 text-ink-muted">{k}</dt><dd className="min-w-0 break-words text-right text-ink">{v}</dd></div>)}
            </dl>
          </Card>
          <CorrectionsList list={pi.corrections} />
          {canSeeCommission(role) && o.commission !== undefined && o.status !== 'cancelled' && <CommissionCard orderId={o.id} commission={o.commission} issued={!draft} canSet={isAdmin} />}
          {!draft && o.status !== 'cancelled' && hasRoute('GET', `/orders/${PROBE_ID}/lots`) && <LotsCard orderId={o.id} open={o.status === 'confirmed' || o.status === 'in_progress'} />}
          {o.type === 'domestic' && !draft && o.status !== 'cancelled' && o.dispatch_checks !== undefined && <DispatchCard orderId={o.id} canInvoice={canIssueInvoice(role)} canEdit={canDispatch(role)} seeMoney={seeMoney} canChallan={canPrintChallan(role)} buyerPhone={o.buyer_phone} buyerEmail={o.buyer_email} />}
          <Card className="p-4 md:px-5 md:py-[18px]">
            <h2 className="mb-2.5 text-base font-bold text-ink">{s.activity}</h2>
            {o.activities.length === 0 ? <p className="text-sm text-ink-muted">{g.noHistory}</p> : (
              <ol className="space-y-1">{o.activities.map((a) => (
                <li key={a.id} className="flex items-start gap-2.5 py-1.5">
                  <span className="mt-0.5 grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full bg-paprika text-onpaprika" aria-hidden><Check className="h-3 w-3" /></span>
                  <div className="min-w-0 text-[13.5px]">
                    <div className="break-words font-bold text-ink">{a.body}</div>
                    <div className="mt-0.5 text-xs text-ink-muted">{dateTime(a.happened_at)}{a.user_name ? ` · ${a.user_name}` : ''}</div>
                  </div>
                </li>
              ))}</ol>
            )}
          </Card>
        </div>
      </div>

      {!draft && piDoc && <LetterheadPrintSheet open={letterhead} onClose={() => setLetterhead(false)} title={pi.number ?? s.piTitle} docPath={`/orders/${id}/pi/document`} pdfPath={`/orders/${id}/pi/pdf`} fileName={pi.number ?? 'PI'} onEmail={o.status !== 'cancelled' && sells ? () => setConfirm('send') : undefined} />}
      {edit && <EditPi order={o} onClose={() => setEdit(false)} onSaved={() => { refresh(); toast(s.piSaved); setEdit(false); }} />}
      <Sheet open={confirm !== null} onClose={() => setConfirm(null)} title={confirm === 'issue' ? s.issueTitle : confirm === 'send' ? s.sendTitle : s.cancelTitle}
        footer={<div className="flex gap-2"><Button variant="secondary" className="flex-1" onClick={() => setConfirm(null)}>{s.cancel}</Button>
          <Button className="flex-[2]" loading={act.isPending} onClick={() => {
            // the PI is issued even when its PDF could not be made: say so, the PDF is made again on Open PDF
            if (confirm === 'issue') act.mutate({ call: () => api.post(`/orders/${id}/pi/issue`, {}), msg: () => s.issued });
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
  const domestic = order.type === 'domestic';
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
      container_count: p.container_count, container_type: p.container_type, freight: f.freight || '0', insurance: domestic ? '0' : f.insurance || '0', discount: f.discount || '0', notes: f.notes.trim() || null,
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
          {/* domestic: a transport charge without GST (section B of the PI, never on the tax invoice); export: freight and insurance as before */}
          <Input label={domestic ? s.transport : s.freight} inputMode="decimal" value={f.freight} error={fields.freight} onChange={(e) => setF({ ...f, freight: e.target.value })} />
          {!domestic && <Input label={s.insurance} inputMode="decimal" value={f.insurance} error={fields.insurance} onChange={(e) => setF({ ...f, insurance: e.target.value })} />}
          <Input label={s.discount} inputMode="decimal" value={f.discount} error={fields.discount} onChange={(e) => setF({ ...f, discount: e.target.value })} />
        </div>
        <Input label={s.tolerance} inputMode="numeric" value={f.tolerance} error={fields.tolerance_pct} onChange={(e) => setF({ ...f, tolerance: e.target.value })} />
        <Textarea label={s.notes} rows={2} value={f.notes} error={fields.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </div>
    </Sheet>
  );
}


/**
 * The deal's stages (Deal design): on a computer a row of equal cells (done = paprika with a tick, now = gold tint with a gold ring, to come =
 * muted); on a phone thin bars with the stage names under them (PhoneDeal). Payment comes from the API's summary; without `showPay`
 * (warehouse, which sees no payments) the Payment stage is left out.
 */
function StageStrip({ status, issued, pay, showPay }: { status: string; issued: boolean; pay?: PaymentSummary; showPay: boolean }) {
  const paid = pay ? pay.status === 'paid' || pay.status === 'overpaid' : false;
  const shipped = status === 'shipped' || status === 'closed';
  const all: { label: string; state: 'done' | 'now' | 'next'; pay?: true }[] = status === 'cancelled' ? [] : [
    { label: g.quote, state: 'done' },
    { label: g.pi, state: issued ? 'done' : 'now' },
    { pay: true, label: pay?.to_confirm ? g.paymentChecking : pay?.status === 'part_paid' ? g.paymentPart : g.payment, state: !issued ? 'next' : paid || shipped ? 'done' : 'now' },
    { label: g.shipped, state: shipped ? 'done' : issued && (paid || status === 'in_progress') ? 'now' : 'next' },
    { label: g.closed, state: status === 'closed' ? 'done' : status === 'shipped' ? 'now' : 'next' },
  ];
  const steps = showPay ? all : all.filter((st) => !st.pay);
  if (steps.length === 0) return null;
  const cols = steps.length === 4 ? 'grid-cols-4' : 'grid-cols-5';
  return (
    <>
      <ol aria-label={g.label} className={clsx('hidden gap-1.5 text-center text-[12.5px] font-semibold md:grid', cols)}>
        {steps.map((st) => (
          <li key={st.label} className={clsx('flex min-h-10 items-center justify-center gap-1 rounded-md px-1 py-2 leading-tight',
            st.state === 'done' ? 'bg-paprika text-onpaprika' : st.state === 'now' ? 'bg-harvest-100 text-harvest-700 ring-[1.5px] ring-inset ring-harvest' : 'bg-surface-muted text-ink-muted')}>
            <span className="break-words">{st.label}</span>{st.state === 'done' && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />}<span className="sr-only"> ({g[st.state]})</span>
          </li>
        ))}
      </ol>
      <Card className="px-4 py-3.5 md:hidden">
        <ol aria-label={g.label} className={clsx('grid gap-1', cols)}>
          {steps.map((st) => (
            <li key={st.label} className="min-w-0">
              <span className={clsx('block h-1.5 rounded-full', st.state === 'done' ? 'bg-paprika' : st.state === 'now' ? 'bg-harvest' : 'bg-line')} aria-hidden />
              <span className={clsx('mt-1.5 block break-words text-center text-[11px] leading-tight', st.state === 'now' ? 'font-bold text-harvest-700' : 'text-ink-muted')}>{st.label}<span className="sr-only"> ({g[st.state]})</span></span>
            </li>
          ))}
        </ol>
      </Card>
    </>
  );
}
