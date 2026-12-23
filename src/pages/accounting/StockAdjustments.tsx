/**
 * Stock adjustments (route `/accounting/stock-adjustments`; admin, accounts, auditor): abnormal wastage, write-offs and physical count
 * differences with their reason, kg, the value posted to 5700 Stock Loss and the journal. Admin and accounts record one on a lot in stock
 * (free kg only; never below what is reserved). Purchase returns come from debit notes and show on the lot. API: GET/POST
 * /accounting/stock-adjustments, GET /accounting/inventory/valuation (the lots in stock to choose from).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useAuth } from '@/auth/AuthProvider';
import { SearchSelect } from '@/components/SearchSelect';
import { Button, Card, EmptyState, ErrorNote, Input, NumberInput, PageHeader, Select, Sheet, Spinner, Textarea, errorMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { inr } from '@/lib/accounting';
import { date as fmtDate, kgs, todayIST } from '@/lib/format';
import { fieldErrors, type StockAdjustment, type Valuation } from '@/lib/purchases';
import { canKeepBooks } from '@/lib/roles';
import { pur } from '@/strings/purchases';

const s = pur.adjustments;
const th = 'px-3 py-2.5';
const num = 'px-3 py-2.5 text-right tabular-nums';
const KINDS = ['abnormal_wastage', 'write_off', 'count_difference'] as const;

function AdjustmentSheet({ onClose, onSaved }: { onClose: () => void; onSaved: (x: { journal_no: string | null }) => void }) {
  const lots = useQuery({ queryKey: ['accounting', 'valuation', ''], queryFn: () => api.get<Valuation>('/accounting/inventory/valuation') });
  const [f, setF] = useState({ lot_id: '', date: todayIST(), kind: 'abnormal_wastage', kg: '', reason: '' });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({ mutationFn: () => api.post<{ journal_no: string | null }>('/accounting/stock-adjustments', { ...f, reason: f.reason.trim() }), onSuccess: onSaved, onError: (e) => { setError(errorMessage(e)); setErrs(fieldErrors(e)); } });
  return (
    <Sheet open onClose={onClose} title={s.add} footer={<Button className="w-full" loading={save.isPending} onClick={() => { setError(null); setErrs({}); save.mutate(); }}>{pur.common.save}</Button>}>
      <div className="space-y-3">
        <SearchSelect label={s.lot} value={f.lot_id} error={errs.lot_id} placeholder={s.chooseLot} onChange={(v) => setF({ ...f, lot_id: v })}
          options={(lots.data?.rows ?? []).map((l) => ({ value: l.lot_id, label: `${l.lot_no} · ${l.product}`, sub: kgs(l.stock_kg) }))} />
        <div className="grid grid-cols-2 gap-2">
          <Input label={pur.common.date} type="date" max={todayIST()} value={f.date} error={errs.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
          <NumberInput label={s.kg} decimals={3} value={f.kg} error={errs.kg} onChange={(v) => setF({ ...f, kg: v })} />
        </div>
        <Select label={s.kind} value={f.kind} error={errs.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{KINDS.map((k) => <option key={k} value={k}>{s.kinds[k]}</option>)}</Select>
        <Textarea label={s.reason} rows={2} value={f.reason} error={errs.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
        <p className="text-xs text-ink-muted">{s.hint}</p>
        {error && <p role="alert" className="text-sm text-danger-ink">{error}</p>}
      </div>
    </Sheet>
  );
}

export default function StockAdjustments() {
  const { role } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const q = useQuery({ queryKey: ['accounting', 'stock-adjustments'], queryFn: () => api.get<{ data: StockAdjustment[] }>('/accounting/stock-adjustments') });
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={s.title} subtitle={s.subtitle} action={canKeepBooks(role) ? <Button onClick={() => setAdding(true)}>{s.add}</Button> : undefined} />
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : q.data.data.length === 0 ? <EmptyState title={s.empty} /> : (
        <Card className="overflow-hidden">
          <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[860px]">
            <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted">
              <th className={`${th} md:pl-5`}>{s.colDate}</th><th className={th}>{s.colLot}</th><th className={th}>{s.colKind}</th><th className={num}>{s.colKg}</th><th className={th}>{s.colReason}</th><th className={num}>{s.colValue}</th><th className={`${th} md:pr-5`}>{s.colBy}</th>
            </tr></thead>
            <tbody className="divide-y divide-line-soft">{q.data.data.map((a) => (
              <tr key={a.id} className="hover:bg-surface-hover">
                <td className={`${th} md:pl-5`}>{fmtDate(a.date)}</td>
                <td className={th}><span className="font-semibold text-ink">{a.lot_no}</span><div className="text-xs text-ink-muted">{a.product}</div></td>
                <td className={th}>{s.kinds[a.kind] ?? a.kind_label}</td>
                <td className={num}>{kgs(a.kg)}</td>
                <td className={`${th} break-words text-ink-secondary`}>{a.reason}</td>
                <td className={num}>{a.kind === 'purchase_return' ? '—' : a.value ? <>{inr(a.value)}<div className="text-xs text-ink-muted">{a.journal_no}</div></> : <span className="text-xs text-ink-muted">{s.notPosted}</span>}</td>
                <td className={`${th} md:pr-5 text-ink-secondary`}>{a.by_name}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </Card>
      )}
      {adding && <AdjustmentSheet onClose={() => setAdding(false)} onSaved={(x) => { setAdding(false); void qc.invalidateQueries({ queryKey: ['accounting'] }); toast(x.journal_no ? `${s.recorded} · ${x.journal_no}` : s.recorded); }} />}
    </div>
  );
}
