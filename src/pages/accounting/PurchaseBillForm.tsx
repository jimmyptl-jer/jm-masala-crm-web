/**
 * Purchase bill form (routes `/accounting/purchase-bills/new` and `/accounting/purchase-bills/:id/edit`; admin and accounts). The supplier's
 * invoice: supplier, bill no., dates, and lines (a lot, an expense account or packing material; HSN, qty, unit, rate, GST %, input credit
 * yes/no). Totals, CGST/SGST or IGST come from the API (POST /accounting/purchase-bills/calculate, worked out again on every change after a
 * pause); nothing is calculated here. Saves a draft (POST / PUT /accounting/purchase-bills); posting is on the bill page.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { SearchSelect } from '@/components/SearchSelect';
import { Button, Card, ErrorNote, Input, NumberInput, PageHeader, Select, Spinner, Textarea, errorMessage } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { inr } from '@/lib/accounting';
import { todayIST } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { fieldErrors, useExpenseAccounts, useSuppliers, type BillCalc, type BillLineKind, type PurchaseBill } from '@/lib/purchases';
import { pur } from '@/strings/purchases';

const b = pur.bills;
interface LineForm { kind: BillLineKind; lot_id: string; account_id: string; description: string; hsn: string; qty: string; unit: string; rate: string; gst_rate: string; itc: boolean }
interface BillLot { id: string; lot_no: string; product: string; bought_on: string; bought_kg: string; cost_rate: string | null; seller: string | null; supplier_id: string | null }
const blank = (): LineForm => ({ kind: 'lot', lot_id: '', account_id: '', description: '', hsn: '', qty: '', unit: 'kg', rate: '', gst_rate: '5', itc: true });
const trimZeros = (v: string) => (v.includes('.') ? v.replace(/\.?0+$/, '') : v);

export default function PurchaseBillForm() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const existing = useQuery({ queryKey: ['accounting', 'purchase-bills', id], queryFn: () => api.get<PurchaseBill>(`/accounting/purchase-bills/${id}`), enabled: !!id });
  const suppliers = useSuppliers('active');
  const accounts = useExpenseAccounts();
  const lots = useQuery({ queryKey: ['accounting', 'bill-lots'], queryFn: () => api.get<{ data: BillLot[] }>('/accounting/purchase-bills/lots') });
  const [f, setF] = useState({ supplier_id: params.get('supplier_id') ?? '', bill_no: '', bill_date: todayIST(), due_date: '', round_off: '', notes: '' });
  const [lines, setLines] = useState<LineForm[]>([blank()]);
  const [loaded, setLoaded] = useState(!id);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const x = existing.data;
    if (!x || loaded) return;
    setF({ supplier_id: x.supplier.id, bill_no: x.bill_no, bill_date: x.bill_date, due_date: x.due_date ?? '', round_off: x.totals.round_off === '0.00' ? '' : x.totals.round_off, notes: x.notes ?? '' });
    setLines(x.lines.map((l) => ({ kind: l.kind, lot_id: l.lot?.id ?? '', account_id: l.kind === 'expense' ? l.account.id : '', description: l.description ?? '', hsn: l.hsn ?? '', qty: trimZeros(l.qty), unit: l.unit, rate: trimZeros(l.rate), gst_rate: trimZeros(l.gst_rate), itc: l.itc })));
    setLoaded(true);
  }, [existing.data, loaded]);

  const body = useMemo(() => ({
    supplier_id: f.supplier_id, bill_no: f.bill_no.trim(), bill_date: f.bill_date, due_date: f.due_date || null, round_off: f.round_off.trim() || null, notes: f.notes.trim() || null,
    lines: lines.map((l) => ({ kind: l.kind, lot_id: l.kind === 'lot' ? l.lot_id : null, account_id: l.kind === 'expense' ? l.account_id : null, description: l.description.trim() || null, hsn: l.hsn.trim() || null, qty: l.qty, unit: l.kind === 'lot' ? 'kg' : l.unit.trim() || 'pcs', rate: l.rate, gst_rate: l.gst_rate || '0', itc: l.itc })),
  }), [f, lines]);
  const debounced = useDebounced(body, 600);
  const ready = !!debounced.supplier_id && debounced.lines.every((l) => l.qty && l.rate && (l.kind !== 'lot' || l.lot_id) && (l.kind !== 'expense' || l.account_id));
  const calc = useQuery({
    queryKey: ['accounting', 'bill-calc', debounced, id], enabled: loaded && ready, retry: false,
    queryFn: () => api.post<BillCalc>(`/accounting/purchase-bills/calculate${qs({ bill_id: id })}`, { ...debounced, bill_no: debounced.bill_no || 'x' }),
  });

  const save = useMutation({
    mutationFn: () => (id ? api.put<PurchaseBill>(`/accounting/purchase-bills/${id}`, body) : api.post<PurchaseBill>('/accounting/purchase-bills', body)),
    onSuccess: (x) => { void qc.invalidateQueries({ queryKey: ['accounting', 'purchase-bills'] }); nav(`/accounting/purchase-bills/${x.id}`); },
    onError: (e) => { setError(errorMessage(e)); setErrs(fieldErrors(e)); },
  });

  if (id && (existing.isPending || !loaded)) return existing.isError ? <ErrorNote error={existing.error} onRetry={() => void existing.refetch()} /> : <Spinner />;
  const setLine = (i: number, patch: Partial<LineForm>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const lotOptions = (lots.data?.data ?? []).map((l) => ({ value: l.id, label: `${l.lot_no} · ${l.product}`, sub: `${l.bought_on} · ${trimZeros(l.bought_kg)} kg${l.cost_rate ? ` · ₹${l.cost_rate}/kg` : ''}${l.seller ? ` · ${l.seller}` : ''}` }));
  const accountOptions = (accounts.data?.data ?? []).map((a) => ({ value: a.id, label: `${a.code} ${a.name}` }));
  const c = calc.data;
  return (
    <div className="space-y-4 md:space-y-5">
      <Link to={id ? `/accounting/purchase-bills/${id}` : '/accounting/purchase-bills'} className="inline-flex min-h-tap items-center text-sm font-semibold text-paprika hover:underline">{pur.common.back}</Link>
      <PageHeader title={id ? b.editTitle : b.newTitle} subtitle={b.calcNote} />
      <Card className="space-y-3 p-4 md:p-5">
        <SearchSelect label={pur.common.supplier} value={f.supplier_id} onChange={(v) => setF({ ...f, supplier_id: v })} error={errs.supplier_id} placeholder={pur.common.chooseSupplier}
          options={(suppliers.data?.data ?? []).map((x) => ({ value: x.id, label: x.name, sub: [x.gstin ?? '', x.state_code ?? ''].filter(Boolean).join(' · ') }))} />
        <div className="grid gap-3 md:grid-cols-3">
          <Input label={b.billNo} value={f.bill_no} error={errs.bill_no} onChange={(e) => setF({ ...f, bill_no: e.target.value })} />
          <Input label={b.billDate} type="date" max={todayIST()} value={f.bill_date} error={errs.bill_date} onChange={(e) => setF({ ...f, bill_date: e.target.value })} />
          <Input label={b.dueDate} optional type="date" value={f.due_date} error={errs.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} />
        </div>
      </Card>

      <h2 className="text-lg font-bold text-ink">{b.lines}</h2>
      {lines.map((l, i) => {
        const k = `lines.${i}`;
        const lc = c?.lines[i];
        return (
          <Card key={i} className="space-y-3 p-4 md:p-5">
            <div className="flex flex-wrap items-end gap-3">
              <Select label={b.kind} value={l.kind} wrapperClassName="min-w-[12rem] flex-1 md:flex-none" onChange={(e) => setLine(i, { kind: e.target.value as BillLineKind, unit: e.target.value === 'lot' ? 'kg' : l.unit })}>
                {(['lot', 'expense', 'packing'] as const).map((x) => <option key={x} value={x}>{b.kinds[x]}</option>)}
              </Select>
              {lines.length > 1 && <Button variant="ghost" aria-label={b.removeLine} onClick={() => setLines(lines.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" aria-hidden />{b.removeLine}</Button>}
            </div>
            {l.kind === 'lot' && (
              <SearchSelect label={b.lot} value={l.lot_id} error={errs[`${k}.lot_id`]} placeholder={b.chooseLot} options={lotOptions}
                onChange={(v) => { const lot = lots.data?.data.find((x) => x.id === v); setLine(i, { lot_id: v, qty: lot ? trimZeros(lot.bought_kg) : l.qty, rate: l.rate || (lot?.cost_rate ? trimZeros(lot.cost_rate) : ''), description: lot?.product ?? l.description }); }} />
            )}
            {l.kind === 'lot' && <p className="text-xs text-ink-muted">{b.lotHint}</p>}
            {l.kind === 'expense' && <SearchSelect label={b.account} value={l.account_id} error={errs[`${k}.account_id`]} placeholder={b.chooseAccount} options={accountOptions} onChange={(v) => setLine(i, { account_id: v })} />}
            <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
              <Input label={b.description} optional value={l.description} error={errs[`${k}.description`]} onChange={(e) => setLine(i, { description: e.target.value })} />
              <Input label={b.hsn} optional inputMode="numeric" value={l.hsn} error={errs[`${k}.hsn`]} onChange={(e) => setLine(i, { hsn: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <NumberInput label={b.qty} decimals={3} value={l.qty} error={errs[`${k}.qty`]} onChange={(v) => setLine(i, { qty: v })} />
              <Input label={b.unit} value={l.kind === 'lot' ? 'kg' : l.unit} disabled={l.kind === 'lot'} error={errs[`${k}.unit`]} onChange={(e) => setLine(i, { unit: e.target.value })} />
              <NumberInput label={b.rate} value={l.rate} error={errs[`${k}.rate`]} onChange={(v) => setLine(i, { rate: v })} />
              <NumberInput label={b.gst} value={l.gst_rate} error={errs[`${k}.gst_rate`]} onChange={(v) => setLine(i, { gst_rate: v })} />
            </div>
            <label className="inline-flex min-h-10 items-center gap-2 text-sm text-ink-secondary"><input type="checkbox" className="h-4 w-4 accent-paprika" checked={l.itc} onChange={(e) => setLine(i, { itc: e.target.checked })} />{b.itc}</label>
            {!l.itc && <p className="text-xs text-ink-muted">{b.itcHint}</p>}
            {lc && <p className="text-sm text-ink-secondary">{b.taxable} <b className="tabular-nums text-ink">{inr(lc.taxable)}</b>{c?.interstate ? <> · {b.igst} <b className="tabular-nums">{inr(lc.igst)}</b></> : <> · {b.cgst} <b className="tabular-nums">{inr(lc.cgst)}</b> · {b.sgst} <b className="tabular-nums">{inr(lc.sgst)}</b></>} · {b.lineTotal} <b className="tabular-nums text-ink">{inr(lc.total)}</b></p>}
          </Card>
        );
      })}
      <Button variant="secondary" onClick={() => setLines([...lines, { ...blank(), kind: 'expense', unit: 'pcs', gst_rate: '18' }])}><Plus className="h-4 w-4" aria-hidden />{b.addLine}</Button>

      <Card className="space-y-3 p-4 md:p-5">
        <div className="grid gap-3 md:grid-cols-2">
          <Input label={b.roundOff} optional inputMode="decimal" value={f.round_off} error={errs.round_off} hint={b.roundOffHint} onChange={(e) => setF({ ...f, round_off: e.target.value })} />
          <Textarea label={b.notes} optional rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
        </div>
        {c && (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm md:grid-cols-6">
            <div><dt className="text-ink-muted">{b.taxable}</dt><dd className="tabular-nums font-semibold">{inr(c.totals.taxable)}</dd></div>
            {c.interstate ? <div><dt className="text-ink-muted">{b.igst}</dt><dd className="tabular-nums font-semibold">{inr(c.totals.igst)}</dd></div> : <>
              <div><dt className="text-ink-muted">{b.cgst}</dt><dd className="tabular-nums font-semibold">{inr(c.totals.cgst)}</dd></div>
              <div><dt className="text-ink-muted">{b.sgst}</dt><dd className="tabular-nums font-semibold">{inr(c.totals.sgst)}</dd></div></>}
            <div><dt className="text-ink-muted">{b.roundOff}</dt><dd className="tabular-nums">{c.totals.round_off}</dd></div>
            <div><dt className="text-ink-muted">{pur.common.total}</dt><dd className="text-base font-bold tabular-nums text-ink">{inr(c.totals.total)}</dd></div>
            <div className="col-span-2 text-xs text-ink-muted md:col-span-6">{c.interstate ? b.interstate : b.intrastate}</div>
          </dl>
        )}
        {calc.isError && ready && <p className="text-sm text-warning-ink">{errorMessage(calc.error)}{Object.values(fieldErrors(calc.error)).length ? `: ${Object.values(fieldErrors(calc.error)).join(' ')}` : ''}</p>}
        {error && <p role="alert" className="text-sm text-danger-ink">{error}</p>}
        <Button loading={save.isPending} onClick={() => { setError(null); setErrs({}); save.mutate(); }}>{b.saveDraft}</Button>
      </Card>
    </div>
  );
}
