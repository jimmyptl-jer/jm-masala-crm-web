/**
 * Export invoice card of an export order (Deal page; 23 Dec 2026): the export (commercial) invoice JMEX/YY-YY/NNNN and its packing list,
 * made from the issued PI. Before it is made: the checks the API works out (the PI advance received, or none due under LC; the export GST
 * basis chosen in Settings; no open PI revision), a draft preview of both pages, and Make export invoice (accounts and administrators,
 * canIssueInvoice) with the optional shipment details. Once made: its number and date, the total and GST basis (roles that see money),
 * Print / PDF of the invoice (office roles) and of the packing list (everyone, no prices), and Edit shipment details with a reason
 * (accounts and administrators). Nothing is calculated here: every figure and check comes from the API, and warehouse gets no amounts.
 * API: GET/POST /orders/:id/export-invoice, POST /orders/:id/export-invoice/shipment, GET /orders/:id/export-invoice/{document,pdf},
 * GET /orders/:id/packing-list/{document,pdf}.
 * The draft preview stays the page in a frame (the API makes no PDF before the invoice is made); once made, Print / PDF shows the real
 * PDF (LetterheadPrintSheet, 28 Dec 2026).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Printer, X } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, ConfirmDialog, ErrorNote, Input, Sheet, Spinner, Textarea, errorMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { hasRoute, PROBE_ID } from '@/lib/config';
import { date, dateTime, moneyShort } from '@/lib/format';
import type { ExportInvoiceBlock, ExportShipment } from '@/lib/types';
import { exportInvoice as s } from '@/strings/exportInvoice';
import { LetterheadPrintSheet } from './LetterheadPrintSheet';
import { ScaledPage } from './ScaledPage';

const FIELDS: (keyof ExportShipment)[] = ['vessel', 'voyage', 'containers', 'seals', 'bl_no', 'bl_date', 'shipping_bill_no', 'shipping_bill_date', 'marks'];
const DATES = new Set<keyof ExportShipment>(['bl_date', 'shipping_bill_date']);
type Form = Record<keyof ExportShipment, string>;
const toForm = (x: ExportShipment | null | undefined): Form => Object.fromEntries(FIELDS.map((k) => [k, x?.[k] ?? ''])) as Form;
const toBody = (f: Form) => Object.fromEntries(FIELDS.map((k) => [k, f[k].trim() || null]));

/**
 * @param props.orderId — an export order with an issued PI. @param props.canMake — may make it and correct its shipment details
 * (canIssueInvoice). @param props.seeMoney — may see amounts and the invoice page (canSeeMoney).
 */
