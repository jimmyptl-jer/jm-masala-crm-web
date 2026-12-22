/**
 * Dispatch card of a domestic order (Deal page and the Dispatch page): the truck details, the weight slip and LR copy, the checks the API
 * works out, and the actions in order: Make tax invoice (administrator, once the PI is fully paid), Mark dispatched (needs the invoice, the
 * truck and, above the limit, the e-way bill), then the invoice PDF, E-mail invoice (a person's click, with a confirm) and a WhatsApp
 * message that only opens WhatsApp. Nothing is calculated here: the invoice figures and the checks come from the API.
 * API: GET/PUT /orders/:id/dispatch, PUT/GET /orders/:id/dispatch/files/:kind, POST /orders/:id/dispatch/done,
 * POST /orders/:id/invoice, GET /orders/:id/invoice/{pdf,document}, POST /orders/:id/invoice/send.
 */
import clsx from 'clsx';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, MessageCircle, Paperclip, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, Card, ErrorNote, Input, Sheet, Spinner, Textarea, errorMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { date, money, waLink } from '@/lib/format';
import type { Dispatch, DispatchBlock, DispatchFileKind } from '@/lib/types';
import { t } from '@/strings';
import { LetterheadPrintSheet } from './LetterheadPrintSheet';

const s = t.dispatch;
const FILES: DispatchFileKind[] = ['weight_slip', 'lr_copy'];
type Form = Record<'truck_no' | 'driver_name' | 'driver_phone' | 'transporter' | 'eway_bill_no' | 'lr_no' | 'weight_kg' | 'lot' | 'note', string>;
const toForm = (d: Dispatch | null): Form => ({
  truck_no: d?.truck_no ?? '', driver_name: d?.driver_name ?? '', driver_phone: d?.driver_phone ?? '', transporter: d?.transporter ?? '', eway_bill_no: d?.eway_bill_no ?? '',
  lr_no: d?.lr_no ?? '', weight_kg: d?.weight_kg ?? '', lot: d?.lot ?? '', note: d?.note ?? '',
});

