/**
 * Purchase bills (route `/accounting/purchase-bills`; admin, accounts, auditor): every supplier bill, newest first, filtered by supplier,
 * status, dates or text (bill no., supplier, lot no.). A row opens the bill. Admin and accounts add one. API: GET /accounting/purchase-bills.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { FilterBar } from '@/components/accounting/foundation';
import { Card, EmptyState, ErrorNote, Input, PageHeader, Select, Spinner, StatusChip } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { inr } from '@/lib/accounting';
import { date as fmtDate } from '@/lib/format';
import { useSuppliers, type BillRow } from '@/lib/purchases';
import { canKeepBooks } from '@/lib/roles';
import { pur } from '@/strings/purchases';

const b = pur.bills;
const th = 'px-3 py-2.5';
const num = 'px-3 py-2.5 text-right tabular-nums';

export default function PurchaseBills() {
  const { role } = useAuth();
  const [f, setF] = useState({ supplier_id: '', status: '', from: '', to: '', q: '' });
  const suppliers = useSuppliers('all');
  const list = useQuery({ queryKey: ['accounting', 'purchase-bills', f], queryFn: () => api.get<{ data: BillRow[] }>(`/accounting/purchase-bills${qs(f)}`) });
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={b.title} subtitle={b.subtitle} action={canKeepBooks(role) ? <Link to="/accounting/purchase-bills/new" className="tap inline-flex h-11 items-center rounded-lg bg-paprika px-4 text-sm font-bold text-white hover:bg-paprika-700">{b.add}</Link> : undefined} />
      <FilterBar>
        <Select label={pur.common.supplier} value={f.supplier_id} onChange={(e) => setF({ ...f, supplier_id: e.target.value })}>
          <option value="">{pur.common.all}</option>
          {(suppliers.data?.data ?? []).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </Select>
        <Select label={b.filterStatus} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
          <option value="">{pur.common.all}</option><option value="draft">{b.draft}</option><option value="posted">{b.posted}</option>
        </Select>
        <Input label={pur.common.from} type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />
        <Input label={pur.common.to} type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
        <Input label={pur.common.search} value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
      </FilterBar>
      {list.isPending ? <Spinner /> : list.isError ? <ErrorNote error={list.error} onRetry={() => void list.refetch()} /> : list.data.data.length === 0 ? <EmptyState title={b.empty} /> : (
        <Card className="overflow-hidden">
          <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[860px]">
            <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted">
              <th className={`${th} md:pl-5`}>{b.colBill}</th><th className={th}>{b.colSupplier}</th><th className={th}>{b.colDate}</th><th className={th}>{b.colLots}</th><th className={num}>{b.colTaxable}</th><th className={num}>{b.colGst}</th><th className={num}>{b.colTotal}</th><th className={`${th} md:pr-5`}>{b.colStatus}</th>
            </tr></thead>
            <tbody className="divide-y divide-line-soft">{list.data.data.map((r) => (
              <tr key={r.id} className="hover:bg-surface-hover">
                <td className={`${th} md:pl-5`}><Link to={`/accounting/purchase-bills/${r.id}`} className="break-words font-bold text-paprika hover:underline">{r.bill_no}</Link></td>
                <td className={th}><Link to={`/accounting/suppliers/${r.supplier.id}`} className="text-ink hover:underline">{r.supplier.name}</Link></td>
                <td className={th}>{fmtDate(r.bill_date)}{r.due_date && <div className="text-xs text-ink-muted">{b.dueDate}: {fmtDate(r.due_date)}</div>}</td>
                <td className={`${th} text-ink-secondary`}>{r.lots.join(', ') || '—'}</td>
                <td className={num}>{inr(r.taxable)}</td><td className={num}>{inr(r.gst)}</td><td className={`${num} font-semibold`}>{inr(r.total)}</td>
                <td className={`${th} md:pr-5`}><StatusChip tone={r.status === 'posted' ? 'done' : 'waiting'}>{r.status === 'posted' ? b.posted : b.draft}</StatusChip></td>
              </tr>
            ))}</tbody>
          </table></div>
        </Card>
      )}
    </div>
  );
}
