/**
 * Inventory valuation (route `/accounting/inventory`; admin, accounts, auditor): stock of every lot at its cost per kg after cleaning, as
 * of a date; per product; the total beside the 1200 Inventory balance in the books and the difference. Admin and accounts link a lot to
 * its supplier here (the lot page is for the stock roles). API: GET /accounting/inventory/valuation?date, PUT /accounting/lots/:id/supplier.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { FilterBar } from '@/components/accounting/foundation';
import { SearchSelect } from '@/components/SearchSelect';
import { Button, Card, EmptyState, ErrorNote, Input, PageHeader, Sheet, Spinner, StatGrid, StatTile, errorMessage, useToast } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { inr } from '@/lib/accounting';
import { date as fmtDate, kgs } from '@/lib/format';
import { useSuppliers, type Valuation } from '@/lib/purchases';
import { canKeepBooks } from '@/lib/roles';
import { pur } from '@/strings/purchases';

const s = pur.valuation;
const th = 'px-3 py-2.5';
const num = 'px-3 py-2.5 text-right tabular-nums';

function LinkSupplierSheet({ lot, onClose, onSaved }: { lot: { lot_id: string; lot_no: string; supplier_id: string | null }; onClose: () => void; onSaved: () => void }) {
  const suppliers = useSuppliers('active');
  const [sid, setSid] = useState(lot.supplier_id ?? '');
  const save = useMutation({ mutationFn: () => api.put(`/accounting/lots/${lot.lot_id}/supplier`, { supplier_id: sid || null }), onSuccess: onSaved });
  return (
    <Sheet open onClose={onClose} title={s.supplierTitle(lot.lot_no)} footer={<Button className="w-full" loading={save.isPending} onClick={() => save.mutate()}>{pur.common.save}</Button>}>
      <div className="space-y-3">
        <SearchSelect label={pur.common.supplier} value={sid} onChange={setSid} placeholder={pur.common.chooseSupplier} options={(suppliers.data?.data ?? []).map((x) => ({ value: x.id, label: x.name, sub: x.gstin ?? '' }))} />
        {save.isError && <p role="alert" className="text-sm text-danger-ink">{errorMessage(save.error)}</p>}
      </div>
    </Sheet>
  );
}

export default function InventoryValuation() {
  const { role } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [date, setDate] = useState('');
  const [linking, setLinking] = useState<Valuation['rows'][number] | null>(null);
  const q = useQuery({ queryKey: ['accounting', 'valuation', date], queryFn: () => api.get<Valuation>(`/accounting/inventory/valuation${qs({ date })}`) });
  const write = canKeepBooks(role);
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={s.title} subtitle={s.subtitle} />
      <FilterBar><Input label={s.asOf} type="date" value={date || q.data?.date || ''} onChange={(e) => setDate(e.target.value)} /></FilterBar>
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : (
        <>
          <StatGrid long className="md:grid-cols-4">
            <StatTile label={s.kg} value={kgs(q.data.total_kg)} />
            <StatTile label={s.total} value={inr(q.data.total)} tone="paprika" />
            <StatTile label={s.ledger} value={inr(q.data.ledger_balance)} />
            <StatTile label={s.difference} value={inr(q.data.difference)} tone={q.data.difference && q.data.difference !== '0.00' ? 'danger' : 'default'} />
          </StatGrid>
          {q.data.lots_without_cost > 0 && <p className="text-sm text-warning-ink">{s.withoutCost(q.data.lots_without_cost)}</p>}
          {q.data.rows.length === 0 ? <EmptyState title={s.empty} /> : (
            <>
              <h2 className="text-lg font-bold text-ink">{s.byProduct}</h2>
              <Card className="overflow-hidden">
                <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[560px]">
                  <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted"><th className={`${th} md:pl-5`}>{s.colProduct}</th><th className={num}>{s.colLots}</th><th className={num}>{s.colKg}</th><th className={`${num} md:pr-5`}>{s.colValue}</th></tr></thead>
                  <tbody className="divide-y divide-line-soft">{q.data.products.map((p) => (
                    <tr key={p.product_id}><td className={`${th} md:pl-5 font-semibold`}>{p.product}</td><td className={num}>{p.lots}</td><td className={num}>{kgs(p.stock_kg)}</td><td className={`${num} md:pr-5 font-semibold`}>{inr(p.value)}{p.without_cost > 0 && <div className="text-xs text-warning-ink">{s.withoutCost(p.without_cost)}</div>}</td></tr>
                  ))}</tbody>
                </table></div>
              </Card>
              <h2 className="text-lg font-bold text-ink">{s.byLot}</h2>
              <Card className="overflow-hidden">
                <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[900px]">
                  <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted">
                    <th className={`${th} md:pl-5`}>{s.colLot}</th><th className={th}>{s.colProduct}</th><th className={th}>{s.colSupplier}</th><th className={th}>{s.colBill}</th><th className={num}>{s.colKg}</th><th className={num}>{s.colCpk}</th><th className={num}>{s.colValue}</th><th className={`${th} md:pr-5`} />
                  </tr></thead>
                  <tbody className="divide-y divide-line-soft">{q.data.rows.map((r) => (
                    <tr key={r.lot_id} className="hover:bg-surface-hover">
                      <td className={`${th} md:pl-5`}><span className="font-semibold text-ink">{r.lot_no}</span><div className="text-xs text-ink-muted">{fmtDate(r.bought_on)}</div></td>
                      <td className={th}>{r.product}</td>
                      <td className={th}>{r.supplier_id ? <Link to={`/accounting/suppliers/${r.supplier_id}`} className="text-paprika hover:underline">{r.supplier}</Link> : <span className="text-ink-muted">{r.seller ? s.seller(r.seller) : '—'}</span>}</td>
                      <td className={th}>{r.bill ? <Link to={`/accounting/purchase-bills/${r.bill.id}`} className="text-paprika hover:underline">{r.bill.bill_no}</Link> : '—'}</td>
                      <td className={num}>{kgs(r.stock_kg)}</td><td className={num}>{r.cost_per_kg ? inr(r.cost_per_kg) : <span className="text-warning-ink">{s.noCost}</span>}</td><td className={`${num} font-semibold`}>{inr(r.value)}</td>
                      <td className={`${th} md:pr-5`}>{write && !r.bill && <Button variant="ghost" className="min-h-10 text-xs" onClick={() => setLinking(r)}>{s.setSupplier}</Button>}</td>
                    </tr>
                  ))}</tbody>
                </table></div>
              </Card>
            </>
          )}
        </>
      )}
      {linking && <LinkSupplierSheet lot={linking} onClose={() => setLinking(null)} onSaved={() => { setLinking(null); void qc.invalidateQueries({ queryKey: ['accounting'] }); toast(s.supplierSaved); }} />}
    </div>
  );
}
