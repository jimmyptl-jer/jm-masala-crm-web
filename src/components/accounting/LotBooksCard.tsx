/**
 * The lot page's "In the books" card (books part C, 23 Dec 2026): the lot's supplier, the purchase bill that carries it and its journals,
 * with "Link supplier" while no bill has taken the lot over. Shown only when the role may call GET /accounting/lots/:id/books (admin,
 * accounts, auditor); the warehouse never sees it. API: GET /accounting/lots/:id/books, PUT /accounting/lots/:id/supplier.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { SearchSelect } from '@/components/SearchSelect';
import { Button, Card, Sheet, errorMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { inr } from '@/lib/accounting';
import { date } from '@/lib/format';
import { useSuppliers, type LotBooks } from '@/lib/purchases';
import { canKeepBooks } from '@/lib/roles';
import type { Role } from '@/lib/types';
import { pur } from '@/strings/purchases';

const s = pur.lotBooks;

export function LotBooksCard({ lotId, role }: { lotId: string; role: Role | null | undefined }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [linking, setLinking] = useState(false);
  const q = useQuery({ queryKey: ['accounting', 'lot-books', lotId], queryFn: () => api.get<LotBooks>(`/accounting/lots/${lotId}/books`) });
  if (!q.data) return null;
  const b = q.data;
  const row = (k: string, v: React.ReactNode) => <div className="flex justify-between gap-3 border-t border-line-soft py-2 first:border-t-0"><dt className="text-ink-muted">{k}</dt><dd className="text-right text-ink">{v}</dd></div>;
  return (
    <Card className="p-4 md:px-5 md:py-[18px]">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-ink">{s.title}</h2>
        {canKeepBooks(role) && !b.bill && <Button variant="secondary" className="min-h-10 text-xs" onClick={() => setLinking(true)}>{s.link}</Button>}
      </div>
      <dl className="mt-2 text-sm">
        {row(s.supplier, b.supplier ? <Link to={`/accounting/suppliers/${b.supplier.id}`} className="font-semibold text-paprika hover:underline">{b.supplier.name}</Link> : <span className="text-warning-ink">{s.none}</span>)}
        {row(s.bill, b.bill ? <Link to={`/accounting/purchase-bills/${b.bill.id}`} className="font-semibold text-paprika hover:underline">{b.bill.bill_no}</Link> : '—')}
      </dl>
      {b.journals.length > 0 && (
        <>
          <h3 className="mt-3 text-sm font-bold text-ink">{s.journals}</h3>
          <ul className="mt-1 divide-y divide-line-soft text-sm">{b.journals.map((j) => (
            <li key={j.id} className="flex flex-wrap items-center gap-2 py-2">
              <Link to={`/accounting/journals/${j.id}`} className="font-semibold text-paprika hover:underline">{j.no}</Link>
              <span className="text-ink-muted">{date(j.date)}</span>
              {j.reversed && <span className="text-xs text-ink-muted">({s.reversed})</span>}
              <span className="ml-auto tabular-nums">{inr(j.total)}</span>
            </li>
          ))}</ul>
        </>
      )}
      <p className="mt-2 text-xs text-ink-muted">{s.note}</p>
      {linking && <LinkSheet lotId={lotId} lotNo={b.lot_no} current={b.supplier?.id ?? ''} onClose={() => setLinking(false)}
        onSaved={() => { setLinking(false); void qc.invalidateQueries({ queryKey: ['accounting'] }); void qc.invalidateQueries({ queryKey: ['lots'] }); toast(pur.valuation.supplierSaved); }} />}
    </Card>
  );
}

function LinkSheet({ lotId, lotNo, current, onClose, onSaved }: { lotId: string; lotNo: string; current: string; onClose: () => void; onSaved: () => void }) {
  const suppliers = useSuppliers('active');
  const [sid, setSid] = useState(current);
  const save = useMutation({ mutationFn: () => api.put(`/accounting/lots/${lotId}/supplier`, { supplier_id: sid || null }), onSuccess: onSaved });
  return (
    <Sheet open onClose={onClose} title={pur.valuation.supplierTitle(lotNo)} footer={<Button className="w-full" loading={save.isPending} onClick={() => save.mutate()}>{pur.common.save}</Button>}>
      <div className="space-y-3">
        <SearchSelect label={pur.common.supplier} value={sid} onChange={setSid} placeholder={pur.common.chooseSupplier} options={(suppliers.data?.data ?? []).map((x) => ({ value: x.id, label: x.name, sub: x.gstin ?? '' }))} />
        {save.isError && <p role="alert" className="text-sm text-danger-ink">{errorMessage(save.error)}</p>}
      </div>
    </Sheet>
  );
}
