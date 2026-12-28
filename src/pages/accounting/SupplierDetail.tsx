/**
 * Supplier page (route `/accounting/suppliers/:id`; admin, accounts, auditor): details (edit for admin and accounts), the open bills and
 * lots with what is still owed, and the supplier ledger (posted lines on 2000 Payable and 1400 Advances to Suppliers, opening and running
 * balance) for a date range. The id `supplier_unassigned` shows the ledger of lots with no supplier linked. API: GET /accounting/suppliers/:id,
 * GET /accounting/suppliers/:id/ledger?from&to.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { FilterBar } from '@/components/accounting/foundation';
import { Button, Card, EmptyState, ErrorNote, Input, PageHeader, Spinner, useToast } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { inr, inrCell } from '@/lib/accounting';
import { date as fmtDate } from '@/lib/format';
import type { SupplierDetail as Detail, SupplierLedger } from '@/lib/purchases';
import { canKeepBooks } from '@/lib/roles';
import { pur } from '@/strings/purchases';
import { DeleteForGood } from '@/components/record/DeleteForGood';
import { SupplierSheet } from './Suppliers';

const s = pur.suppliers;
const th = 'px-3 py-2.5';
const num = 'px-3 py-2.5 text-right tabular-nums';

export default function SupplierDetail() {
  const { id = '' } = useParams();
  const { role } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [range, setRange] = useState({ from: '', to: '' });
  const [edit, setEdit] = useState(false);
  const unassigned = id === 'supplier_unassigned';
  const sup = useQuery({ queryKey: ['accounting', 'suppliers', id], queryFn: () => api.get<Detail>(`/accounting/suppliers/${id}`), enabled: !unassigned });
  const led = useQuery({ queryKey: ['accounting', 'suppliers', id, 'ledger', range], queryFn: () => api.get<SupplierLedger>(`/accounting/suppliers/${id}/ledger${qs(range)}`) });
  const write = canKeepBooks(role) && !unassigned;
  if (!unassigned && sup.isPending) return <Spinner />;
  if (!unassigned && sup.isError) return <ErrorNote error={sup.error} onRetry={() => void sup.refetch()} />;
  const x = sup.data;
  return (
    <div className="space-y-4 md:space-y-5">
      <Link to="/accounting/suppliers" className="inline-flex min-h-tap items-center text-sm font-semibold text-paprika hover:underline">{pur.common.back}</Link>
      <PageHeader title={x?.name ?? led.data?.supplier.name ?? ''} subtitle={x ? [x.gstin, x.state && `${x.state}${x.state_code ? ` (${x.state_code})` : ''}`, x.phone, x.tds_section && `TDS ${x.tds_section}`].filter(Boolean).join(' · ') : undefined}
        actions={write ? <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setEdit(true)}>{s.edit}</Button>
          <Link to={`/accounting/purchase-bills/new?supplier_id=${id}`} className="tap inline-flex h-11 items-center rounded-lg border border-paprika bg-surface px-4 text-sm font-bold text-paprika hover:bg-paprika-50">{s.newBill}</Link>
          {x && <DeleteForGood kind="supplier" id={x.id} label={x.name} />}
          <Link to={`/accounting/supplier-payments?new=1&supplier_id=${id}`} className="tap inline-flex h-11 items-center rounded-lg bg-paprika px-4 text-sm font-bold text-white hover:bg-paprika-700">{s.newPayment}</Link>
        </div> : undefined} />
      {x && (
        <Card className="overflow-hidden">
          <h2 className="px-4 pt-4 text-base font-bold text-ink md:px-5">{s.openItems}</h2>
          {x.open_items.length === 0 ? <p className="px-4 pb-4 pt-2 text-sm text-ink-muted md:px-5">{s.noOpen}</p> : (
            <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[720px]">
              <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted">
                <th className={`${th} md:pl-5`}>{s.colItem}</th><th className={th}>{s.colDue}</th><th className={num}>{s.colAmount}</th><th className={num}>{s.colDebitNotes}</th><th className={num}>{s.colPaid}</th><th className={`${num} md:pr-5`}>{s.colOpen}</th>
              </tr></thead>
              <tbody className="divide-y divide-line-soft">{x.open_items.map((i) => (
                <tr key={`${i.kind}-${i.id}`} className="hover:bg-surface-hover">
                  <td className={`${th} md:pl-5`}>{i.kind === 'bill' ? <Link to={`/accounting/purchase-bills/${i.id}`} className="font-bold text-paprika hover:underline">{i.label}</Link> : <span className="font-semibold text-ink">{i.label}</span>}<div className="text-xs text-ink-muted">{fmtDate(i.date)}</div></td>
                  <td className={th}>{fmtDate(i.due_date)}</td>
                  <td className={num}>{inr(i.amount)}</td><td className={num}>{inrCell(i.debit_notes)}</td><td className={num}>{inrCell(i.paid)}</td>
                  <td className={`${num} font-bold md:pr-5`}>{inr(i.outstanding)}</td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </Card>
      )}
      <h2 className="text-lg font-bold text-ink">{s.ledger}</h2>
      <FilterBar>
        <Input label={pur.common.from} type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
        <Input label={pur.common.to} type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
      </FilterBar>
      {led.isPending ? <Spinner /> : led.isError ? <ErrorNote error={led.error} onRetry={() => void led.refetch()} /> : (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap justify-between gap-2 px-4 pt-4 text-sm md:px-5"><span className="text-ink-muted">{s.opening}: <b className="tabular-nums text-ink">{inr(led.data.opening)}</b></span><span className="text-ink-muted">{s.closing}: <b className="tabular-nums text-ink">{inr(led.data.closing)}</b></span></div>
          {led.data.rows.length === 0 ? <div className="p-4"><EmptyState title={s.noLines} /></div> : (
            <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[820px]">
              <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted">
                <th className={`${th} md:pl-5`}>{s.colDate}</th><th className={th}>{s.colJournal}</th><th className={th}>{s.colNarration}</th><th className={num}>{s.colDebit}</th><th className={num}>{s.colCredit}</th><th className={`${num} md:pr-5`}>{s.colBalance}</th>
              </tr></thead>
              <tbody className="divide-y divide-line-soft">{led.data.rows.map((r, i) => (
                <tr key={`${r.journal_id}-${i}`} className="hover:bg-surface-hover">
                  <td className={`${th} md:pl-5`}>{fmtDate(r.date)}</td>
                  <td className={th}><Link to={`/accounting/journals/${r.journal_id}`} className="font-semibold text-paprika hover:underline">{r.no}</Link></td>
                  <td className={`${th} break-words text-ink-secondary`}>{r.narration}<div className="text-xs text-ink-muted">{r.account}</div></td>
                  <td className={num}>{inrCell(r.debit)}</td><td className={num}>{inrCell(r.credit)}</td><td className={`${num} font-semibold md:pr-5`}>{inr(r.balance)}</td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
          <p className="px-4 pb-4 text-xs text-ink-muted md:px-5">{s.balanceNote}</p>
        </Card>
      )}
      {edit && x && <SupplierSheet supplier={x} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); void qc.invalidateQueries({ queryKey: ['accounting', 'suppliers'] }); toast(pur.common.saved); }} />}
    </div>
  );
}
