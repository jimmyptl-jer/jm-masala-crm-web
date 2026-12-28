/**
 * Dispatch card of a domestic order (Deal page and the Dispatch page): the truck details, the weight slip and LR copy, the checks the API
 * works out, and the actions in order: Make tax invoice (accounts or administrator, once the PI advance is received in the bank; when the
 * payment terms ask for no advance, once the PI is issued: the API's `invoice_rule`, 27 Dec 2026), Mark dispatched (needs the invoice, the
 * truck and, above the limit, the e-way bill), then the invoice PDF, E-mail invoice (a person's click, with a confirm) and a WhatsApp
 * message that only opens WhatsApp. Nothing is calculated here: the invoice figures and the checks come from the API.
 * Roles (lib/roles.ts): the truck details, files and Mark dispatched for the stock roles (canDispatch: admin, sales, warehouse; accounts
 * reads only); Make tax invoice for accounts and administrators (canIssueInvoice); the invoice total, PDF, print, e-mail, WhatsApp text and
 * the paid check only for roles that see money (warehouse gets none of them: the API leaves those fields out). The delivery challan (no
 * prices on it) for admin, accounts and warehouse (canPrintChallan) once the truck number is in or the order is dispatched: it opens the
 * print preview, and the API numbers it (JMDC/YY-YY/NNNN) the first time, so the order is then refreshed to show the number.
 * After the truck left, the stock roles can still correct the details ("Edit details": a sheet with the fields, the files and a required
 * reason, then a confirm); the API keeps the values before and the card shows "Edited" with who, when and why.
 * On the Dispatch page the invoice is shown under the card as its real PDF (the stored file, GET /orders/:id/invoice/pdf?purpose=preview;
 * components/PdfViewer.tsx), or as the page in a frame when no PDF can be had (28 Dec 2026).
 * API: GET/PUT /orders/:id/dispatch, POST /orders/:id/dispatch/correct (after dispatch, with a reason), PUT/GET /orders/:id/dispatch/files/:kind, POST /orders/:id/dispatch/done,
 * POST /orders/:id/invoice, GET /orders/:id/invoice/{pdf,document,email}, POST /orders/:id/invoice/send (through the e-mail composer), GET /orders/:id/challan/{document,pdf}.
 */
import clsx from 'clsx';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, MessageCircle, Paperclip, Printer, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, Card, ConfirmDialog, ErrorNote, Input, Sheet, Spinner, Textarea, errorMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { hasRoute, PROBE_ID } from '@/lib/config';
import { date, dateTime, moneyShort, waLink } from '@/lib/format';
import type { Dispatch, DispatchBlock, DispatchFileKind } from '@/lib/types';
import { t } from '@/strings';
import { printPreview as pp } from '@/strings/printPreview';
import { LetterheadPrintSheet } from './LetterheadPrintSheet';
import { DocumentEmailSheet } from '@/components/emails/DocumentEmailSheet';
import { PdfViewer } from '@/components/PdfViewer';
import { ApiScaledPage } from './ScaledPage';

const s = t.dispatch;
const FILES: DispatchFileKind[] = ['weight_slip', 'lr_copy'];
type Form = Record<'truck_no' | 'driver_name' | 'driver_phone' | 'transporter' | 'eway_bill_no' | 'lr_no' | 'weight_kg' | 'lot' | 'note', string>;
const toForm = (d: Dispatch | null): Form => ({
  truck_no: d?.truck_no ?? '', driver_name: d?.driver_name ?? '', driver_phone: d?.driver_phone ?? '', transporter: d?.transporter ?? '', eway_bill_no: d?.eway_bill_no ?? '',
  lr_no: d?.lr_no ?? '', weight_kg: d?.weight_kg ?? '', lot: d?.lot ?? '', note: d?.note ?? '',
});
/** The dispatch form's rules, the API's own (never stricter): a message for a typed value that does not fit. */
const liveErrors = (f: Form): Record<string, string | undefined> => ({
  truck_no: f.truck_no.trim() && !/^[A-Za-z0-9 -]{4,15}$/.test(f.truck_no.trim()) ? s.badTruck : undefined,
  driver_phone: f.driver_phone.trim() && !/^\+?[0-9 -]{7,16}$/.test(f.driver_phone.trim()) ? s.badPhone : undefined,
  eway_bill_no: f.eway_bill_no.trim() && !/^[0-9]{12}$/.test(f.eway_bill_no.trim()) ? s.badEway : undefined,
});
/** The label of a field (or file) named in a correction's history. */
const fieldLabel = (k: string): string => ({
  truck_no: s.truck, driver_name: s.driver, driver_phone: s.driverPhone, transporter: s.transporter, eway_bill_no: s.eway, lr_no: s.lr, weight_kg: s.weight, lot: s.lot, note: s.note,
} as Record<string, string>)[k] ?? s.files[k] ?? k;