export function ExportInvoiceCard({ orderId, canMake, seeMoney }: { orderId: string; canMake: boolean; seeMoney: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['orders', orderId, 'export-invoice'], queryFn: () => api.get<ExportInvoiceBlock>(`/orders/${orderId}/export-invoice`) });
  const [making, setMaking] = useState(false);
  const [editing, setEditing] = useState(false);
  const [print, setPrint] = useState<'invoice' | 'packing' | null>(null);
  const [preview, setPreview] = useState<'invoice' | 'packing' | null>(null);
  const refresh = () => { for (const k of ['orders', 'payments', 'buyers']) void qc.invalidateQueries({ queryKey: [k] }); };
  const draftDoc = useQuery({
    queryKey: ['orders', orderId, 'export-invoice', 'draft', preview], enabled: preview !== null, staleTime: 0,
    queryFn: () => api.get<{ html: string }>(preview === 'packing' ? `/orders/${orderId}/packing-list/document` : `/orders/${orderId}/export-invoice/document`),
  });

  if (q.isPending) return <Card className="p-4 md:px-5 md:py-[18px]"><Spinner /></Card>;
  if (q.isError || !q.data) return <Card className="p-4 md:px-5 md:py-[18px]"><ErrorNote error={q.error} onRetry={() => void q.refetch()} /></Card>;
  const { export_invoice: inv, export_invoice_checks: c } = q.data;
  if (!c) return null;
  const mayMake = canMake && hasRoute('POST', `/orders/${PROBE_ID}/export-invoice`);
  const mayEdit = canMake && hasRoute('POST', `/orders/${PROBE_ID}/export-invoice/shipment`);
  const invoiceDocs = seeMoney && hasRoute('GET', `/orders/${PROBE_ID}/export-invoice/document`) && hasRoute('GET', `/orders/${PROBE_ID}/export-invoice/pdf`);
  const packingDocs = hasRoute('GET', `/orders/${PROBE_ID}/packing-list/document`) && hasRoute('GET', `/orders/${PROBE_ID}/packing-list/pdf`);
  const shown = inv ? FIELDS.filter((k) => inv.shipment[k]) : [];

  return (
    <Card className="p-4 md:px-5 md:py-[18px]">
      <h2 className="text-base font-bold text-ink">{s.title}</h2>
      {!inv && <p className="mt-1 text-sm text-ink-muted">{s.intro}</p>}
      {inv && (
        <div className="mt-3 rounded-lg bg-surface-muted px-3 py-2.5 text-sm">
          <p className="font-semibold text-ink">{s.invoice(inv.number, date(inv.date))}</p>
          {seeMoney && inv.grand_total != null && (
            <p className="mt-0.5 text-ink-muted">{inv.gst_basis === 'igst' ? s.basisIgst : s.basisLut} · {s.total}: <span className="font-semibold tabular-nums text-ink">{moneyShort(inv.grand_total, inv.currency ?? null)}</span></p>
          )}
          {seeMoney && inv.gst_basis === 'igst' && inv.igst_total != null && <p className="mt-0.5 text-ink-muted">{s.igst(moneyShort(inv.igst_total, inv.currency ?? null))}</p>}
        </div>
      )}
      {inv?.edits && inv.edits.length > 0 && (
        <details className="mt-1 text-xs">
          <summary className="cursor-pointer font-semibold text-warning-ink">{s.edited(inv.edits.length)}</summary>
          <ul className="mt-1 space-y-0.5 text-ink-muted">
            {inv.edits.map((e, i) => <li key={i}>{s.editLine(dateTime(e.at), e.by_name, e.reason)} ({Object.entries(e.before).map(([k, v]) => `${s.fields[k] ?? k}: ${v ?? '—'}`).join(', ')})</li>)}
          </ul>
        </details>
      )}
      {inv && (
        <div className="mt-3">
          <h3 className="text-sm font-semibold text-ink">{s.shipment}</h3>
          {shown.length ? (
            <dl className="mt-1 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
              {shown.map((k) => <div key={k} className="min-w-0"><dt className="text-xs text-ink-muted">{s.fields[k]}</dt><dd className="break-words text-ink">{DATES.has(k) ? date(inv.shipment[k]) : inv.shipment[k]}</dd></div>)}
            </dl>
          ) : <p className="mt-1 text-sm text-ink-muted">{s.none}</p>}
        </div>
      )}

      {!inv && (
        <div className="mt-3 border-t border-line-soft pt-3">
          <p className="text-xs text-ink-muted">{c.rule === 'advance' ? s.ruleAdvance : s.ruleDocuments}</p>
          {c.ready ? <p className="mt-1.5 flex items-center gap-2 text-sm text-success-ink"><Check className="h-4 w-4" aria-hidden />{s.ready}</p> : (
            <>
              <h3 className="mt-1.5 text-sm font-semibold text-ink">{s.checks}</h3>
              <ul className="mt-1 space-y-1 text-sm">
                {c.missing.map((m) => <li key={m} className="flex items-center gap-2 text-ink-muted"><X className="h-4 w-4 shrink-0" aria-hidden />{m}</li>)}
              </ul>
            </>
          )}
          {!c.gst_basis && <p className="mt-2 text-xs text-warning-ink">{s.basisUnset}</p>}
          {c.ready && !canMake && <p className="mt-2 text-xs text-ink-muted">{s.needAccounts}</p>}
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
        {!inv && mayMake && <Button disabled={!c.ready} onClick={() => setMaking(true)}>{s.make}</Button>}
        {!inv && seeMoney && hasRoute('GET', `/orders/${PROBE_ID}/export-invoice/document`) && <Button variant="secondary" onClick={() => setPreview('invoice')}>{s.preview}</Button>}
        {!inv && hasRoute('GET', `/orders/${PROBE_ID}/packing-list/document`) && <Button variant="secondary" onClick={() => setPreview('packing')}>{s.previewPacking}</Button>}
        {inv && invoiceDocs && <Button variant="secondary" onClick={() => setPrint('invoice')}><Printer className="h-4 w-4" aria-hidden />{s.printInvoice}</Button>}
        {inv && packingDocs && <Button variant="secondary" onClick={() => setPrint('packing')}><Printer className="h-4 w-4" aria-hidden />{s.printPacking}</Button>}
        {inv && mayEdit && <Button variant="secondary" onClick={() => setEditing(true)}>{s.editShipment}</Button>}
      </div>

      {making && <MakeSheet orderId={orderId} onClose={() => setMaking(false)} onDone={(n) => { refresh(); setMaking(false); toast(s.made(n)); }} />}
      {editing && inv && <EditSheet orderId={orderId} current={inv.shipment} onClose={() => setEditing(false)} onDone={() => { refresh(); setEditing(false); toast(s.corrected); }} />}
      <Sheet open={preview !== null} onClose={() => setPreview(null)} title={preview === 'packing' ? s.previewPackingTitle : s.previewTitle} huge>
        {draftDoc.isPending ? <Spinner /> : draftDoc.isError ? <ErrorNote error={draftDoc.error} /> : <ScaledPage html={draftDoc.data.html} title={preview === 'packing' ? s.previewPackingTitle : s.previewTitle} />}
      </Sheet>
      {inv && invoiceDocs && <LetterheadPrintSheet open={print === 'invoice'} onClose={() => setPrint(null)} title={inv.number} docPath={`/orders/${orderId}/export-invoice/document`} pdfPath={`/orders/${orderId}/export-invoice/pdf`} fileName={inv.number} />}
      {inv && packingDocs && <LetterheadPrintSheet open={print === 'packing'} onClose={() => setPrint(null)} title={`${s.printPacking} ${inv.number}`} docPath={`/orders/${orderId}/packing-list/document`} pdfPath={`/orders/${orderId}/packing-list/pdf`} fileName={`Packing-list-${inv.number}`} />}
    </Card>
  );
}

/** The shipment fields (all optional; the dates as date inputs). */
function ShipmentFields({ f, setF, fields }: { f: Form; setF: (f: Form) => void; fields: Record<string, string> }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {FIELDS.map((k) => k === 'marks'
        ? <Textarea key={k} label={s.fields[k]} optional rows={2} wrapperClassName="sm:col-span-2" maxLength={500} value={f[k]} error={fields[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
        : <Input key={k} label={s.fields[k]} optional type={DATES.has(k) ? 'date' : 'text'} maxLength={k === 'containers' || k === 'seals' ? 300 : 80} value={f[k]} error={fields[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />)}
    </div>
  );
}

/** Make the export invoice: the optional shipment details, then Yes. */
function MakeSheet({ orderId, onClose, onDone }: { orderId: string; onClose: () => void; onDone: (number: string) => void }) {
  const [f, setF] = useState<Form>(toForm(null));
  const [fields, setFields] = useState<Record<string, string>>({});
  const make = useMutation({
    mutationFn: () => api.post<ExportInvoiceBlock>(`/orders/${orderId}/export-invoice`, Object.fromEntries(Object.entries(toBody(f)).filter(([, v]) => v !== null))),
    onSuccess: (r) => onDone(r.export_invoice?.number ?? ''),
    onError: (e) => setFields((e as { fields?: Record<string, string> }).fields ?? { form: errorMessage(e) }),
  });
  return (
    <Sheet open onClose={onClose} title={s.makeTitle}
      footer={<div className="flex gap-2"><Button variant="secondary" className="flex-1" onClick={onClose}>{s.cancel}</Button><Button className="flex-[2]" loading={make.isPending} onClick={() => { setFields({}); make.mutate(); }}>{s.yes}</Button></div>}>
      <div className="space-y-3">
        <p className="text-base text-ink-secondary">{s.makeText}</p>
        <h3 className="text-sm font-semibold text-ink">{s.shipment}</h3>
        <p className="text-xs text-ink-muted">{s.shipmentHint}</p>
        <ShipmentFields f={f} setF={setF} fields={fields} />
        {fields.form && <p role="alert" className="text-sm text-danger-ink">{fields.form}</p>}
      </div>
    </Sheet>
  );
}

/** Correct the shipment details of a made invoice: every field, a required reason, then a confirm. */
function EditSheet({ orderId, current, onClose, onDone }: { orderId: string; current: ExportShipment; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState<Form>(toForm(current));
  const [reason, setReason] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [asking, setAsking] = useState(false);
  const save = useMutation({
    mutationFn: () => api.post<ExportInvoiceBlock>(`/orders/${orderId}/export-invoice/shipment`, { ...toBody(f), reason: reason.trim() }),
    onSuccess: () => onDone(),
    onError: (e) => { setAsking(false); setFields((e as { fields?: Record<string, string> }).fields ?? { form: errorMessage(e) }); },
  });
  const ask = () => {
    setFields({});
    if (reason.trim().length < 3) { setFields({ reason: s.needReason }); return; }
    setAsking(true);
  };
  return (
    <>
      <Sheet open onClose={onClose} title={s.editTitle} footer={<Button className="w-full" onClick={ask}>{s.editSave}</Button>}>
        <div className="space-y-3">
          <ShipmentFields f={f} setF={setF} fields={fields} />
          <Textarea label={s.reason} hint={s.reasonHint} rows={2} maxLength={300} value={reason} error={fields.reason} onChange={(e) => setReason(e.target.value)} />
          {fields.form && <p role="alert" className="text-sm text-danger-ink">{fields.form}</p>}
        </div>
      </Sheet>
      <ConfirmDialog open={asking} title={s.confirmEditTitle} message={s.confirmEditText} confirmLabel={s.editSave} busy={save.isPending} onClose={() => setAsking(false)} onConfirm={() => save.mutate()} />
    </>
  );
}
