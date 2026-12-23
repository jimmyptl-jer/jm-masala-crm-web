/**
 * Supplier payments (route `/accounting/supplier-payments`; admin, accounts, auditor). The list (status filter: waiting for approval,
 * posted, rejected) with what each payment was set against and the advance left. Admin and accounts record a payment in a sheet: supplier,
 * date, bank or cash, amount, mode, UTR, TDS when deducted (never assumed), and either "oldest first" or amounts set by hand against the
 * supplier's open bills and lots; the rest is an advance. Above Settings `accounting.payment_approval_above` it waits: an administrator
 * (not the one who entered it) approves or rejects it; an administrator can also cancel a posted payment (its journal is reversed). Admin
 * and accounts apply a payment's advance to open bills later. `?new=1&supplier_id=` opens the sheet. Every figure is the API's.
 * API: GET/POST /accounting/supplier-payments, POST .../:id/approve | reject | cancel | apply-advance, GET /accounting/suppliers/:id/open-items,
 * GET /accounting/supplier-payments/accounts.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { FilterBar } from '@/components/accounting/foundation';
import { SearchSelect } from '@/components/SearchSelect';
import { Button, Card, EmptyState, ErrorNote, Input, NumberInput, PageHeader, Segmented, Select, Sheet, Spinner, StatusChip, Textarea, errorMessage, useToast } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { inr } from '@/lib/accounting';
import { date as fmtDate, todayIST } from '@/lib/format';
import { fieldErrors, useOpenItems, usePayAccounts, useSuppliers, type SupplierPayment } from '@/lib/purchases';
import { canKeepBooks, isAdmin } from '@/lib/roles';
import { pur } from '@/strings/purchases';

const p = pur.payments;
const th = 'px-3 py-2.5';
const num = 'px-3 py-2.5 text-right tabular-nums';
const MODES = ['neft', 'rtgs', 'imps', 'upi', 'cheque', 'cash', 'other'] as const;

function PaymentSheet({ supplierId, onClose, onSaved }: { supplierId: string; onClose: () => void; onSaved: (x: SupplierPayment) => void }) {
  const suppliers = useSuppliers('active');
  const accounts = usePayAccounts();
  const [f, setF] = useState({ supplier_id: supplierId, date: todayIST(), account_id: '', amount: '', mode: 'neft', utr: '', tds_section: '', tds_rate: '', tds_amount: '', note: '' });
  const [manual, setManual] = useState<'auto' | 'manual'>('auto');
  const [alloc, setAlloc] = useState<Record<string, string>>({});
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const open = useOpenItems(f.supplier_id);
  const supplier = suppliers.data?.data.find((x) => x.id === f.supplier_id);
  const save = useMutation({
    mutationFn: () => api.post<SupplierPayment>('/accounting/supplier-payments', {
      supplier_id: f.supplier_id, date: f.date, account_id: f.account_id, amount: f.amount, mode: f.mode, utr: f.utr.trim() || null, note: f.note.trim() || null,
      tds: f.tds_amount ? { section: f.tds_section.trim(), rate: f.tds_rate || '0', amount: f.tds_amount } : null,
      ...(manual === 'manual' ? { allocations: (open.data?.data ?? []).filter((i) => alloc[`${i.kind}:${i.id}`]).map((i) => ({ kind: i.kind, id: i.id, amount: alloc[`${i.kind}:${i.id}`] })) } : {}),
    }),
    onSuccess: onSaved,
    onError: (e) => { setError(errorMessage(e)); setErrs(fieldErrors(e)); },
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <Sheet open onClose={onClose} title={p.add} wide footer={<Button className="w-full" loading={save.isPending} onClick={() => { setError(null); setErrs({}); save.mutate(); }}>{pur.common.save}</Button>}>
      <div className="space-y-3">
        <SearchSelect label={pur.common.supplier} value={f.supplier_id} error={errs.supplier_id} placeholder={pur.common.chooseSupplier} onChange={(v) => { setF({ ...f, supplier_id: v }); setAlloc({}); }}
          options={(suppliers.data?.data ?? []).map((x) => ({ value: x.id, label: x.name, sub: x.gstin ?? '' }))} />
        <div className="grid grid-cols-2 gap-2">
          <Input label={pur.common.date} type="date" max={todayIST()} value={f.date} error={errs.date} onChange={set('date')} />
          <Select label={p.paidFrom} value={f.account_id} error={errs.account_id} onChange={set('account_id')}>
            <option value="">{p.choosePaidFrom}</option>
            {(accounts.data?.data ?? []).map((a) => <option key={a.id} value={a.id}>{a.code} {a.name}</option>)}
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <NumberInput label={p.amount} value={f.amount} error={errs.amount} hint={p.amountHint} onChange={(v) => setF({ ...f, amount: v })} />
          <Select label={p.mode} value={f.mode} error={errs.mode} onChange={set('mode')}>{MODES.map((m) => <option key={m} value={m}>{p.modes[m]}</option>)}</Select>
        </div>
        <Input label={p.utr} optional value={f.utr} error={errs.utr} onChange={set('utr')} />
        <fieldset className="space-y-2 rounded-lg border border-line p-3">
          <legend className="px-1 text-[12.5px] font-bold text-ink-muted">{p.tds}</legend>
          <div className="grid grid-cols-3 gap-2">
            <Input label={p.tdsSection} optional placeholder={supplier?.tds_section ?? ''} value={f.tds_section} error={errs['tds.section']} onChange={set('tds_section')} />
            <NumberInput label={p.tdsRate} optional decimals={3} value={f.tds_rate} error={errs['tds.rate']} onChange={(v) => setF({ ...f, tds_rate: v })} />
            <NumberInput label={p.tdsAmount} optional value={f.tds_amount} error={errs['tds.amount']} onChange={(v) => setF({ ...f, tds_amount: v })} />
          </div>
          <p className="text-xs text-ink-muted">{p.tdsHint}</p>
        </fieldset>
        <Segmented label={p.allocation} value={manual} onChange={setManual} options={[{ value: 'auto', label: p.allocAuto }, { value: 'manual', label: p.allocManual }]} />
        {f.supplier_id && (open.data?.data.length === 0 ? <p className="text-sm text-ink-muted">{p.noOpen}</p> : (
          <ul className="divide-y divide-line-soft rounded-lg border border-line text-sm">{(open.data?.data ?? []).map((i, n) => (
            <li key={`${i.kind}:${i.id}`} className="flex flex-wrap items-center gap-2 px-3 py-2">
              <span className="min-w-0 flex-1"><b className="text-ink">{i.label}</b> <span className="text-xs text-ink-muted">{fmtDate(i.date)} · {pur.suppliers.colOpen} {inr(i.outstanding)}</span></span>
              {manual === 'manual' && <NumberInput label={pur.common.amount} value={alloc[`${i.kind}:${i.id}`] ?? ''} error={errs[`allocations.${n}.amount`]} onChange={(v) => setAlloc({ ...alloc, [`${i.kind}:${i.id}`]: v })} wrapperClassName="w-36" />}
            </li>
          ))}</ul>
        ))}
        <p className="text-xs text-ink-muted">{p.allocHint}</p>
        {errs.allocations && <p className="text-sm text-danger-ink">{errs.allocations}</p>}
        <Textarea label={pur.common.note} optional rows={2} value={f.note} onChange={set('note')} />
        {error && <p role="alert" className="text-sm text-danger-ink">{error}</p>}
      </div>
    </Sheet>
  );
}

export default function SupplierPayments() {
  const { role } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState('');
  const [reasonFor, setReasonFor] = useState<{ id: string; action: 'reject' | 'cancel' } | null>(null);
  const [reason, setReason] = useState('');
  const list = useQuery({ queryKey: ['accounting', 'supplier-payments', status], queryFn: () => api.get<{ data: SupplierPayment[] }>(`/accounting/supplier-payments${qs({ status })}`) });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['accounting'] });
  const act = useMutation({
    mutationFn: ({ id, action, body }: { id: string; action: 'approve' | 'reject' | 'cancel' | 'apply-advance'; body?: unknown }) => api.post<SupplierPayment>(`/accounting/supplier-payments/${id}/${action}`, body ?? {}),
    onSuccess: (_x, v) => { refresh(); setReasonFor(null); setReason(''); toast(v.action === 'approve' ? p.approved : v.action === 'reject' ? p.rejectedOk : v.action === 'cancel' ? p.cancelledOk : p.applied); },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  const write = canKeepBooks(role);
  const admin = isAdmin(role);
  const sheetOpen = params.get('new') === '1';
  const closeSheet = () => { const n = new URLSearchParams(params); n.delete('new'); n.delete('supplier_id'); setParams(n, { replace: true }); };
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={p.title} subtitle={p.subtitle} action={write ? <Button onClick={() => setParams({ new: '1' })}>{p.add}</Button> : undefined} />
      <FilterBar>
        <Select label={p.filterStatus} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">{pur.common.all}</option><option value="pending_approval">{p.waiting}</option><option value="posted">{p.posted}</option><option value="rejected">{p.rejected}</option>
        </Select>
      </FilterBar>
      {list.isPending ? <Spinner /> : list.isError ? <ErrorNote error={list.error} onRetry={() => void list.refetch()} /> : list.data.data.length === 0 ? <EmptyState title={p.empty} /> : (
        <Card className="overflow-hidden">
          <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[960px]">
            <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted">
              <th className={`${th} md:pl-5`}>{p.colDate}</th><th className={th}>{p.colSupplier}</th><th className={th}>{p.colFrom}</th><th className={num}>{p.colAmount}</th><th className={num}>{p.colTds}</th><th className={th}>{p.colAlloc}</th><th className={th}>{p.colStatus}</th><th className={`${th} md:pr-5`} />
            </tr></thead>
            <tbody className="divide-y divide-line-soft">{list.data.data.map((x) => (
              <tr key={x.id} className="align-top hover:bg-surface-hover">
                <td className={`${th} md:pl-5`}>{fmtDate(x.date)}<div className="text-xs text-ink-muted">{p.modes[x.mode] ?? x.mode}{x.utr ? ` · ${x.utr}` : ''}</div></td>
                <td className={th}><Link to={`/accounting/suppliers/${x.supplier.id}`} className="font-semibold text-paprika hover:underline">{x.supplier.name}</Link><div className="text-xs text-ink-muted">{p.by(x.created_by.name)}</div></td>
                <td className={`${th} text-ink-secondary`}>{x.account.code} {x.account.name}</td>
                <td className={`${num} font-semibold`}>{inr(x.amount)}</td>
                <td className={num}>{x.tds ? <>{inr(x.tds.amount)}<div className="text-xs text-ink-muted">{x.tds.section} @ {x.tds.rate}%</div></> : ''}</td>
                <td className={`${th} text-ink-secondary`}>
                  {x.allocations.map((a) => <div key={`${a.kind}${a.id}`}>{a.label}: <span className="tabular-nums">{inr(a.amount)}</span></div>)}
                  {x.applications.flatMap((ap) => ap.allocations).map((a, i) => <div key={`ap${i}`} className="text-xs">{a.label}: <span className="tabular-nums">{inr(a.amount)}</span></div>)}
                  {x.advance_left !== '0.00' && <div className="text-xs font-semibold text-ink">{p.advanceLeft}: {inr(x.advance_left)}</div>}
                </td>
                <td className={th}><StatusChip tone={x.status === 'posted' ? 'done' : x.status === 'pending_approval' ? 'waiting' : 'overdue'}>{p.states[x.status]}</StatusChip>{x.rejected_reason && <div className="text-xs text-ink-muted">{x.rejected_reason}</div>}{x.journals.length > 0 && <div className="text-xs text-ink-muted">{x.journals.join(', ')}</div>}</td>
                <td className={`${th} md:pr-5`}><div className="flex flex-wrap justify-end gap-1">
                  {admin && x.status === 'pending_approval' && <><Button className="min-h-10 text-xs" loading={act.isPending} onClick={() => act.mutate({ id: x.id, action: 'approve' })}>{p.approve}</Button><Button variant="secondary" className="min-h-10 text-xs" onClick={() => setReasonFor({ id: x.id, action: 'reject' })}>{p.reject}</Button></>}
                  {write && x.status === 'posted' && x.advance_left !== '0.00' && <Button variant="secondary" className="min-h-10 text-xs" loading={act.isPending} onClick={() => act.mutate({ id: x.id, action: 'apply-advance', body: { date: todayIST() } })}>{p.applyAdvance}</Button>}
                  {admin && x.status === 'posted' && <Button variant="ghost" className="min-h-10 text-xs" onClick={() => setReasonFor({ id: x.id, action: 'cancel' })}>{p.cancel}</Button>}
                </div></td>
              </tr>
            ))}</tbody>
          </table></div>
        </Card>
      )}
      {sheetOpen && <PaymentSheet supplierId={params.get('supplier_id') ?? ''} onClose={closeSheet} onSaved={(x) => { closeSheet(); refresh(); toast(x.status === 'pending_approval' ? p.waitsNote : p.recorded); }} />}
      {reasonFor && (
        <Sheet open onClose={() => setReasonFor(null)} title={reasonFor.action === 'reject' ? p.rejectTitle : p.cancelTitle} footer={<Button variant="danger" className="w-full" loading={act.isPending} disabled={!reason.trim()} onClick={() => act.mutate({ id: reasonFor.id, action: reasonFor.action, body: { reason: reason.trim() } })}>{reasonFor.action === 'reject' ? p.reject : p.cancel}</Button>}>
          <div className="space-y-3">{reasonFor.action === 'cancel' && <p className="text-sm text-ink-muted">{p.cancelMessage}</p>}<Textarea label={p.reasonLabel} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
        </Sheet>
      )}
    </div>
  );
}