/**
 * @param props.orderId — a domestic order with an issued PI. @param props.canInvoice — may make the tax invoice (canIssueInvoice).
 * @param props.canEdit — may fill in the dispatch and mark it dispatched (canDispatch). @param props.seeMoney — may see amounts and the
 * money documents (canSeeMoney). @param props.buyerPhone — for the WhatsApp link. @param props.buyerEmail — no longer read (the e-mail composer asks the API for the address); kept so callers need not change.
 * @param props.showPreview — show the invoice page under the card (the Dispatch page).
 * @param props.canChallan — may print the delivery challan (canPrintChallan).
 */
export function DispatchCard({ orderId, canInvoice, canEdit, seeMoney, canChallan = false, buyerPhone, showPreview = false }: { orderId: string; canInvoice: boolean; canEdit: boolean; seeMoney: boolean; canChallan?: boolean; buyerPhone?: string | null; buyerEmail?: string | null; showPreview?: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['orders', orderId, 'dispatch'], queryFn: () => api.get<DispatchBlock>(`/orders/${orderId}/dispatch`) });
  const [f, setF] = useState<Form>(toForm(null));
  const [fields, setFields] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState<'invoice' | 'done' | 'email' | null>(null);
  // the print preview of the tax invoice (Print / PDF)
  const [letterhead, setLetterhead] = useState(false);
  // the print preview of the delivery challan
  const [challan, setChallan] = useState(false);
  // the "Edit details" sheet after dispatch
  const [correcting, setCorrecting] = useState(false);
  useEffect(() => { if (q.data) setF(toForm(q.data.dispatch)); }, [q.data?.dispatch?.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps
  // every screen that shows this order's dispatch, stock or payment state
  const refresh = () => { for (const k of ['orders', 'dispatch', 'lots', 'payments', 'dashboard', 'buyers']) void qc.invalidateQueries({ queryKey: [k] }); };
  const save = useMutation({
    mutationFn: () => api.put<DispatchBlock>(`/orders/${orderId}/dispatch`, Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() || null]))),
    onSuccess: () => { refresh(); setFields({}); toast(s.saved); },
    onError: (e) => { toast(errorMessage(e), 'error'); setFields((e as { fields?: Record<string, string> }).fields ?? {}); },
  });
  const act = useMutation({
    mutationFn: async (what: 'invoice' | 'done') => {
      if (what === 'invoice') { const r = await api.post<DispatchBlock>(`/orders/${orderId}/invoice`, {}); return s.invoiceMade(r.invoice?.number ?? ''); }
      await api.post(`/orders/${orderId}/dispatch/done`, {}); return s.doneToast;
    },
    onSuccess: (msg) => { refresh(); toast(msg); setConfirm(null); },
    onError: (e) => { toast(errorMessage(e), 'error'); setConfirm(null); },
  });
  // the invoice page, PDF and e-mail are money documents: not for warehouse
  const invoiceDocs = seeMoney && hasRoute('GET', `/orders/${PROBE_ID}/invoice/document`);
  const canEmail = seeMoney && hasRoute('POST', `/orders/${PROBE_ID}/invoice/send`);
  const challanDocs = canChallan && hasRoute('GET', `/orders/${PROBE_ID}/challan/document`) && hasRoute('GET', `/orders/${PROBE_ID}/challan/pdf`);
  // the invoice under the card (Dispatch page): its real PDF when this role may open it, else the page; fetched again when it changes
  const invoicePdf = hasRoute('GET', `/orders/${PROBE_ID}/invoice/pdf?purpose=preview`);
  const previewKey = `${q.data?.invoice?.number ?? ''}-${q.data?.dispatch?.dispatched_at ?? ''}`;

  if (q.isPending) return <Card className="p-4 md:px-5 md:py-[18px]"><Spinner /></Card>;
  if (q.isError || !q.data) return <Card className="p-4 md:px-5 md:py-[18px]"><ErrorNote error={q.error} onRetry={() => void q.refetch()} /></Card>;
  const { dispatch: dp, invoice: inv, dispatch_checks: c, message } = q.data;
  if (!c) return <Card className="p-4 md:px-5 md:py-[18px]"><h2 className="text-base font-bold text-ink">{s.title}</h2><p className="mt-2 text-sm text-ink-muted">{s.exportNote}</p></Card>;
  const locked = c.dispatched;
  // accounts reads the dispatch details; only the stock roles change them
  const readOnly = locked || !canEdit;
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  // checked as typed with the API's own rules (never stricter): shown only once something is typed
  const live = liveErrors(f);
  // after dispatch the stock roles may still correct the details, with a reason
  const canCorrect = locked && canEdit && hasRoute('POST', `/orders/${PROBE_ID}/dispatch/correct`);
  const err = (k: string) => fields[k] ?? live[k];
  // c.paid is missing for warehouse (no money): that check is then left out
  // the challan once the truck details are in (or the order has left)
  const showChallan = challanDocs && !!dp && (!!dp.truck_no || c.dispatched);
  const challanLabel = dp?.challan_no ? s.challanNo(dp.challan_no) : s.challan;
  // the invoice's payment rule (API): the PI advance received ('advance'), nothing when no advance is due ('none', 27 Dec 2026; older answers
  // said 'full_payment': fully paid); only for roles that see money
  const advanceRule = c.invoice_rule === 'advance';
  // 'none' (27 Dec 2026): no advance is due, so the tax invoice is made once the PI is issued: no money check to show
  const moneyOk: boolean | undefined = !seeMoney || c.invoice_rule === 'none' ? undefined : advanceRule ? c.advance_received ?? undefined : typeof c.paid === 'boolean' ? c.paid : undefined;
  const checks: [string, boolean][] = [...(typeof moneyOk === 'boolean' ? [[advanceRule ? s.checkAdvance : s.checkPaid, moneyOk] as [string, boolean]] : []), [s.checkInvoice, c.invoiced], [s.checkTruck, !!dp?.truck_no], ...(c.eway_needed ? [[s.checkEway, !!dp?.eway_bill_no] as [string, boolean]] : [])];

  return (
    <Card className="p-4 md:px-5 md:py-[18px]">
      <h2 className="text-base font-bold text-ink">{s.title}</h2>
      {locked && dp?.dispatched_on && <p className="mt-1 text-sm font-semibold text-success-ink">{s.dispatchedOn(date(dp.dispatched_on), dp.dispatched_by_name ?? '')}</p>}
      {dp?.edits && dp.edits.length > 0 && (
        <details className="mt-1 text-xs">
          <summary className="cursor-pointer font-semibold text-warning-ink">{s.edited(dp.edits.length)}</summary>
          <ul className="mt-1 space-y-0.5 text-ink-muted">
            {dp.edits.map((e, i) => <li key={i}>{s.editLine(dateTime(e.at), e.by_name, e.reason)} ({Object.entries(e.before).map(([k, v]) => `${fieldLabel(k)}: ${v ?? '—'}`).join(', ')})</li>)}
          </ul>
        </details>
      )}
      {/* PhoneDispatch: say plainly when the truck may not be loaded yet */}
      {!inv && moneyOk === false && (
        <div role="status" className="mt-3 flex items-center gap-2.5 rounded-lg border border-line bg-surface px-3 py-2.5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-pi-bg text-pi-ink" aria-hidden><AlertTriangle className="h-5 w-5" /></span>
          <div className="min-w-0"><p className="text-[14.5px] font-bold text-ink">{advanceRule ? s.notAdvanceTitle : s.notPaidTitle}</p><p className="text-[12.5px] text-ink-muted">{advanceRule ? s.needAdvance : s.needPaid}</p></div>
        </div>
      )}
      {inv && (
        <div className="mt-3 rounded-lg bg-surface-muted px-3 py-2.5 text-sm">
          <p className="font-semibold text-ink">{s.invoice(inv.number, date(inv.date))}</p>
          {seeMoney && inv.grand_total != null && <p className="mt-0.5 text-ink-muted">{s.placeOfSupply}: {inv.place_of_supply || '—'} · {s.invoiceTotal}: <span className="font-semibold tabular-nums text-ink">{moneyShort(inv.grand_total, inv.currency)}</span></p>}
        </div>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Input label={s.truck} value={f.truck_no} error={err('truck_no')} disabled={readOnly} onChange={set('truck_no')} />
        <Input label={s.transporter} optional value={f.transporter} disabled={readOnly} onChange={set('transporter')} />
        <Input label={s.driver} optional value={f.driver_name} disabled={readOnly} onChange={set('driver_name')} />
        <Input label={s.driverPhone} optional inputMode="tel" value={f.driver_phone} error={err('driver_phone')} disabled={readOnly} onChange={set('driver_phone')} />
        <Input label={s.lr} optional value={f.lr_no} disabled={readOnly} onChange={set('lr_no')} />
        <Input label={s.eway} optional={!c.eway_needed} inputMode="numeric" maxLength={12} value={f.eway_bill_no} error={err('eway_bill_no')} hint={c.eway_limit != null ? s.ewayHint(c.eway_limit) : undefined} disabled={readOnly} onChange={set('eway_bill_no')} />
        <Input label={s.weight} optional inputMode="decimal" value={f.weight_kg} error={fields.weight_kg} hint={s.weightHint} disabled={readOnly} onChange={set('weight_kg')} />
        <Input label={s.lot} optional value={f.lot} disabled={readOnly} onChange={set('lot')} />
        <Textarea label={s.note} optional rows={2} wrapperClassName="sm:col-span-2" value={f.note} disabled={readOnly} onChange={set('note')} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {FILES.map((k) => <FileButton key={k} orderId={orderId} kind={k} file={dp?.files?.[k] ?? null} locked={readOnly} onDone={refresh} />)}
        {canCorrect && <Button variant="secondary" className="w-full sm:ml-auto sm:w-auto" onClick={() => setCorrecting(true)}>{s.correct}</Button>}
        {!readOnly && <Button variant="secondary" className="w-full sm:ml-auto sm:w-auto" loading={save.isPending} disabled={Object.values(live).some(Boolean)} onClick={() => save.mutate()}>{s.save}</Button>}
      </div>

      <div className="mt-4 border-t border-line-soft pt-3">
        <h3 className="text-sm font-semibold text-ink">{s.checks}</h3>
        <ul className="mt-1.5 space-y-1 text-sm">
          {checks.map(([label, okay]) => (
            <li key={label} className={clsx('flex items-center gap-2', okay ? 'text-success-ink' : 'text-ink-muted')}>
              {okay ? <Check className="h-4 w-4" aria-hidden /> : <X className="h-4 w-4" aria-hidden />}{label}<span className="sr-only">{okay ? ' (done)' : ' (to do)'}</span>
            </li>
          ))}
          {!c.eway_needed && <li className="flex items-center gap-2 text-ink-muted"><Check className="h-4 w-4" aria-hidden />{s.ewayNotNeeded}</li>}
        </ul>
        {!inv && moneyOk === true && !canInvoice && <p className="mt-2 text-xs text-ink-muted">{s.needAdmin}</p>}
        {!inv && canInvoice && c.pi_revision_open && <p className="mt-2 text-xs text-warning-ink">{s.piRevisionOpen}</p>}
        {inv && !locked && canEdit && c.missing.length > 0 && <p className="mt-2 text-xs text-warning-ink">{s.missing(c.missing)}</p>}
      </div>

      <div className="mt-3 flex flex-wrap gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
        {!inv && canInvoice && hasRoute('POST', `/orders/${PROBE_ID}/invoice`) && <Button disabled={!c.ready_to_invoice || c.pi_revision_open === true} title={c.pi_revision_open ? s.piRevisionOpen : undefined} onClick={() => setConfirm('invoice')}>{s.makeInvoice}</Button>}
        {inv && !locked && canEdit && <Button disabled={!c.ready_to_dispatch} onClick={() => setConfirm('done')}>{s.markDone}</Button>}
        {inv && invoiceDocs && <Button variant="secondary" onClick={() => void api.download(`/orders/${orderId}/invoice/pdf`, `${inv.number.replace(/[^A-Za-z0-9.-]+/g, '-')}.pdf`).catch((e) => toast(errorMessage(e), 'error'))}>{s.pdf}</Button>}
        {inv && invoiceDocs && <Button variant="secondary" onClick={() => setLetterhead(true)}><Printer className="h-4 w-4" aria-hidden />{pp.open}</Button>}
        {showChallan && <Button variant="secondary" onClick={() => setChallan(true)}><Printer className="h-4 w-4" aria-hidden />{challanLabel}</Button>}
        {inv && locked && canEmail && <Button onClick={() => setConfirm('email')}>{s.email}</Button>}
        {inv && locked && seeMoney && message && buyerPhone && <a href={waLink(buyerPhone, message)} target="_blank" rel="noopener noreferrer" className="tap inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-paprika px-3 text-sm font-semibold text-paprika hover:bg-paprika-50"><MessageCircle className="h-4 w-4" aria-hidden />{s.whatsapp}</a>}
      </div>

      {seeMoney && message && inv && (
        <details className="mt-3 text-sm">
          <summary className="tap cursor-pointer font-semibold text-brandgreen">{s.message}</summary>
          <p className="mt-2 whitespace-pre-line rounded-lg bg-surface-muted px-3 py-2 text-ink-secondary">{message}</p>
        </details>
      )}

      {showPreview && invoiceDocs && inv && (
        <div className="mt-4">
          <h3 className="text-sm font-semibold text-ink">{s.preview}</h3>
          <div className="mt-2">
            {invoicePdf
              ? <PdfViewer path={`/orders/${orderId}/invoice/pdf?purpose=preview`} title={s.preview} reloadKey={previewKey}
                  fallback={<ApiScaledPage path={`/orders/${orderId}/invoice/document`} title={s.preview} reloadKey={previewKey} />} />
              : <ApiScaledPage path={`/orders/${orderId}/invoice/document`} title={s.preview} reloadKey={previewKey} />}
          </div>
        </div>
      )}

      <Sheet open={confirm === 'invoice' || confirm === 'done'} onClose={() => setConfirm(null)} title={confirm === 'invoice' ? s.invoiceTitle : s.doneTitle}
        footer={<div className="flex gap-2"><Button variant="secondary" className="flex-1" onClick={() => setConfirm(null)}>{s.cancel}</Button><Button className="flex-[2]" loading={act.isPending} onClick={() => (confirm === 'invoice' || confirm === 'done') && act.mutate(confirm)}>{s.yes}</Button></div>}>
        <p className="text-base text-ink-secondary">{confirm === 'invoice' ? s.invoiceText : s.doneText}</p>
      </Sheet>
      {/* E-mail the tax invoice: the e-mail composer (To, CC, Subject and the message can be changed; 24 Dec 2026) */}
      {inv && canEmail && <DocumentEmailSheet open={confirm === 'email'} onClose={() => setConfirm(null)} title={inv.number} draftPath={`/orders/${orderId}/invoice/email`} sendPath={`/orders/${orderId}/invoice/send`} onSent={() => refresh()} />}
      {correcting && dp && <CorrectDispatchSheet orderId={orderId} dp={dp} ewayNeeded={c.eway_needed} onClose={() => setCorrecting(false)}
        onSaved={(warnings) => { refresh(); setCorrecting(false); toast(s.corrected); for (const w of warnings) toast(w); }} onFile={refresh} />}
      {showChallan && <LetterheadPrintSheet open={challan} onClose={() => setChallan(false)} title={dp?.challan_no ?? s.challan} docPath={`/orders/${orderId}/challan/document`} pdfPath={`/orders/${orderId}/challan/pdf`}
        fileName={dp?.challan_no ?? `${s.challan}-${orderId}`} onFirstLoad={() => void qc.invalidateQueries({ queryKey: ['orders', orderId] })} />}
      {inv && invoiceDocs && <LetterheadPrintSheet open={letterhead} onClose={() => setLetterhead(false)} title={inv.number} docPath={`/orders/${orderId}/invoice/document`} pdfPath={`/orders/${orderId}/invoice/pdf`} fileName={inv.number} onEmail={locked && canEmail ? () => setConfirm('email') : undefined} />}
    </Card>
  );
}

/** Uploads the weight slip or LR copy (image or PDF, up to 5 MB) and opens the stored one. */
function FileButton({ orderId, kind, file, locked, onDone, reason }: { orderId: string; kind: DispatchFileKind; file: { name: string; url: string } | null; locked: boolean; onDone: () => void; reason?: string }) {
  const toast = useToast();
  const up = useMutation({
    // after dispatch a replacement carries the reason (?reason=); before it, none is needed
    mutationFn: (f: File) => api.putFile(`/orders/${orderId}/dispatch/files/${kind}${reason !== undefined ? `?reason=${encodeURIComponent(reason.trim())}` : ''}`, f),
    onSuccess: () => { onDone(); toast(s.fileSaved); },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  const label = s.files[kind] ?? kind;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {file && <button type="button" onClick={() => void api.openFile(file.url).catch((e) => toast(errorMessage(e), 'error'))} className="tap inline-flex items-center gap-1 text-xs font-semibold text-brandgreen hover:underline"><Paperclip className="h-3.5 w-3.5" aria-hidden />{label}: {file.name}</button>}
      {!locked && (
        <label className={clsx('tap inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-dashed border-line-input px-3 text-[13px] font-bold text-paprika hover:bg-surface-hover', up.isPending && 'opacity-60')}>
          <Paperclip className="h-3.5 w-3.5" aria-hidden />{file ? s.replace(label) : s.upload(label)}
          <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" disabled={up.isPending}
            onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ''; if (!x) return; if (x.size > 5 * 1024 * 1024) { toast(s.tooBig, 'error'); return; } if (reason !== undefined && reason.trim().length < 3) { toast(s.needReason, 'error'); return; } up.mutate(x); }} />
        </label>
      )}
    </span>
  );
}

