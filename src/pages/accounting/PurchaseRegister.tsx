/**
 * Purchase register (route `/accounting/purchase-register`; admin, accounts, auditor). Two tabs: the register (posted purchase bills by
 * bill date with taxable, CGST, SGST, IGST, total and claimable ITC; debit notes to suppliers as minus rows; totals) for a date range, and
 * the purchase price history (every lot's purchase rate, the bill's when billed; per product the average, lowest, highest and last rate).
 * API: GET /accounting/purchase-register?from&to, GET /accounting/purchase-price-history?product_id.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FilterBar } from '@/components/accounting/foundation';
import { Card, EmptyState, ErrorNote, Input, PageHeader, Segmented, Select, Spinner } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { inr } from '@/lib/accounting';
import { date as fmtDate, todayIST } from '@/lib/format';
import { useProducts } from '@/lib/hooks';
import { pur } from '@/strings/purchases';

const s = pur.register;
const th = 'px-3 py-2.5';
const num = 'px-3 py-2.5 text-right tabular-nums';
type Money = 'taxable' | 'cgst' | 'sgst' | 'igst' | 'total' | 'itc';
interface Register { rows: ({ kind: 'bill' | 'debit_note'; id: string; date: string; no: string; supplier_id: string; supplier: string; gstin: string | null } & Record<Money, string>)[]; totals: Record<Money | 'round_off', string> }
interface Prices {
  rows: { lot_id: string; lot_no: string; date: string; product: string; kg: string; rate: string; supplier: string | null; seller: string | null; bill_no: string | null }[];
  products: { product_id: string; product: string; kg: string; avg_rate: string | null; min_rate: string; max_rate: string; last_rate: string; last_date: string }[];
}
const COLS: [Money, string][] = [['taxable', s.colTaxable], ['cgst', s.colCgst], ['sgst', s.colSgst], ['igst', s.colIgst], ['total', s.colTotal], ['itc', s.colItc]];

export default function PurchaseRegister() {
  const [tab, setTab] = useState<'register' | 'prices'>('register');
  const today = todayIST();
  const [range, setRange] = useState({ from: `${today.slice(0, 7)}-01`, to: today });
  const [product, setProduct] = useState('');
  const products = useProducts();
  const reg = useQuery({ queryKey: ['accounting', 'purchase-register', range], queryFn: () => api.get<Register>(`/accounting/purchase-register${qs(range)}`), enabled: tab === 'register' && !!range.from && !!range.to });
  const prices = useQuery({ queryKey: ['accounting', 'price-history', product], queryFn: () => api.get<Prices>(`/accounting/purchase-price-history${qs({ product_id: product })}`), enabled: tab === 'prices' });
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={s.title} subtitle={s.subtitle} />
      <Segmented value={tab} onChange={setTab} options={[{ value: 'register', label: s.tabRegister }, { value: 'prices', label: s.tabPrices }]} />
      {tab === 'register' ? (
        <>
          <FilterBar>
            <Input label={pur.common.from} type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
            <Input label={pur.common.to} type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
          </FilterBar>
          {reg.isPending ? <Spinner /> : reg.isError ? <ErrorNote error={reg.error} onRetry={() => void reg.refetch()} /> : reg.data.rows.length === 0 ? <EmptyState title={s.empty} /> : (
            <Card className="overflow-hidden">
              <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[1000px]">
                <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted">
                  <th className={`${th} md:pl-5`}>{s.colDate}</th><th className={th}>{s.colNo}</th><th className={th}>{s.colSupplier}</th><th className={th}>{s.colGstin}</th>{COLS.map(([k, l]) => <th key={k} className={num}>{l}</th>)}
                </tr></thead>
                <tbody className="divide-y divide-line-soft">{reg.data.rows.map((r) => (
                  <tr key={`${r.kind}-${r.id}`} className="hover:bg-surface-hover">
                    <td className={`${th} md:pl-5`}>{fmtDate(r.date)}</td>
                    <td className={th}>{r.kind === 'bill' ? <Link to={`/accounting/purchase-bills/${r.id}`} className="font-semibold text-paprika hover:underline">{r.no}</Link> : r.no}</td>
                    <td className={th}>{r.supplier}</td><td className={`${th} tabular-nums text-ink-secondary`}>{r.gstin ?? '—'}</td>
                    {COLS.map(([k]) => <td key={k} className={num}>{inr(r[k])}</td>)}
                  </tr>
                ))}</tbody>
                <tfoot><tr className="border-t-[1.5px] border-line-strong font-bold"><td className={`${th} md:pl-5`} colSpan={4}>{pur.common.total}</td>{COLS.map(([k]) => <td key={k} className={num}>{inr(reg.data.totals[k])}</td>)}</tr></tfoot>
              </table></div>
            </Card>
          )}
        </>
      ) : (
        <>
          <FilterBar>
            <Select label={s.product} value={product} onChange={(e) => setProduct(e.target.value)}>
              <option value="">{s.allProducts}</option>
              {(products.data ?? []).map((x) => <option key={x.id} value={x.id}>{x.name}{x.grade ? ` – ${x.grade}` : ''}</option>)}
            </Select>
          </FilterBar>
          {prices.isPending ? <Spinner /> : prices.isError ? <ErrorNote error={prices.error} onRetry={() => void prices.refetch()} /> : prices.data.rows.length === 0 ? <EmptyState title={s.noPrices} /> : (
            <>
              <Card className="overflow-hidden">
                <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[720px]">
                  <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted"><th className={`${th} md:pl-5`}>{s.product}</th><th className={num}>{s.colKg}</th><th className={num}>{s.avg}</th><th className={num}>{s.min}</th><th className={num}>{s.max}</th><th className={`${num} md:pr-5`}>{s.last}</th></tr></thead>
                  <tbody className="divide-y divide-line-soft">{prices.data.products.map((x) => (
                    <tr key={x.product_id}><td className={`${th} md:pl-5 font-semibold`}>{x.product}</td><td className={num}>{x.kg}</td><td className={num}>{inr(x.avg_rate)}</td><td className={num}>{inr(x.min_rate)}</td><td className={num}>{inr(x.max_rate)}</td><td className={`${num} md:pr-5`}>{inr(x.last_rate)}<div className="text-xs text-ink-muted">{fmtDate(x.last_date)}</div></td></tr>
                  ))}</tbody>
                </table></div>
              </Card>
              <Card className="overflow-hidden">
                <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[820px]">
                  <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted"><th className={`${th} md:pl-5`}>{s.colDate}</th><th className={th}>{s.colLot}</th><th className={th}>{s.product}</th><th className={th}>{s.colSupplier}</th><th className={th}>{s.colBill}</th><th className={num}>{s.colKg}</th><th className={`${num} md:pr-5`}>{s.colRate}</th></tr></thead>
                  <tbody className="divide-y divide-line-soft">{prices.data.rows.map((r) => (
                    <tr key={r.lot_id}><td className={`${th} md:pl-5`}>{fmtDate(r.date)}</td><td className={th}>{r.lot_no}</td><td className={th}>{r.product}</td><td className={th}>{r.supplier ?? r.seller ?? '—'}</td><td className={th}>{r.bill_no ?? '—'}</td><td className={num}>{r.kg}</td><td className={`${num} md:pr-5 font-semibold`}>{inr(r.rate)}</td></tr>
                  ))}</tbody>
                </table></div>
              </Card>
            </>
          )}
        </>
      )}
    </div>
  );
}
