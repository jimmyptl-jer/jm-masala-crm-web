/**
 * Fixed assets (route `/accounting/assets`; admin, accounts, auditor reads): the asset register on a date (cost, depreciation this financial
 * year, total depreciation, book value, with totals), "Add asset" (admin, accounts: post the purchase now, link a posted journal or expense
 * voucher, or an asset bought before the books start), the monthly depreciation run (admin: what will be posted, then post) and disposal
 * (admin). Book depreciation only; every figure comes from the API.
 * API: GET /accounting/assets/register?date, POST /accounting/assets, GET / POST /accounting/assets/depreciation, POST /accounting/assets/:id/dispose.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { SearchSelect } from '@/components/SearchSelect';
import { AccountPicker } from '@/components/accounting/foundation';
import { Button, Card, EmptyState, ErrorNote, Input, NumberInput, PageHeader, Select, Sheet, Spinner, StatusChip, useToast } from '@/components/ui';
import { api, ApiError, qs } from '@/lib/api';
import { inr, useAccounts } from '@/lib/accounting';
import { useMoneyAccounts, useSupplierOptions, type Asset, type DepRun, type Voucher } from '@/lib/banking';
import { hasRoute, PROBE_ID } from '@/lib/config';
import { date as fmtDate, dateTime, todayIST } from '@/lib/format';
import { expenses as x } from '@/strings/expenses';

export default function FixedAssets() {
  const [day, setDay] = useState(todayIST());
  const [adding, setAdding] = useState(false);
  const [running, setRunning] = useState(false);
  const [disposing, setDisposing] = useState<Asset | null>(null);
  const q = useQuery({ queryKey: ['accounting', 'assets', 'register', day], queryFn: () => api.get<{ data: Asset[]; totals: { cost: string; depreciation_this_year: string; accumulated_depreciation: string; book_value: string } }>(`/accounting/assets/register${qs({ date: day })}`) });
  const canDispose = hasRoute('POST', `/accounting/assets/${PROBE_ID}/dispose`);
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={x.faTitle} subtitle={x.faSubtitle}
        actions={<Button variant="secondary" onClick={() => setRunning(true)}>{x.depRun}</Button>}
        action={hasRoute('POST', '/accounting/assets') ? <Button onClick={() => setAdding(true)}>{x.newAsset}</Button> : undefined} />
      <Card className="p-3 md:p-4"><Input wrapperClassName="max-w-xs" label={x.registerDate} type="date" value={day} onChange={(e) => setDay(e.target.value || todayIST())} /></Card>
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : q.data.data.length === 0 ? <EmptyState title={x.noAssets} /> : (
        <Card className="overflow-hidden">
          <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[980px]">
            <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-semibold text-ink-muted">
              <th className="px-5 py-2.5">{x.colName}</th><th className="px-3 py-2.5">{x.colCategory}</th><th className="px-3 py-2.5">{x.colBought}</th><th className="px-3 py-2.5">{x.colMethod}</th>
              <th className="px-3 py-2.5 text-right">{x.colCost}</th><th className="px-3 py-2.5 text-right">{x.colDepYear}</th><th className="px-3 py-2.5 text-right">{x.colAccDep}</th><th className="px-3 py-2.5 text-right">{x.colBookValue}</th><th className="px-5 py-2.5" />
            </tr></thead>
            <tbody className="divide-y divide-line-soft">{q.data.data.map((a) => (
              <tr key={a.id} className="hover:bg-surface-hover">
                <td className="px-5 py-2.5"><span className="break-words font-semibold text-ink">{a.code} {a.name}</span><div className="text-xs text-ink-muted">{x.acquireds[a.acquired]}</div></td>
                <td className="px-3 py-2.5 break-words text-ink-secondary">{a.account_code} {a.account_name}</td>
                <td className="px-3 py-2.5 text-ink">{fmtDate(a.purchase_date)}</td>
                <td className="px-3 py-2.5 text-ink">{a.method.toUpperCase()} {a.rate}%</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-ink">{inr(a.cost)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-ink">{inr(a.depreciation_this_year)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-ink">{inr(a.accumulated_depreciation)}</td>
                <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-ink">{inr(a.book_value)}</td>
                <td className="px-5 py-2.5 text-right">{a.status === 'disposed'
                  ? <StatusChip tone="neutral">{x.disposed}{a.disposal ? ` ${fmtDate(a.disposal.date)} · ${x.gainLoss} ${inr(a.disposal.gain_loss)}` : ''}</StatusChip>
                  : canDispose ? <Button variant="secondary" onClick={() => setDisposing(a)}>{x.dispose}</Button> : <StatusChip tone="done">{x.activeAsset}</StatusChip>}</td>
              </tr>
            ))}</tbody>
            <tfoot><tr className="border-t-[1.5px] border-line-strong font-bold text-ink">
              <td className="px-5 py-2.5" colSpan={4}>{x.totals}</td>
              <td className="px-3 py-2.5 text-right tabular-nums">{inr(q.data.totals.cost)}</td><td className="px-3 py-2.5 text-right tabular-nums">{inr(q.data.totals.depreciation_this_year)}</td>
              <td className="px-3 py-2.5 text-right tabular-nums">{inr(q.data.totals.accumulated_depreciation)}</td><td className="px-3 py-2.5 text-right tabular-nums">{inr(q.data.totals.book_value)}</td><td />
            </tr></tfoot>
          </table></div>
        </Card>
      )}
      {adding && <AssetForm onClose={() => setAdding(false)} />}
      {running && <DepreciationSheet onClose={() => setRunning(false)} />}
      {disposing && <DisposeSheet asset={disposing} onClose={() => setDisposing(null)} />}
    </div>
  );
}

function AssetForm({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const accounts = useAccounts();
  const money = useMoneyAccounts();
  const suppliers = useSupplierOptions();
  const vouchers = useQuery({ queryKey: ['accounting', 'expenses', 'posted'], queryFn: () => api.get<{ data: Voucher[] }>('/accounting/expenses?status=posted').then((r) => r.data) });
  const [f, setF] = useState({
    name: '', account_id: '', purchase_date: todayIST(), cost: '', method: 'wdv' as 'slm' | 'wdv', rate: '', residual_value: '', acquired: 'posted' as Asset['acquired'],
    paid_from: 'bank' as 'bank' | 'cash' | 'payable', paid_account_id: '', supplier_id: '', journal_id: '', expense_id: '', opening_depreciation: '', notes: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (p: Partial<typeof f>) => setF((o) => ({ ...o, ...p }));
  const save = useMutation({
    mutationFn: () => api.post<{ warnings: string[] }>('/accounting/assets', {
      ...f, residual_value: f.residual_value || '0', paid_from: f.acquired === 'posted' ? f.paid_from : null,
      paid_account_id: f.acquired === 'posted' && f.paid_from !== 'payable' ? f.paid_account_id || null : null, supplier_id: f.acquired === 'posted' && f.paid_from === 'payable' ? f.supplier_id || null : null,
      journal_id: f.acquired === 'journal' ? f.journal_id || null : null, expense_id: f.acquired === 'expense' ? f.expense_id || null : null,
      opening_depreciation: f.acquired === 'opening' ? f.opening_depreciation || '0' : null, notes: f.notes || null,
    }),
    onSuccess: (r) => { void qc.invalidateQueries({ queryKey: ['accounting'] }); toast([x.assetSaved, ...r.warnings].join(' · ')); onClose(); },
    onError: (e) => { if (e instanceof ApiError && e.fields) setErrors(e.fields); },
  });
  const moneyList = (money.data ?? []).filter((a) => a.active && a.group === (f.paid_from === 'cash' ? 'cash' : 'bank'));
  return (
    <Sheet open onClose={onClose} title={x.newAsset} wide footer={<div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>{x.cancel}</Button><Button loading={save.isPending} onClick={() => save.mutate()}>{x.save}</Button></div>}>
      <div className="grid gap-3 sm:grid-cols-2">
        {save.isError && !(save.error instanceof ApiError && save.error.fields) && <div className="sm:col-span-2"><ErrorNote error={save.error} /></div>}
        <Input label={x.name} value={f.name} error={errors.name} onChange={(e) => set({ name: e.target.value })} />
        <AccountPicker label={x.category} value={f.account_id} onChange={(v) => set({ account_id: v })} accounts={(accounts.data?.data ?? []).filter((a) => a.group === 'fixed_asset')} error={errors.account_id} />
        <Input label={x.purchaseDate} type="date" value={f.purchase_date} error={errors.purchase_date} onChange={(e) => set({ purchase_date: e.target.value })} />
        <NumberInput label={x.cost} value={f.cost} error={errors.cost} onChange={(v) => set({ cost: v })} />
        <Select label={x.method} value={f.method} onChange={(e) => set({ method: e.target.value as 'slm' | 'wdv' })}>{Object.entries(x.methods).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <NumberInput label={x.rate} value={f.rate} error={errors.rate} onChange={(v) => set({ rate: v })} />
        <NumberInput label={x.residual} optional value={f.residual_value} error={errors.residual_value} onChange={(v) => set({ residual_value: v })} />
        <Select label={x.acquired} value={f.acquired} onChange={(e) => set({ acquired: e.target.value as Asset['acquired'] })}>{Object.entries(x.acquireds).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        {f.acquired === 'posted' && <Select label={x.assetPaidFrom} value={f.paid_from} error={errors.paid_from} onChange={(e) => set({ paid_from: e.target.value as typeof f.paid_from, paid_account_id: '' })}>{Object.entries(x.assetPaidFroms).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>}
        {f.acquired === 'posted' && f.paid_from !== 'payable' && <Select label={x.paidAccount} value={f.paid_account_id} error={errors.paid_account_id} onChange={(e) => set({ paid_account_id: e.target.value })}><option value="" />{moneyList.map((a) => <option key={a.id} value={a.id}>{a.code} {a.name}</option>)}</Select>}
        {f.acquired === 'posted' && f.paid_from === 'payable' && <SearchSelect label={x.supplier} value={f.supplier_id} onChange={(v) => set({ supplier_id: v })} options={suppliers.data ?? []} error={errors.supplier_id} />}
        {f.acquired === 'journal' && <Input label={x.journalId} value={f.journal_id} error={errors.journal_id} onChange={(e) => set({ journal_id: e.target.value.trim() })} />}
        {f.acquired === 'expense' && <SearchSelect label={x.expenseVoucher} value={f.expense_id} onChange={(v) => set({ expense_id: v })} error={errors.expense_id}
          options={(vouchers.data ?? []).map((v) => ({ value: v.id, label: `${v.no} · ${inr(v.taxable_amount)}`, sub: `${v.account_name}${v.supplier ? ` · ${v.supplier.name}` : ''}` }))} />}
        {f.acquired === 'opening' && <NumberInput label={x.openingDep} value={f.opening_depreciation} error={errors.opening_depreciation} onChange={(v) => set({ opening_depreciation: v })} />}
        <Input label={x.notes} optional value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
      </div>
    </Sheet>
  );
}

function DepreciationSheet({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [month, setMonth] = useState(todayIST().slice(0, 7));
  const q = useQuery({ queryKey: ['accounting', 'assets', 'depreciation', month], queryFn: () => api.get<DepRun>(`/accounting/assets/depreciation${qs({ month })}`), enabled: /^\d{4}-\d{2}$/.test(month) });
  const run = useMutation({
    mutationFn: () => api.post<DepRun>('/accounting/assets/depreciation', { month }),
    onSuccess: (r) => { void qc.invalidateQueries({ queryKey: ['accounting'] }); toast(x.runDone(r.posted_now ?? 0)); },
  });
  const canRun = hasRoute('POST', '/accounting/assets/depreciation');
  return (
    <Sheet open onClose={onClose} title={x.depRun} wide footer={<div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>{x.cancel}</Button>{canRun && <Button loading={run.isPending} disabled={!q.data || q.data.data.every((r) => r.posted || r.amount === '0.00')} onClick={() => run.mutate()}>{x.runNow}</Button>}</div>}>
      <div className="space-y-3">
        <Input wrapperClassName="max-w-xs" label={x.month} type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        {run.isError && <ErrorNote error={run.error} />}
        {run.data?.problems?.length ? <ErrorNote error={new Error(run.data.problems.join(' · '))} /> : null}
        {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} /> : (
          <>
            <p className="text-sm font-bold text-ink">{x.runPreview}: {inr(q.data.total)}{q.data.run ? ` · ${x.lastRun(q.data.run.run_by, dateTime(q.data.run.run_at))}` : ''}</p>
            {q.data.data.length === 0 ? <p className="text-sm text-ink-muted">{x.noRunRows}</p> : (
              <ul className="divide-y divide-line-soft rounded-lg border border-line">{q.data.data.map((r) => (
                <li key={r.asset_id} className="flex flex-wrap justify-between gap-2 p-3 text-sm">
                  <span className="min-w-0 break-words text-ink">{r.code} {r.name} <span className="text-ink-muted">{r.method.toUpperCase()} {r.rate}%</span></span>
                  <span className="tabular-nums text-ink">{inr(r.amount)} {r.posted && <StatusChip tone="done">{x.alreadyPosted}</StatusChip>}</span>
                </li>
              ))}</ul>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}

function DisposeSheet({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const accounts = useAccounts();
  const [f, setF] = useState({ date: todayIST(), proceeds: '', account_id: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: () => api.post<Asset>(`/accounting/assets/${asset.id}/dispose`, { date: f.date, proceeds: f.proceeds || '0', account_id: f.account_id || null }),
    onSuccess: (a) => { void qc.invalidateQueries({ queryKey: ['accounting'] }); toast(`${x.disposed} · ${x.gainLoss} ${inr(a.disposal?.gain_loss ?? '0')}`); onClose(); },
    onError: (e) => { if (e instanceof ApiError && e.fields) setErrors(e.fields); },
  });
  const targets = (accounts.data?.data ?? []).filter((a) => a.type === 'asset' && ['bank', 'cash', 'receivable', 'other_current_asset'].includes(a.group));
  return (
    <Sheet open onClose={onClose} title={`${x.disposeTitle}: ${asset.code} ${asset.name}`} footer={<div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>{x.cancel}</Button><Button variant="danger" loading={save.isPending} onClick={() => save.mutate()}>{x.dispose}</Button></div>}>
      <div className="space-y-3">
        <p className="text-sm text-ink-secondary">{x.disposeHint}</p>
        {save.isError && !(save.error instanceof ApiError && save.error.fields) && <ErrorNote error={save.error} />}
        <Input label={x.date} type="date" value={f.date} error={errors.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        <NumberInput label={x.proceeds} value={f.proceeds} error={errors.proceeds} onChange={(v) => setF({ ...f, proceeds: v })} />
        {Number(f.proceeds || 0) > 0 && <AccountPicker label={x.proceedsTo} value={f.account_id} onChange={(v) => setF({ ...f, account_id: v })} accounts={targets} error={errors.account_id} />}
        <p className="text-xs text-ink-muted"><Link to={`/accounting/ledger/${asset.account_id}`} className="text-paprika hover:underline">{asset.account_code} {asset.account_name}</Link></p>
      </div>
    </Sheet>
  );
}
