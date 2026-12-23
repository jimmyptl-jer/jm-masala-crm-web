/**
 * "Credit / debit notes" card of the deal page (part B of the books, 23 Dec 2026): for an order with a GST tax invoice, the notes made
 * against it (credit notes JM/CN/..., debit notes JM/DN/...) with their print preview (the same viewer and options as the tax invoice), and
 * what is left of the invoice. Admin and accounts (canKeepBooks) make a note: credit or debit, the reason, and per invoice line a quantity
 * (returned / short) or a taxable value (price adjustment). The API works out the GST, the total and the limits, numbers the note and
 * posts it; a note is never changed or deleted. Shown to the roles that read the books. API: GET / POST /orders/:id/credit-notes,
 * GET /orders/:id/credit-notes/:nid/document | /pdf.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, ConfirmDialog, ErrorNote, Input, Select, Sheet, Spinner, Textarea, errorMessage, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { inr } from '@/lib/accounting';
import { date as fmtDate } from '@/lib/format';
import type { CreditNote, CreditNotesBlock } from '@/lib/receivables';
import { rcv } from '@/strings/receivables';
import { LetterheadPrintSheet } from './LetterheadPrintSheet';

const s = rcv.notes;
type By = 'skip' | 'qty' | 'value';

export function CreditNotesCard({ orderId, canMake }: { orderId: string; canMake: boolean }) {
  const q = useQuery({ queryKey: ['orders', orderId, 'credit-notes'], queryFn: () => api.get<CreditNotesBlock>(`/orders/${orderId}/credit-notes`) });
  const [making, setMaking] = useState(false);
  const [printing, setPrinting] = useState<CreditNote | null>(null);
  if (q.isPending) return <Card className="p-4"><Spinner /></Card>;
  if (q.isError) return <Card className="p-4"><ErrorNote error={q.error} onRetry={() => void q.refetch()} /></Card>;
  const inv = q.data.invoice;
  if (!inv) return null;
  return (
    <Card className="space-y-3 p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-ink">{s.title}</h2>
          <p className="text-xs text-ink-muted">{s.subtitle(inv.number)} · {s.remaining}: <span className="font-semibold tabular-nums text-ink">{inr(inv.remaining)}</span></p>
        </div>
        {canMake && <Button variant="secondary" onClick={() => setMaking(true)}>{s.add}</Button>}
      </div>
      {q.data.data.length === 0 ? <p className="text-sm text-ink-muted">{s.none}</p> : (
        <ul className="divide-y divide-line-soft">{q.data.data.map((n) => (
          <li key={n.id} className="flex flex-wrap items-center gap-3 py-2.5">
            <div className="min-w-[12rem] flex-1">
              <div className="font-semibold text-ink">{n.number} <span className="text-xs font-normal text-ink-muted">· {s.kind[n.kind]} · {s.reason[n.reason]}</span></div>
              <div className="text-xs text-ink-muted">{fmtDate(n.date)} · {s.madeBy(n.created_by_name)}{n.reason_note ? ` · ${n.reason_note}` : ''}</div>
            </div>
            <div className={n.kind === 'credit' ? 'font-bold tabular-nums text-danger-ink' : 'font-bold tabular-nums text-ink'}>{n.kind === 'credit' ? '−' : '+'}{inr(n.grand_total)}</div>
            <Button variant="secondary" className="text-xs" onClick={() => setPrinting(n)}><Printer className="h-4 w-4" aria-hidden />{s.print}</Button>
          </li>
        ))}</ul>
      )}
      {printing && <LetterheadPrintSheet open onClose={() => setPrinting(null)} title={printing.number} docPath={`/orders/${orderId}/credit-notes/${printing.id}/document`}
        pdfPath={`/orders/${orderId}/credit-notes/${printing.id}/pdf`} fileName={printing.number} />}
      {making && <NoteForm orderId={orderId} block={q.data} onClose={() => setMaking(false)} />}
    </Card>
  );
}

function NoteForm({ orderId, block, onClose }: { orderId: string; block: CreditNotesBlock; onClose: () => void }) {
  const inv = block.invoice!;
  const toast = useToast();
  const qc = useQueryClient();
  const [kind, setKind] = useState<'credit' | 'debit'>('credit');
  const [reason, setReason] = useState<'return' | 'price' | 'short_weight' | 'other'>('return');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<Record<number, { by: By; v: string }>>({});
  const [confirm, setConfirm] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const chosen = inv.lines.filter((l) => (lines[l.line]?.by ?? 'skip') !== 'skip');
  const body = () => ({
    kind, reason, reason_note: note.trim() || null,
    lines: chosen.map((l) => { const x = lines[l.line]!; return x.by === 'qty' ? { line: l.line, quantity: x.v.trim() } : { line: l.line, value: x.v.trim() }; }),
  });
  const save = useMutation({
    mutationFn: () => api.post<{ note: CreditNote }>(`/orders/${orderId}/credit-notes`, body()),
    onSuccess: (r) => { toast(s.made(r.note.number)); void qc.invalidateQueries({ queryKey: ['orders', orderId] }); void qc.invalidateQueries({ queryKey: ['accounting'] }); onClose(); },
    onError: (e) => { setConfirm(false); if (e instanceof ApiError && e.fields) setFields(e.fields); toast(errorMessage(e)); },
  });
  const fieldFor = (i: number) => fields[`lines.${i}.quantity`] ?? fields[`lines.${i}.value`] ?? fields[`lines.${i}.line`];
  return (
    <Sheet open onClose={onClose} title={s.add} wide
      footer={<Button className="w-full" disabled={!chosen.length || chosen.some((l) => !lines[l.line]!.v.trim())} onClick={() => setConfirm(true)}>{s.save}</Button>}>
      <div className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2">
          <Select label={s.kindLabel} value={kind} onChange={(e) => setKind(e.target.value as 'credit' | 'debit')}>
            <option value="credit">{s.credit}</option><option value="debit">{s.debit}</option>
          </Select>
          <Select label={s.reasonLabel} value={reason} onChange={(e) => setReason(e.target.value as typeof reason)} error={fields.reason}>
            {Object.entries(s.reason).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </div>
        <Textarea label={s.noteLabel} optional value={note} onChange={(e) => setNote(e.target.value)} error={fields.reason_note} />
        <div className="space-y-2">
          <h3 className="text-sm font-bold text-ink">{s.linesTitle}</h3>
          {fields.lines && <p className="text-sm font-semibold text-danger-ink">{fields.lines}</p>}
          {inv.lines.map((l) => {
            const x = lines[l.line] ?? { by: 'skip' as By, v: '' };
            const idx = chosen.findIndex((c) => c.line === l.line);
            return (
              <div key={l.line} className="rounded-lg border border-line p-3">
                <div className="font-semibold text-ink">{l.name}{l.grade ? ` – ${l.grade}` : ''}</div>
                <div className="text-xs text-ink-muted">{s.left(l.quantity_left, l.unit, l.taxable_left)} · GST {l.gst_rate}%</div>
                <div className="mt-2 grid gap-3 md:grid-cols-2">
                  <Select label={s.by} value={x.by} onChange={(e) => setLines({ ...lines, [l.line]: { by: e.target.value as By, v: '' } })}>
                    <option value="skip">{s.skip}</option><option value="qty">{s.byQty}</option><option value="value">{s.byValue}</option>
                  </Select>
                  {x.by !== 'skip' && <Input label={x.by === 'qty' ? `${s.qty} (${l.unit})` : s.value} inputMode="decimal" value={x.v} error={idx >= 0 ? fieldFor(idx) : undefined}
                    onChange={(e) => setLines({ ...lines, [l.line]: { ...x, v: e.target.value } })} />}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <ConfirmDialog open={confirm} title={s.confirmTitle} message={s.confirm} confirmLabel={s.save} busy={save.isPending} onConfirm={() => save.mutate()} onClose={() => setConfirm(false)} />
    </Sheet>
  );
}
