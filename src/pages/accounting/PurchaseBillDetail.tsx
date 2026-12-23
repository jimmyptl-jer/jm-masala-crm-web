/**
 * Purchase bill page (route `/accounting/purchase-bills/:id`; admin, accounts, auditor): the supplier, lines with GST, totals, the
 * supplier's invoice files, and once posted what is paid, debit-noted and still owed, its journal, payments and debit notes. Admin and
 * accounts: a draft can be edited, deleted or posted (posting locks it); a posted bill is corrected only by a debit note to the supplier
 * (purchase return or price difference), made in a sheet here. API: GET/DELETE /accounting/purchase-bills/:id, POST .../post,
 * POST/GET/DELETE .../attachments, POST /accounting/purchase-debit-notes.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { Paperclip } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { Button, Card, ConfirmDialog, ErrorNote, Input, NumberInput, Select, Sheet, Spinner, StatGrid, StatTile, StatusChip, Textarea, errorMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { inr, inrCell } from '@/lib/accounting';
import { date as fmtDate, todayIST } from '@/lib/format';
import { fieldErrors, type PurchaseBill } from '@/lib/purchases';
import { canKeepBooks } from '@/lib/roles';
import { pur } from '@/strings/purchases';

const b = pur.bills;
const dn = pur.debitNote;
const th = 'px-3 py-2.5';
const num = 'px-3 py-2.5 text-right tabular-nums';

function DebitNoteSheet({ bill, onClose, onDone }: { bill: PurchaseBill; onClose: () => void; onDone: (no: string) => void }) {
  const [reason, setReason] = useState<'purchase_return' | 'price_difference'>('price_difference');
  const [d, setD] = useState(todayIST());
  const [note, setNote] = useState('');
  const [vals, setVals] = useState<Record<string, string>>({});
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const chosen = bill.lines.filter((l) => vals[l.id]);
  const make = useMutation({
    mutationFn: () => api.post<{ no: string }>('/accounting/purchase-debit-notes', { bill_id: bill.id, date: d, reason, note: note.trim() || null, lines: chosen.map((l) => (reason === 'purchase_return' ? { bill_line_id: l.id, qty: vals[l.id] } : { bill_line_id: l.id, taxable: vals[l.id] })) }),
    onSuccess: (x) => onDone(x.no),
    onError: (e) => { setError(errorMessage(e)); setErrs(fieldErrors(e)); },
  });
  return (
    <Sheet open onClose={onClose} title={dn.title} footer={<Button className="w-full" loading={make.isPending} disabled={!chosen.length} onClick={() => { setError(null); setErrs({}); make.mutate(); }}>{dn.create}</Button>}>
      <div className="space-y-3">
        <Select label={dn.reason} value={reason} onChange={(e) => { setReason(e.target.value as typeof reason); setVals({}); }}>
          <option value="price_difference">{dn.reasons.price_difference}</option><option value="purchase_return">{dn.reasons.purchase_return}</option>
        </Select>
        <Input label={pur.common.date} type="date" min={bill.bill_date} max={todayIST()} value={d} error={errs.date} onChange={(e) => setD(e.target.value)} />
        <p className="text-sm text-ink-muted">{dn.pick}{reason === 'purchase_return' ? ` ${dn.returnNote}` : ''}</p>
        {bill.lines.map((l, i) => {
          const at = chosen.indexOf(l);
          const err = at >= 0 ? errs[`lines.${at}.${reason === 'purchase_return' ? 'qty' : 'taxable'}`] ?? errs[`lines.${at}.bill_line_id`] : undefined;
          return (
            <div key={l.id} className="rounded-lg border border-line p-3">
              <p className="text-sm font-semibold text-ink">{i + 1}. {l.lot ? `${l.lot.lot_no} · ` : ''}{l.description ?? l.account.name}</p>
              <p className="text-xs text-ink-muted">{l.qty} {l.unit} × ₹{l.rate} = {inr(l.taxable)} · GST {l.gst_rate}%</p>
              <NumberInput label={reason === 'purchase_return' ? `${dn.qty} (${l.unit})` : dn.taxable} optional decimals={reason === 'purchase_return' ? 3 : 2} value={vals[l.id] ?? ''} error={err} onChange={(v) => setVals({ ...vals, [l.id]: v })} wrapperClassName="mt-2" />
            </div>
          );
        })}
        <Textarea label={pur.common.note} optional rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        {errs.lines && <p className="text-sm text-danger-ink">{errs.lines}</p>}
        {error && <p role="alert" className="text-sm text-danger-ink">{error}</p>}
      </div>
    </Sheet>
  );
}

export default function PurchaseBillDetail() {
  const { id = '' } = useParams();
  const { role } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState<'post' | 'delete' | null>(null);
  const [debit, setDebit] = useState(false);
  const q = useQuery({ queryKey: ['accounting', 'purchase-bills', id], queryFn: () => api.get<PurchaseBill>(`/accounting/purchase-bills/${id}`) });
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['accounting'] }); };
  const post = useMutation({ mutationFn: () => api.post<PurchaseBill>(`/accounting/purchase-bills/${id}/post`), onSuccess: (x) => { setConfirm(null); refresh(); toast(x.posted_journal ? `${b.postedOk} · ${x.posted_journal}` : b.postedNoJournal); }, onError: (e) => { setConfirm(null); toast(errorMessage(e), 'error'); } });
  const del = useMutation({ mutationFn: () => api.del(`/accounting/purchase-bills/${id}`), onSuccess: () => { refresh(); toast(b.deleted); nav('/accounting/purchase-bills'); }, onError: (e) => toast(errorMessage(e), 'error') });
  const addFile = useMutation({ mutationFn: (f: File) => api.putFile(`/accounting/purchase-bills/${id}/attachments`, f), onSuccess: refresh, onError: (e) => toast(errorMessage(e), 'error') });
  const rmFile = useMutation({ mutationFn: (fid: string) => api.del(`/accounting/purchase-bills/${id}/attachments/${fid}`), onSuccess: refresh, onError: (e) => toast(errorMessage(e), 'error') });
  if (q.isPending) return <Spinner />;
  if (q.isError) return <ErrorNote error={q.error} onRetry={() => void q.refetch()} />;
  const x = q.data;
  const write = canKeepBooks(role);
  const draft = x.status === 'draft';
  return (
    <div className="space-y-4 md:space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Link to="/accounting/purchase-bills" className="inline-flex min-h-tap items-center text-sm font-semibold text-paprika hover:underline">{pur.common.back}</Link>
          <h1 className="mt-1 break-words text-[22px] font-bold leading-tight tracking-tight text-ink md:text-[26px]">{x.bill_no} <StatusChip tone={draft ? 'waiting' : 'done'}>{draft ? b.draft : b.posted}</StatusChip></h1>
          <p className="mt-1 text-sm text-ink-muted"><Link to={`/accounting/suppliers/${x.supplier.id}`} className="font-semibold text-ink hover:underline">{x.supplier.name}</Link>{x.supplier.gstin ? ` · ${x.supplier.gstin}` : ''} · {fmtDate(x.bill_date)}{x.due_date ? ` · ${b.dueDate} ${fmtDate(x.due_date)}` : ''}{x.posted_by_name ? ` · ${b.postedBy(x.posted_by_name)}` : ''}</p>
        </div>
        {write && <div className="flex flex-wrap gap-2">
          {draft && <Button variant="danger" onClick={() => setConfirm('delete')}>{b.delete}</Button>}
          {draft && <Link to={`/accounting/purchase-bills/${id}/edit`} className="tap inline-flex h-11 items-center rounded-lg border border-paprika bg-surface px-4 text-sm font-bold text-paprika hover:bg-paprika-50">{b.editTitle}</Link>}
          {draft && <Button onClick={() => setConfirm('post')}>{b.post}</Button>}
          {!draft && <Button variant="secondary" onClick={() => setDebit(true)}>{dn.make}</Button>}
        </div>}
      </div>

      <StatGrid long className="md:grid-cols-4">
        <StatTile label={pur.common.total} value={inr(x.totals.total)} sub={x.interstate ? b.interstate : b.intrastate} />
        {!draft && <StatTile label={b.debitNoted} value={inr(x.debit_noted ?? '0.00')} />}
        {!draft && <StatTile label={b.paid} value={inr(x.paid ?? '0.00')} />}
        {!draft && <StatTile label={b.outstanding} value={inr(x.outstanding ?? '0.00')} tone={x.outstanding && x.outstanding !== '0.00' ? 'paprika' : 'default'} />}
      </StatGrid>

      <Card className="overflow-hidden">
        <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[900px]">
          <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted">
            <th className={`${th} md:pl-5`}>{b.description}</th><th className={th}>{b.hsn}</th><th className={num}>{b.qty}</th><th className={num}>{b.rate}</th><th className={num}>{b.taxable}</th><th className={num}>{b.gst}</th>
            {x.interstate ? <th className={num}>{b.igst}</th> : <><th className={num}>{b.cgst}</th><th className={num}>{b.sgst}</th></>}<th className={`${num} md:pr-5`}>{b.lineTotal}</th>
          </tr></thead>
          <tbody className="divide-y divide-line-soft">{x.lines.map((l) => (
            <tr key={l.id}>
              <td className={`${th} md:pl-5`}><span className="font-semibold text-ink">{l.description ?? l.account.name}</span><div className="text-xs text-ink-muted">{b.kinds[l.kind]}{l.lot ? ` · ${l.lot.lot_no}` : ''} · {l.account.code} {l.account.name}{!l.itc ? ` · ${b.itcHint}` : ''}</div></td>
              <td className={th}>{l.hsn ?? '—'}</td><td className={num}>{l.qty} {l.unit}</td><td className={num}>{inr(l.rate)}</td><td className={num}>{inr(l.taxable)}</td><td className={num}>{l.gst_rate}%</td>
              {x.interstate ? <td className={num}>{inrCell(l.igst)}</td> : <><td className={num}>{inrCell(l.cgst)}</td><td className={num}>{inrCell(l.sgst)}</td></>}
              <td className={`${num} font-semibold md:pr-5`}>{inr(l.total)}</td>
            </tr>
          ))}</tbody>
          <tfoot><tr className="border-t-[1.5px] border-line-strong font-bold">
            <td className={`${th} md:pl-5`} colSpan={4}>{pur.common.total}{x.totals.round_off !== '0.00' ? ` (${b.roundOff}: ${x.totals.round_off})` : ''}</td><td className={num}>{inr(x.totals.taxable)}</td><td />
            {x.interstate ? <td className={num}>{inr(x.totals.igst)}</td> : <><td className={num}>{inr(x.totals.cgst)}</td><td className={num}>{inr(x.totals.sgst)}</td></>}<td className={`${num} md:pr-5`}>{inr(x.totals.total)}</td>
          </tr></tfoot>
        </table></div>
      </Card>

      <div className="grid items-start gap-4 md:gap-[18px] xl:grid-cols-2">
        <Card className="p-4 md:px-5 md:py-[18px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-ink">{b.files}</h2>
            {write && <label className={clsx('tap inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-sm font-semibold text-ink-secondary hover:bg-surface-hover', addFile.isPending && 'opacity-60')}>
              <Paperclip className="h-4 w-4" aria-hidden />{b.addFile}
              <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" disabled={addFile.isPending} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; if (f.size > 10 * 1024 * 1024) { toast(b.tooBig, 'error'); return; } addFile.mutate(f); }} />
            </label>}
          </div>
          {x.attachments.length === 0 ? <p className="mt-2 text-sm text-ink-muted">{b.noFiles}</p> : (
            <ul className="mt-2 divide-y divide-line-soft text-sm">{x.attachments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-2 py-2">
                <button type="button" className="font-semibold text-paprika hover:underline" onClick={() => void api.openFile(a.url).catch((e) => toast(errorMessage(e), 'error'))}>{a.name}</button>
                <span className="text-xs text-ink-muted">{a.uploaded_by_name}</span>
                {write && <Button variant="ghost" className="ml-auto min-h-10 text-xs" loading={rmFile.isPending} onClick={() => rmFile.mutate(a.id)}>{b.removeFile}</Button>}
              </li>
            ))}</ul>
          )}
        </Card>
        {!draft && <Card className="p-4 md:px-5 md:py-[18px]">
          <h2 className="text-base font-bold text-ink">{pur.common.journal}</h2>
          <p className="mt-1 text-sm">{x.journal ? <Link to={`/accounting/journals/${x.journal.id}`} className="font-semibold text-paprika hover:underline">{x.journal.no}</Link> : <span className="text-ink-muted">{b.postedNoJournal}</span>}</p>
          <h3 className="mt-3 text-sm font-bold text-ink">{b.payments}</h3>
          {(x.payments ?? []).length === 0 ? <p className="text-sm text-ink-muted">—</p> : <ul className="text-sm">{x.payments!.map((p) => <li key={p.id} className="flex justify-between py-1"><span>{fmtDate(p.date)} · {pur.payments.states[p.status] ?? p.status}</span><span className="tabular-nums">{inr(p.amount)}</span></li>)}</ul>}
          <h3 className="mt-3 text-sm font-bold text-ink">{b.debitNotes}</h3>
          {x.debit_notes.length === 0 ? <p className="text-sm text-ink-muted">{b.noDebitNotes}</p> : <ul className="text-sm">{x.debit_notes.map((n) => <li key={n.id} className="flex justify-between py-1"><span>{n.no} · {fmtDate(n.date)}</span><span className="tabular-nums">{inr(n.total)}</span></li>)}</ul>}
        </Card>}
      </div>
      {x.notes && <p className="text-sm text-ink-secondary">{x.notes}</p>}
      <ConfirmDialog open={confirm === 'post'} title={b.postTitle} message={b.postMessage} confirmLabel={b.post} busy={post.isPending} onConfirm={() => post.mutate()} onClose={() => setConfirm(null)} />
      <ConfirmDialog open={confirm === 'delete'} title={b.deleteTitle} message={b.deleteMessage} confirmLabel={b.delete} danger busy={del.isPending} onConfirm={() => del.mutate()} onClose={() => setConfirm(null)} />
      {debit && <DebitNoteSheet bill={x} onClose={() => setDebit(false)} onDone={(no) => { setDebit(false); refresh(); toast(dn.created(no)); }} />}
    </div>
  );
}
