/**
 * Expenses (route `/accounting/expenses`; admin, accounts, auditor reads). Three tabs:
 *   Vouchers              every expense voucher, newest first; a row opens it (bill, journal, and the actions its status allows).
 *   Waiting for approval  the vouchers an administrator approves or rejects (the rule: Settings `accounting.expense_approval_above`,
 *                         changed here by an administrator).
 *   Recurring             templates (monthly rent ...). There is no timer in the API: opening this page (admin, accounts) calls
 *                         POST /accounting/expense-templates/run, which makes the drafts that are due.
 * The form takes the amount before GST, the rate, CGST+SGST or IGST and whether input credit is eligible; the API works out GST and total.
 * One order, or a split over several orders (amounts summing to the amount before GST). Bills: PDF or photo, PUT .../bill.
 * API: /accounting/expenses (+ /:id, submit, approve, reject, post, reverse, bill), /accounting/expense-settings, /accounting/expense-templates.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { SearchSelect } from '@/components/SearchSelect';
import { AccountPicker } from '@/components/accounting/foundation';
import { Button, Card, ConfirmDialog, EmptyState, ErrorNote, Input, NumberInput, PageHeader, Segmented, Select, Sheet, Spinner, StatusChip, useToast, type StatusTone } from '@/components/ui';
import { api, ApiError, qs } from '@/lib/api';
import { inr, useAccounts } from '@/lib/accounting';
import { GST_RATES, useMoneyAccounts, useOrderOptions, useSupplierOptions, type Advance, type Template, type Voucher } from '@/lib/banking';
import { hasRoute, PROBE_ID } from '@/lib/config';
import { date as fmtDate, todayIST } from '@/lib/format';
import { expenses as x } from '@/strings/expenses';

const TONE: Record<string, StatusTone> = { draft: 'neutral', pending: 'waiting', approved: 'info', posted: 'done', rejected: 'overdue', cancelled: 'neutral' };
type ListReply = { data: Voucher[]; counts: Record<string, number>; approval_above: string | null };

export default function Expenses() {
  const qc = useQueryClient();
  const toast = useToast();
  const [tab, setTab] = useState<'all' | 'queue' | 'templates'>('all');
  const [editing, setEditing] = useState<Voucher | 'new' | null>(null);
  const [open, setOpen] = useState<Voucher | null>(null);
  const [limitOpen, setLimitOpen] = useState(false);
  const q = useQuery({ queryKey: ['accounting', 'expenses', tab], queryFn: () => api.get<ListReply>(`/accounting/expenses${qs({ status: tab === 'queue' ? 'pending' : undefined })}`), enabled: tab !== 'templates' });
  const canKeep = hasRoute('POST', '/accounting/expenses');
  // no scheduler in the API: the recurring drafts that are due are made when this page opens
  const ran = useRef(false);
  useEffect(() => {
    if (ran.current || !hasRoute('POST', '/accounting/expense-templates/run')) return;
    ran.current = true;
    api.post<{ created: string[] }>('/accounting/expense-templates/run').then((r) => { if (r.created.length) { toast(x.templatesMade(r.created.length)); void qc.invalidateQueries({ queryKey: ['accounting', 'expenses'] }); } }).catch(() => undefined);
  }, [qc, toast]);
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={x.title} subtitle={x.subtitle}
        actions={hasRoute('PUT', '/accounting/expense-settings') ? <Button variant="secondary" onClick={() => setLimitOpen(true)}>{x.setLimit}</Button> : undefined}
        action={canKeep ? <Button onClick={() => setEditing('new')}>{x.newVoucher}</Button> : undefined} />
      <Segmented value={tab} onChange={setTab} options={[{ value: 'all', label: x.tabs.all }, { value: 'queue', label: `${x.tabs.queue}${q.data?.counts.pending ? ` (${q.data.counts.pending})` : ''}` }, { value: 'templates', label: x.tabs.templates }]} />
      {tab === 'templates' ? <Templates /> : q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : (
        <>
          <p className="text-sm text-ink-muted">{x.approvalRule(q.data.approval_above)}</p>
          {q.data.data.length === 0 ? <EmptyState title={tab === 'queue' ? x.noQueue : x.noVouchers} /> : (
            <Card className="overflow-hidden">
              <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[860px]">
                <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-semibold text-ink-muted">
                  <th className="px-5 py-2.5">{x.colNo}</th><th className="px-3 py-2.5">{x.colDate}</th><th className="px-3 py-2.5">{x.colAccount}</th><th className="px-3 py-2.5">{x.colSupplier}</th>
                  <th className="px-3 py-2.5 text-right">{x.colTaxable}</th><th className="px-3 py-2.5 text-right">{x.colGst}</th><th className="px-3 py-2.5 text-right">{x.colTotal}</th><th className="px-5 py-2.5">{x.colStatus}</th>
                </tr></thead>
                <tbody className="divide-y divide-line-soft">{q.data.data.map((v) => (
                  <tr key={v.id} className="cursor-pointer hover:bg-surface-hover" onClick={() => setOpen(v)}>
                    <td className="px-5 py-2.5 font-semibold text-paprika">{v.no}</td>
                    <td className="px-3 py-2.5 text-ink">{fmtDate(v.date)}</td>
                    <td className="px-3 py-2.5 break-words text-ink">{v.account_code} {v.account_name}</td>
                    <td className="px-3 py-2.5 break-words text-ink-secondary">{v.supplier?.name ?? ''}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink">{inr(v.taxable_amount)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink">{v.gst_amount === '0.00' ? '' : inr(v.gst_amount)}</td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-ink">{inr(v.total)}</td>
                    <td className="px-5 py-2.5"><StatusChip tone={TONE[v.status] ?? 'neutral'}>{x.status[v.status]}</StatusChip></td>
                  </tr>
                ))}</tbody>
              </table></div>
            </Card>
          )}
        </>
      )}
      {editing && <VoucherForm voucher={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {open && <VoucherSheet voucher={open} onClose={() => setOpen(null)} onEdit={(v) => { setOpen(null); setEditing(v); }} />}
      {limitOpen && <LimitSheet current={q.data?.approval_above ?? null} onClose={() => setLimitOpen(false)} />}
    </div>
  );
}

function LimitSheet({ current, onClose }: { current: string | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [v, setV] = useState(current ?? '');
  const save = useMutation({ mutationFn: () => api.put('/accounting/expense-settings', { expense_approval_above: v === '' ? null : v }), onSuccess: () => { void qc.invalidateQueries({ queryKey: ['accounting', 'expenses'] }); toast(x.limitSaved); onClose(); } });
  return (
    <Sheet open onClose={onClose} title={x.setLimit} footer={<div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>{x.cancel}</Button><Button loading={save.isPending} onClick={() => save.mutate()}>{x.save}</Button></div>}>
      {save.isError && <ErrorNote error={save.error} />}
      <NumberInput label={x.limitLabel} hint={x.limitHint} optional value={v} onChange={setV} />
    </Sheet>
  );
}

type Form = {
  date: string; account_id: string; taxable_amount: string; gst_rate: string; gst_type: 'cgst_sgst' | 'igst'; itc_eligible: boolean; supplier_id: string; supplier_name: string;
  bill_no: string; order_id: string; split: boolean; allocations: { order_id: string; amount: string }[]; responsibility: Voucher['responsibility']; recoverable_amount: string;
  paid_from: Voucher['paid_from']; paid_account_id: string; advance_id: string; narration: string;
};

function VoucherForm({ voucher, onClose }: { voucher: Voucher | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const accounts = useAccounts();
  const money = useMoneyAccounts();
  const orders = useOrderOptions();
  const suppliers = useSupplierOptions();
  const advances = useQuery({ queryKey: ['accounting', 'employee-advances', 'open'], queryFn: () => api.get<{ data: Advance[] }>('/accounting/employee-advances?open=true').then((r) => r.data) });
  const [f, setF] = useState<Form>(() => ({
    date: voucher?.date ?? todayIST(), account_id: voucher?.account_id ?? '', taxable_amount: voucher?.taxable_amount ?? '', gst_rate: voucher?.gst_rate ?? '0',
    gst_type: voucher?.gst_type ?? 'cgst_sgst', itc_eligible: voucher?.itc_eligible ?? true, supplier_id: voucher?.supplier?.id ?? '', supplier_name: voucher?.supplier?.id ? '' : voucher?.supplier?.name ?? '',
    bill_no: voucher?.bill_no ?? '', order_id: voucher?.order_id ?? '', split: !!voucher?.allocations?.length, allocations: voucher?.allocations ?? [], responsibility: voucher?.responsibility ?? 'seller',
    recoverable_amount: voucher?.recoverable_amount ?? '', paid_from: voucher?.paid_from ?? 'bank', paid_account_id: voucher?.paid_account_id ?? '', advance_id: voucher?.advance_id ?? '', narration: voucher?.narration ?? '',
  }));
  const [bill, setBill] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (p: Partial<Form>) => setF((o) => ({ ...o, ...p }));
  const save = useMutation({
    mutationFn: async (submit: boolean) => {
      const body = {
        date: f.date, account_id: f.account_id, taxable_amount: f.taxable_amount, gst_rate: f.gst_rate, gst_type: f.gst_type, itc_eligible: f.itc_eligible,
        supplier_id: f.supplier_id || null, supplier_name: f.supplier_id ? null : f.supplier_name || null, bill_no: f.bill_no || null,
        order_id: f.split ? null : f.order_id || null, allocations: f.split ? f.allocations : null, responsibility: f.responsibility, recoverable_amount: f.recoverable_amount || null,
        paid_from: f.paid_from, paid_account_id: f.paid_from === 'bank' || f.paid_from === 'cash' ? f.paid_account_id || null : null,
        advance_id: f.paid_from === 'employee_advance' ? f.advance_id || null : null, narration: f.narration || null, submit,
      };
      const v = voucher ? await api.put<Voucher>(`/accounting/expenses/${voucher.id}`, body) : await api.post<Voucher>('/accounting/expenses', body);
      if (bill) await api.putFile<Voucher>(`/accounting/expenses/${v.id}/bill`, bill);
      return v;
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['accounting'] }); toast(x.saved); onClose(); },
    onError: (e) => { if (e instanceof ApiError && e.fields) setErrors(e.fields); },
  });
  const expenseAccounts = (accounts.data?.data ?? []).filter((a) => a.type === 'expense');
  const moneyList = (money.data ?? []).filter((a) => a.active && a.group === (f.paid_from === 'cash' ? 'cash' : 'bank'));
  return (
    <Sheet open onClose={onClose} title={voucher ? `${x.formTitle} ${voucher.no}` : x.newVoucher} wide footer={
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>{x.cancel}</Button>
        <Button variant="secondary" loading={save.isPending && save.variables === false} onClick={() => save.mutate(false)}>{x.saveDraft}</Button>
        <Button loading={save.isPending && save.variables === true} onClick={() => save.mutate(true)}>{x.saveSubmit}</Button>
      </div>
    }>
      <div className="space-y-3">
        {save.isError && !(save.error instanceof ApiError && save.error.fields) && <ErrorNote error={save.error} />}
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label={x.date} type="date" value={f.date} error={errors.date} onChange={(e) => set({ date: e.target.value })} />
          <AccountPicker label={x.account} value={f.account_id} onChange={(v) => set({ account_id: v })} accounts={expenseAccounts} error={errors.account_id} />
          <NumberInput label={x.taxable} value={f.taxable_amount} error={errors.taxable_amount} onChange={(v) => set({ taxable_amount: v })} />
          <Select label={x.gstRate} value={f.gst_rate} error={errors.gst_rate} onChange={(e) => set({ gst_rate: e.target.value })}>{GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}</Select>
          {f.gst_rate !== '0' && <Select label={x.gstType} value={f.gst_type} onChange={(e) => set({ gst_type: e.target.value as Form['gst_type'] })}>{Object.entries(x.gstTypes).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>}
          {f.gst_rate !== '0' && <label className="inline-flex min-h-11 items-center gap-2 self-end text-sm text-ink-secondary"><input type="checkbox" className="h-4 w-4 accent-paprika" checked={f.itc_eligible} onChange={(e) => set({ itc_eligible: e.target.checked })} />{x.itc}</label>}
          {hasRoute('GET', '/accounting/suppliers') && <SearchSelect label={x.supplier} optional value={f.supplier_id} onChange={(v) => set({ supplier_id: v })} options={suppliers.data ?? []} error={errors.supplier_id} />}
          {!f.supplier_id && <Input label={x.supplierName} optional value={f.supplier_name} onChange={(e) => set({ supplier_name: e.target.value })} />}
          <Input label={x.billNo} optional value={f.bill_no} onChange={(e) => set({ bill_no: e.target.value })} />
          <Select label={x.paidFrom} value={f.paid_from} error={errors.paid_from} onChange={(e) => set({ paid_from: e.target.value as Form['paid_from'], paid_account_id: '' })}>{Object.entries(x.paidFroms).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
          {(f.paid_from === 'bank' || f.paid_from === 'cash') && <Select label={x.paidAccount} value={f.paid_account_id} error={errors.paid_account_id} onChange={(e) => set({ paid_account_id: e.target.value })}><option value="" />{moneyList.map((a) => <option key={a.id} value={a.id}>{a.code} {a.name}</option>)}</Select>}
          {f.paid_from === 'employee_advance' && <Select label={x.advance} value={f.advance_id} error={errors.advance_id} onChange={(e) => set({ advance_id: e.target.value })}><option value="" />{(advances.data ?? []).map((a) => <option key={a.id} value={a.id}>{a.employee.name} · {fmtDate(a.date)} · {inr(a.outstanding)}</option>)}</Select>}
        </div>
        <Card className="space-y-3 p-3">
          <label className="inline-flex min-h-11 items-center gap-2 text-sm text-ink-secondary"><input type="checkbox" className="h-4 w-4 accent-paprika" checked={f.split} onChange={(e) => set({ split: e.target.checked, allocations: e.target.checked && f.allocations.length === 0 ? [{ order_id: f.order_id, amount: f.taxable_amount }] : f.allocations })} />{x.split}</label>
          {!f.split ? <SearchSelect label={x.order} optional value={f.order_id} onChange={(v) => set({ order_id: v })} options={orders.data ?? []} error={errors.order_id} /> : (
            <div className="space-y-2">
              <p className="text-xs text-ink-muted">{x.splitHint}</p>
              {errors.allocations && <p className="text-sm font-bold text-danger">{errors.allocations}</p>}
              {f.allocations.map((a, i) => (
                <div key={i} className="flex flex-wrap items-end gap-2">
                  <div className="min-w-[12rem] flex-1"><SearchSelect label={`${x.order} ${i + 1}`} value={a.order_id} onChange={(v) => set({ allocations: f.allocations.map((y, k) => (k === i ? { ...y, order_id: v } : y)) })} options={orders.data ?? []} error={errors[`allocations.${i}.order_id`]} /></div>
                  <NumberInput wrapperClassName="w-40" label={x.taxable} value={a.amount} error={errors[`allocations.${i}.amount`]} onChange={(v) => set({ allocations: f.allocations.map((y, k) => (k === i ? { ...y, amount: v } : y)) })} />
                  <Button variant="ghost" onClick={() => set({ allocations: f.allocations.filter((_, k) => k !== i) })}>{x.remove}</Button>
                </div>
              ))}
              <Button variant="secondary" onClick={() => set({ allocations: [...f.allocations, { order_id: '', amount: '' }] })}>{x.addOrder}</Button>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label={x.responsibility} value={f.responsibility} onChange={(e) => set({ responsibility: e.target.value as Form['responsibility'] })}>{Object.entries(x.responsibilities).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
            {f.responsibility !== 'seller' && <NumberInput label={x.recoverable} optional value={f.recoverable_amount} error={errors.recoverable_amount} onChange={(v) => set({ recoverable_amount: v })} />}
          </div>
        </Card>
        <Input label={x.narration} optional value={f.narration} onChange={(e) => set({ narration: e.target.value })} />
        <Input label={x.bill} optional type="file" accept=".pdf,image/jpeg,image/png,image/webp" onChange={(e) => setBill(e.target.files?.[0] ?? null)} />
      </div>
    </Sheet>
  );
}

function VoucherSheet({ voucher: v, onClose, onEdit }: { voucher: Voucher; onClose: () => void; onEdit: (v: Voucher) => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [revDate, setRevDate] = useState('');
  const [mode, setMode] = useState<'reject' | 'reverse' | 'delete' | null>(null);
  const act = useMutation({
    mutationFn: (what: string) => what === 'delete' ? api.del(`/accounting/expenses/${v.id}`) : api.post(`/accounting/expenses/${v.id}/${what}`, what === 'reject' || what === 'reverse' ? { reason, date: revDate || null } : {}),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['accounting'] }); toast(x.saved); onClose(); },
  });
  const upload = useMutation({ mutationFn: (file: File) => api.putFile(`/accounting/expenses/${v.id}/bill`, file), onSuccess: () => { void qc.invalidateQueries({ queryKey: ['accounting', 'expenses'] }); toast(x.billSaved); } });
  const can = (what: string) => hasRoute('POST', `/accounting/expenses/${PROBE_ID}/${what}`);
  const row = (k: string, val: string | null | undefined) => val ? <div className="flex flex-wrap justify-between gap-2 py-1.5 text-sm"><span className="text-ink-muted">{k}</span><span className="break-words text-right text-ink">{val}</span></div> : null;
  return (
    <Sheet open onClose={onClose} title={`${v.no} · ${x.status[v.status]}`} wide>
      <div className="space-y-3">
        {act.isError && <ErrorNote error={act.error} />}
        {v.rejected_reason && <p className="text-sm font-bold text-danger">{x.rejected(v.rejected_reason)}</p>}
        <Card className="divide-y divide-line-soft p-4">
          {row(x.date, fmtDate(v.date))}
          {row(x.account, `${v.account_code} ${v.account_name}`)}
          {row(x.taxable, inr(v.taxable_amount))}
          {v.gst_amount !== '0.00' && row(`${x.colGst} ${v.gst_rate}%${v.itc_eligible ? '' : ' *'}`, v.gst_type === 'igst' ? `IGST ${inr(v.igst)}` : `CGST ${inr(v.cgst)} + SGST ${inr(v.sgst)}`)}
          {row(x.colTotal, inr(v.total))}
          {row(x.supplier, v.supplier?.name)}
          {row(x.billNo, v.bill_no)}
          {row(x.paidFrom, x.paidFroms[v.paid_from])}
          {v.order_id && <div className="py-1.5 text-sm"><Link to={`/orders/${v.order_id}`} className="text-paprika hover:underline">{x.order}</Link></div>}
          {v.allocations?.map((a, i) => <div key={i} className="flex justify-between py-1.5 text-sm"><Link to={`/orders/${a.order_id}`} className="text-paprika hover:underline">{x.order} {i + 1}</Link><span className="tabular-nums">{inr(a.amount)}</span></div>)}
          {row(x.responsibility, x.responsibilities[v.responsibility])}
          {v.recoverable_amount && row(x.recoverable, inr(v.recoverable_amount))}
          {row(x.narration, v.narration)}
          {v.journal_id && <div className="py-1.5 text-sm">{x.journal}: <Link to={`/accounting/journals/${v.journal_id}`} className="font-semibold text-paprika hover:underline">{v.journal_no}</Link></div>}
        </Card>
        <div className="flex flex-wrap items-end gap-2">
          {v.bill && <Button variant="secondary" onClick={() => void api.openFile(v.bill!.url)}>{x.openBill}</Button>}
          {hasRoute('PUT', `/accounting/expenses/${PROBE_ID}/bill`) && !(v.bill && (v.status === 'posted' || v.status === 'cancelled')) && (
            <Input wrapperClassName="flex-1 min-w-[14rem]" label={x.bill} type="file" accept=".pdf,image/jpeg,image/png,image/webp" onChange={(e) => { const file = e.target.files?.[0]; if (file) upload.mutate(file); }} />
          )}
        </div>
        {upload.isError && <ErrorNote error={upload.error} />}
        {(mode === 'reject' || mode === 'reverse') && (
          <Card className="space-y-3 p-3">
            <p className="text-sm font-bold text-ink">{mode === 'reject' ? x.rejectTitle : x.reverseTitle}</p>
            {mode === 'reverse' && <p className="text-sm text-ink-secondary">{x.reverseMsg}</p>}
            <Input label={x.reason} value={reason} onChange={(e) => setReason(e.target.value)} />
            {mode === 'reverse' && <Input label={x.reversalDate} type="date" optional value={revDate} onChange={(e) => setRevDate(e.target.value)} />}
            <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setMode(null)}>{x.cancel}</Button><Button variant="danger" disabled={reason.trim().length < 3} loading={act.isPending} onClick={() => act.mutate(mode)}>{mode === 'reject' ? x.reject : x.reverse}</Button></div>
          </Card>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {v.status === 'draft' && hasRoute('DELETE', `/accounting/expenses/${PROBE_ID}`) && <Button variant="danger" onClick={() => setMode('delete')}>{x.delete}</Button>}
          {(v.status === 'draft' || v.status === 'rejected') && hasRoute('PUT', `/accounting/expenses/${PROBE_ID}`) && <Button variant="secondary" onClick={() => onEdit(v)}>{x.edit}</Button>}
          {(v.status === 'draft' || v.status === 'rejected') && can('submit') && <Button loading={act.isPending && act.variables === 'submit'} onClick={() => act.mutate('submit')}>{x.submit}</Button>}
          {v.status === 'pending' && can('reject') && <Button variant="danger" onClick={() => setMode('reject')}>{x.reject}</Button>}
          {v.status === 'pending' && can('approve') && <Button loading={act.isPending && act.variables === 'approve'} onClick={() => act.mutate('approve')}>{x.approve}</Button>}
          {v.status === 'approved' && can('post') && <Button loading={act.isPending && act.variables === 'post'} onClick={() => act.mutate('post')}>{x.postNow}</Button>}
          {v.status === 'posted' && can('reverse') && <Button variant="danger" onClick={() => setMode('reverse')}>{x.reverse}</Button>}
        </div>
      </div>
      <ConfirmDialog open={mode === 'delete'} title={x.deleteQ} confirmLabel={x.delete} danger busy={act.isPending} onConfirm={() => act.mutate('delete')} onClose={() => setMode(null)} />
    </Sheet>
  );
}

function Templates() {
  const [editing, setEditing] = useState<Template | 'new' | null>(null);
  const q = useQuery({ queryKey: ['accounting', 'expense-templates'], queryFn: () => api.get<{ data: Template[] }>('/accounting/expense-templates') });
  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-muted">{x.noScheduler}</p>
      {hasRoute('POST', '/accounting/expense-templates') && <Button variant="secondary" onClick={() => setEditing('new')}>{x.newTemplate}</Button>}
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : q.data.data.length === 0 ? <EmptyState title={x.noTemplates} /> : (
        <Card className="overflow-hidden">
          <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[640px]">
            <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-semibold text-ink-muted"><th className="px-5 py-2.5">{x.templateName}</th><th className="px-3 py-2.5">{x.day}</th><th className="px-3 py-2.5 text-right">{x.colTotal}</th><th className="px-3 py-2.5">{x.lastMade}</th><th className="px-5 py-2.5">{x.active}</th></tr></thead>
            <tbody className="divide-y divide-line-soft">{q.data.data.map((t) => (
              <tr key={t.id} className="cursor-pointer hover:bg-surface-hover" onClick={() => setEditing(t)}>
                <td className="px-5 py-2.5 font-semibold text-paprika">{t.name}</td><td className="px-3 py-2.5 text-ink">{t.day}</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-ink">{inr(t.total)}</td><td className="px-3 py-2.5 text-ink-secondary">{t.last_month ?? '—'}</td>
                <td className="px-5 py-2.5"><StatusChip tone={t.active ? 'done' : 'neutral'}>{t.active ? x.active : '—'}</StatusChip></td>
              </tr>
            ))}</tbody>
          </table></div>
        </Card>
      )}
      {editing && <TemplateForm template={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function TemplateForm({ template: t, onClose }: { template: Template | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const accounts = useAccounts();
  const money = useMoneyAccounts();
  const [f, setF] = useState({
    name: t?.name ?? '', account_id: t?.account_id ?? '', taxable_amount: t?.taxable_amount ?? '', gst_rate: t?.gst_rate ?? '0', gst_type: t?.gst_type ?? 'cgst_sgst',
    itc_eligible: t?.itc_eligible ?? true, supplier_name: t?.supplier?.name ?? '', paid_from: t?.paid_from ?? 'bank', paid_account_id: t?.paid_account_id ?? '',
    narration: t?.narration ?? '', day: String(t?.day ?? 1), start_month: t?.start_month ?? todayIST().slice(0, 7), active: t?.active ?? true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: () => {
      const body = { ...f, day: Number(f.day), supplier_id: t?.supplier?.id ?? null, supplier_name: t?.supplier?.id ? null : f.supplier_name || null, paid_account_id: f.paid_from === 'bank' || f.paid_from === 'cash' ? f.paid_account_id || null : null, narration: f.narration || null };
      return t ? api.put(`/accounting/expense-templates/${t.id}`, body) : api.post('/accounting/expense-templates', body);
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['accounting', 'expense-templates'] }); toast(x.templateSaved); onClose(); },
    onError: (e) => { if (e instanceof ApiError && e.fields) setErrors(e.fields); },
  });
  const del = useMutation({ mutationFn: () => api.del(`/accounting/expense-templates/${t!.id}`), onSuccess: () => { void qc.invalidateQueries({ queryKey: ['accounting', 'expense-templates'] }); onClose(); } });
  const set = (p: Partial<typeof f>) => setF((o) => ({ ...o, ...p }));
  const moneyList = (money.data ?? []).filter((a) => a.active && a.group === (f.paid_from === 'cash' ? 'cash' : 'bank'));
  return (
    <Sheet open onClose={onClose} title={t ? t.name : x.newTemplate} wide footer={
      <div className="flex flex-wrap justify-end gap-2">
        {t && hasRoute('DELETE', `/accounting/expense-templates/${PROBE_ID}`) && <Button variant="danger" loading={del.isPending} onClick={() => del.mutate()}>{x.remove}</Button>}
        <Button variant="ghost" onClick={onClose}>{x.cancel}</Button>
        {hasRoute('POST', '/accounting/expense-templates') && <Button loading={save.isPending} onClick={() => save.mutate()}>{x.save}</Button>}
      </div>
    }>
      <div className="grid gap-3 sm:grid-cols-2">
        {(save.isError && !(save.error instanceof ApiError && save.error.fields)) && <div className="sm:col-span-2"><ErrorNote error={save.error} /></div>}
        <Input label={x.templateName} value={f.name} error={errors.name} onChange={(e) => set({ name: e.target.value })} />
        <AccountPicker label={x.account} value={f.account_id} onChange={(v) => set({ account_id: v })} accounts={(accounts.data?.data ?? []).filter((a) => a.type === 'expense')} error={errors.account_id} />
        <NumberInput label={x.taxable} value={f.taxable_amount} error={errors.taxable_amount} onChange={(v) => set({ taxable_amount: v })} />
        <Select label={x.gstRate} value={f.gst_rate} onChange={(e) => set({ gst_rate: e.target.value })}>{GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}</Select>
        {f.gst_rate !== '0' && <Select label={x.gstType} value={f.gst_type} onChange={(e) => set({ gst_type: e.target.value as 'cgst_sgst' | 'igst' })}>{Object.entries(x.gstTypes).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>}
        {f.gst_rate !== '0' && <label className="inline-flex min-h-11 items-center gap-2 self-end text-sm text-ink-secondary"><input type="checkbox" className="h-4 w-4 accent-paprika" checked={f.itc_eligible} onChange={(e) => set({ itc_eligible: e.target.checked })} />{x.itc}</label>}
        <Input label={x.supplierName} optional value={f.supplier_name} disabled={!!t?.supplier?.id} onChange={(e) => set({ supplier_name: e.target.value })} />
        <Select label={x.paidFrom} value={f.paid_from} error={errors.paid_from} onChange={(e) => set({ paid_from: e.target.value as typeof f.paid_from, paid_account_id: '' })}>{(['bank', 'cash', 'outstanding'] as const).map((k) => <option key={k} value={k}>{x.paidFroms[k]}</option>)}</Select>
        {(f.paid_from === 'bank' || f.paid_from === 'cash') && <Select label={x.paidAccount} value={f.paid_account_id} error={errors.paid_account_id} onChange={(e) => set({ paid_account_id: e.target.value })}><option value="" />{moneyList.map((a) => <option key={a.id} value={a.id}>{a.code} {a.name}</option>)}</Select>}
        <Input label={x.day} type="number" min={1} max={28} value={f.day} error={errors.day} onChange={(e) => set({ day: e.target.value })} />
        <Input label={x.startMonth} type="month" value={f.start_month} error={errors.start_month} onChange={(e) => set({ start_month: e.target.value })} />
        <Input label={x.narration} optional value={f.narration} onChange={(e) => set({ narration: e.target.value })} />
        <label className="inline-flex min-h-11 items-center gap-2 text-sm text-ink-secondary"><input type="checkbox" className="h-4 w-4 accent-paprika" checked={f.active} onChange={(e) => set({ active: e.target.checked })} />{x.active}</label>
      </div>
    </Sheet>
  );
}