/** @param props.orderId — a domestic order with an issued PI. @param props.isAdmin — may make the tax invoice. @param props.buyerPhone — for the WhatsApp link. @param props.buyerEmail — shown in the e-mail confirm. */
export function DispatchCard({ orderId, isAdmin, buyerPhone, buyerEmail, showPreview = false }: { orderId: string; isAdmin: boolean; buyerPhone?: string | null; buyerEmail?: string | null; showPreview?: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['orders', orderId, 'dispatch'], queryFn: () => api.get<DispatchBlock>(`/orders/${orderId}/dispatch`) });
  const [f, setF] = useState<Form>(toForm(null));
  const [fields, setFields] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState<'invoice' | 'done' | 'email' | null>(null);
  // the "Print on letterhead" preview of the tax invoice
  const [letterhead, setLetterhead] = useState(false);
  useEffect(() => { if (q.data) setF(toForm(q.data.dispatch)); }, [q.data?.dispatch?.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['orders'] }); void qc.invalidateQueries({ queryKey: ['dispatch'] }); };
  const save = useMutation({
    mutationFn: () => api.put<DispatchBlock>(`/orders/${orderId}/dispatch`, Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() || null]))),
    onSuccess: () => { refresh(); setFields({}); toast(s.saved); },
    onError: (e) => { toast(errorMessage(e), 'error'); setFields((e as { fields?: Record<string, string> }).fields ?? {}); },
  });
  const act = useMutation({
    mutationFn: async (what: 'invoice' | 'done' | 'email') => {
      if (what === 'invoice') { const r = await api.post<DispatchBlock>(`/orders/${orderId}/invoice`, {}); return r.pdf?.status === 'failed' ? s.invoicePdfFailed(r.invoice?.number ?? '', r.pdf.error ?? '') : s.invoiceMade(r.invoice?.number ?? ''); }
      if (what === 'done') { await api.post(`/orders/${orderId}/dispatch/done`, {}); return s.doneToast; }
      const r = await api.post<{ to: string }>(`/orders/${orderId}/invoice/send`, {}); return s.emailed(r.to);
    },
    onSuccess: (msg) => { refresh(); toast(msg); setConfirm(null); },
    onError: (e) => { toast(errorMessage(e), 'error'); setConfirm(null); },
  });
  const preview = useQuery({ queryKey: ['orders', orderId, 'invoice', q.data?.invoice?.number, q.data?.dispatch?.dispatched_at], enabled: showPreview && !!q.data?.invoice, queryFn: () => api.get<{ html: string }>(`/orders/${orderId}/invoice/document`) });

  if (q.isPending) return <Card className="p-5"><Spinner /></Card>;
  if (q.isError || !q.data) return <Card className="p-5"><ErrorNote error={q.error} onRetry={() => void q.refetch()} /></Card>;
  const { dispatch: dp, invoice: inv, dispatch_checks: c, message } = q.data;
  if (!c) return <Card className="p-5"><h2 className="text-[17px] font-semibold text-ink">{s.title}</h2><p className="mt-2 text-sm text-ink-muted">{s.exportNote}</p></Card>;
  const locked = c.dispatched;
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const checks: [string, boolean][] = [[s.checkPaid, c.paid], [s.checkInvoice, c.invoiced], [s.checkTruck, !!dp?.truck_no], ...(c.eway_needed ? [[s.checkEway, !!dp?.eway_bill_no] as [string, boolean]] : [])];

  return (
    <Card className="p-5">
      <h2 className="text-[17px] font-semibold text-ink">{s.title}</h2>
      {locked && dp?.dispatched_on && <p className="mt-1 text-sm font-semibold text-success-ink">{s.dispatchedOn(date(dp.dispatched_on), dp.dispatched_by_name ?? '')}</p>}
      {inv && (
        <div className="mt-3 rounded-lg bg-surface-muted px-3 py-2.5 text-sm">
          <p className="font-semibold text-ink">{s.invoice(inv.number, date(inv.date))}</p>
          <p className="mt-0.5 text-ink-muted">{s.placeOfSupply}: {inv.place_of_supply || '—'} · {s.invoiceTotal}: <span className="font-semibold tabular-nums text-ink">{money(inv.grand_total, inv.currency)}</span></p>
        </div>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Input label={s.truck} value={f.truck_no} error={fields.truck_no} disabled={locked} onChange={set('truck_no')} />
        <Input label={s.transporter} optional value={f.transporter} disabled={locked} onChange={set('transporter')} />
        <Input label={s.driver} optional value={f.driver_name} disabled={locked} onChange={set('driver_name')} />
        <Input label={s.driverPhone} optional inputMode="tel" value={f.driver_phone} error={fields.driver_phone} disabled={locked} onChange={set('driver_phone')} />
        <Input label={s.lr} optional value={f.lr_no} disabled={locked} onChange={set('lr_no')} />
        <Input label={s.eway} optional={!c.eway_needed} inputMode="numeric" value={f.eway_bill_no} error={fields.eway_bill_no} hint={s.ewayHint(c.eway_limit)} disabled={locked} onChange={set('eway_bill_no')} />
        <Input label={s.weight} optional inputMode="decimal" value={f.weight_kg} error={fields.weight_kg} hint={s.weightHint} disabled={locked} onChange={set('weight_kg')} />
        <Input label={s.lot} optional value={f.lot} disabled={locked} onChange={set('lot')} />
        <Textarea label={s.note} optional rows={2} wrapperClassName="sm:col-span-2" value={f.note} disabled={locked} onChange={set('note')} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {FILES.map((k) => <FileButton key={k} orderId={orderId} kind={k} file={dp?.files?.[k] ?? null} locked={locked} onDone={refresh} />)}
        {!locked && <Button variant="secondary" className="ml-auto" loading={save.isPending} onClick={() => save.mutate()}>{s.save}</Button>}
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
        {!inv && !c.paid && <p className="mt-2 text-xs text-ink-muted">{s.needPaid}</p>}
        {!inv && c.paid && !isAdmin && <p className="mt-2 text-xs text-ink-muted">{s.needAdmin}</p>}
        {inv && !locked && c.missing.length > 0 && <p className="mt-2 text-xs text-warning-ink">{s.missing(c.missing)}</p>}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {!inv && isAdmin && <Button disabled={!c.ready_to_invoice} onClick={() => setConfirm('invoice')}>{s.makeInvoice}</Button>}
        {inv && !locked && <Button disabled={!c.ready_to_dispatch} onClick={() => setConfirm('done')}>{s.markDone}</Button>}
        {inv && <Button variant="secondary" onClick={() => void api.download(`/orders/${orderId}/invoice/pdf`, `${inv.number.replace(/[^A-Za-z0-9.-]+/g, '-')}.pdf`).catch((e) => toast(errorMessage(e), 'error'))}>{s.pdf}</Button>}
        {inv && <Button variant="secondary" onClick={() => setLetterhead(true)}>{t.letterhead.button}</Button>}
        {inv && locked && <Button onClick={() => setConfirm('email')}>{s.email}</Button>}
        {inv && locked && message && buyerPhone && <a href={waLink(buyerPhone, message)} target="_blank" rel="noopener noreferrer" className="tap inline-flex h-10 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-semibold text-ink-secondary hover:bg-surface-hover"><MessageCircle className="h-4 w-4" aria-hidden />{s.whatsapp}</a>}
      </div>

      {message && inv && (
        <details className="mt-3 text-sm">
          <summary className="tap cursor-pointer font-semibold text-brandgreen">{s.message}</summary>
          <p className="mt-2 whitespace-pre-line rounded-lg bg-surface-muted px-3 py-2 text-ink-secondary">{message}</p>
        </details>
      )}

      {showPreview && inv && (
        <div className="mt-4">
          <h3 className="text-sm font-semibold text-ink">{s.preview}</h3>
          {preview.isPending ? <Spinner /> : preview.isError ? <ErrorNote error={preview.error} /> : (
            <iframe title={s.preview} srcDoc={preview.data.html} sandbox="allow-same-origin" className="mt-2 h-[560px] w-full rounded-lg border border-line bg-white" />
          )}
        </div>
      )}

      <Sheet open={confirm !== null} onClose={() => setConfirm(null)} title={confirm === 'invoice' ? s.invoiceTitle : confirm === 'done' ? s.doneTitle : s.emailTitle}
        footer={<div className="flex gap-2"><Button variant="secondary" className="flex-1" onClick={() => setConfirm(null)}>{s.cancel}</Button><Button className="flex-[2]" loading={act.isPending} onClick={() => confirm && act.mutate(confirm)}>{s.yes}</Button></div>}>
        <p className="text-base text-ink-secondary">{confirm === 'invoice' ? s.invoiceText : confirm === 'done' ? s.doneText : s.emailText(buyerEmail ?? '')}</p>
      </Sheet>
      {inv && <LetterheadPrintSheet open={letterhead} onClose={() => setLetterhead(false)} title={t.letterhead.invoiceTitle} docPath={`/orders/${orderId}/invoice/document`} pdfPath={`/orders/${orderId}/invoice/pdf`} fileName={inv.number} />}
    </Card>
  );
}

/** Uploads the weight slip or LR copy (image or PDF, up to 5 MB) and opens the stored one. */
function FileButton({ orderId, kind, file, locked, onDone }: { orderId: string; kind: DispatchFileKind; file: { name: string; url: string } | null; locked: boolean; onDone: () => void }) {
  const toast = useToast();
  const up = useMutation({
    mutationFn: (f: File) => api.putFile(`/orders/${orderId}/dispatch/files/${kind}`, f),
    onSuccess: () => { onDone(); toast(s.fileSaved); },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  const label = s.files[kind] ?? kind;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {file && <button type="button" onClick={() => void api.openFile(file.url).catch((e) => toast(errorMessage(e), 'error'))} className="tap inline-flex items-center gap-1 text-xs font-semibold text-brandgreen hover:underline"><Paperclip className="h-3.5 w-3.5" aria-hidden />{label}: {file.name}</button>}
      {!locked && (
        <label className={clsx('tap inline-flex cursor-pointer items-center gap-1 rounded-lg border border-line px-3 text-xs font-semibold text-ink-secondary hover:bg-surface-hover', up.isPending && 'opacity-60')}>
          <Paperclip className="h-3.5 w-3.5" aria-hidden />{file ? s.replace(label) : s.upload(label)}
          <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" disabled={up.isPending}
            onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ''; if (!x) return; if (x.size > 5 * 1024 * 1024) { toast(s.tooBig, 'error'); return; } up.mutate(x); }} />
        </label>
      )}
    </span>
  );
}