/**
 * "Edit details" after the truck left: the same fields and files, a required reason, then a confirm. The API keeps the values before,
 * refuses an empty truck number (and an empty e-way bill when one is needed) and answers with warnings about reprints.
 */
function CorrectDispatchSheet({ orderId, dp, ewayNeeded, onClose, onSaved, onFile }: { orderId: string; dp: Dispatch; ewayNeeded: boolean; onClose: () => void; onSaved: (warnings: string[]) => void; onFile: () => void }) {
  const [f, setF] = useState<Form>(toForm(dp));
  const [reason, setReason] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [asking, setAsking] = useState(false);
  const save = useMutation({
    mutationFn: () => api.post<DispatchBlock & { warnings?: string[] }>(`/orders/${orderId}/dispatch/correct`, { ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() || null])), reason: reason.trim() }),
    onSuccess: (r) => onSaved(r?.warnings ?? []),
    onError: (e) => { setAsking(false); setFields((e as { fields?: Record<string, string> }).fields ?? { form: errorMessage(e) }); },
  });
  const live = liveErrors(f);
  const err = (k: string) => fields[k] ?? live[k];
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const ask = () => {
    setFields({});
    if (reason.trim().length < 3) { setFields({ reason: s.needReason }); return; }
    setAsking(true);
  };
  return (
    <>
      <Sheet open onClose={onClose} title={s.correctTitle} footer={<Button className="w-full" disabled={Object.values(live).some(Boolean)} onClick={ask}>{s.correctSave}</Button>}>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label={s.truck} value={f.truck_no} error={err('truck_no')} onChange={set('truck_no')} />
            <Input label={s.transporter} optional value={f.transporter} onChange={set('transporter')} />
            <Input label={s.driver} optional value={f.driver_name} onChange={set('driver_name')} />
            <Input label={s.driverPhone} optional inputMode="tel" value={f.driver_phone} error={err('driver_phone')} onChange={set('driver_phone')} />
            <Input label={s.lr} optional value={f.lr_no} error={fields.lr_no} onChange={set('lr_no')} />
            <Input label={s.eway} optional={!ewayNeeded} inputMode="numeric" maxLength={12} value={f.eway_bill_no} error={err('eway_bill_no')} onChange={set('eway_bill_no')} />
            <Input label={s.weight} optional inputMode="decimal" value={f.weight_kg} error={fields.weight_kg} hint={s.weightHint} onChange={set('weight_kg')} />
            <Input label={s.lot} optional value={f.lot} error={fields.lot} onChange={set('lot')} />
            <Textarea label={s.note} optional rows={2} wrapperClassName="sm:col-span-2" value={f.note} onChange={set('note')} />
          </div>
          <Textarea label={s.correctReason} hint={s.correctReasonHint} rows={2} maxLength={300} value={reason} error={fields.reason} onChange={(e) => setReason(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            {FILES.map((k) => <FileButton key={k} orderId={orderId} kind={k} file={dp.files?.[k] ?? null} locked={false} onDone={onFile} reason={reason} />)}
          </div>
          <p className="text-xs text-ink-muted">{s.correctFilesHint}</p>
          {fields.form && <p role="alert" className="text-sm text-danger-ink">{fields.form}</p>}
        </div>
      </Sheet>
      <ConfirmDialog open={asking} title={s.correctConfirmTitle} message={s.correctConfirmText} confirmLabel={s.correctSave} busy={save.isPending}
        onClose={() => setAsking(false)} onConfirm={() => save.mutate()} />
    </>
  );
}
