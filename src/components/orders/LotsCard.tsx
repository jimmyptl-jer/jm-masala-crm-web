/**
 * Lots card of the order (Deal) page: the stock allocated to this order (reserved, or left with the truck) and a form to allocate kg from a
 * lot with free stock of one of the PI's grades. The API checks free stock and the PI quantity; nothing is calculated here.
 * API: GET /orders/:id/lots, POST /lots/:id/allocations, POST /lots/:id/allocations/:aid/release.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, ErrorNote, Input, Select, Spinner, errorMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { kgs } from '@/lib/format';
import type { OrderLots } from '@/lib/types';
import { t } from '@/strings';

const s = t.stock;

/** @param props.open — the order can still take allocations (PI issued, confirmed or in progress). */
export function LotsCard({ orderId, open }: { orderId: string; open: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['orders', orderId, 'lots'], queryFn: () => api.get<OrderLots>(`/orders/${orderId}/lots`) });
  const [lot, setLot] = useState('');
  const [kg, setKg] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['orders', orderId] }); void qc.invalidateQueries({ queryKey: ['lots'] }); void qc.invalidateQueries({ queryKey: ['dispatch'] }); };
  const add = useMutation({
    mutationFn: () => api.post(`/lots/${lot}/allocations`, { order_id: orderId, kg: kg.trim() }),
    onSuccess: () => { refresh(); setLot(''); setKg(''); setFields({}); toast(s.allocated); },
    onError: (e) => { toast(errorMessage(e), 'error'); setFields((e as { fields?: Record<string, string> }).fields ?? {}); },
  });
  const rel = useMutation({
    mutationFn: (a: { lot: string; id: string }) => api.post(`/lots/${a.lot}/allocations/${a.id}/release`, {}),
    onSuccess: () => { refresh(); toast(s.released); },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  if (q.isPending) return <Card className="p-4 md:px-5 md:py-[18px]"><Spinner /></Card>;
  if (q.isError || !q.data) return <Card className="p-4 md:px-5 md:py-[18px]"><ErrorNote error={q.error} onRetry={() => void q.refetch()} /></Card>;
  const { allocations, candidates } = q.data;
  if (!open && allocations.length === 0) return null;
  return (
    <Card className="p-4 md:px-5 md:py-[18px]">
      <h2 className="text-base font-bold text-ink">{s.cardTitle}</h2>
      <p className="mt-1 text-sm text-ink-muted">{s.cardNote}</p>
      {allocations.length > 0 && (
        <ul className="mt-3 divide-y divide-line-soft border-t border-line-soft text-sm">{allocations.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-2 py-2.5">
            <Link to={`/stock/${a.lot_id}`} className="font-semibold text-brandgreen hover:underline">{a.lot_no}</Link>
            <span className="text-ink-muted">{a.product}</span>
            <span className="ml-auto tabular-nums">{kgs(a.kg)}</span>
            <span className={clsx('rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.06em]', a.status === 'reserved' ? 'bg-warning-bg text-warning-ink' : 'bg-success-bg text-success-ink')}>{s.state[a.status]}</span>
            {a.status === 'reserved' && open && <Button variant="secondary" className="min-h-10 text-xs" loading={rel.isPending} onClick={() => rel.mutate({ lot: a.lot_id, id: a.id })}>{s.release}</Button>}
          </li>
        ))}</ul>
      )}
      {open && (candidates.length === 0 ? <p className="mt-3 text-sm text-ink-muted">{s.noCandidates}</p> : (
        <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_8rem_auto] sm:items-end">
          <Select label={s.chooseLot} value={lot} error={fields.lot} onChange={(e) => setLot(e.target.value)}>
            <option value="">{s.choose}</option>
            {candidates.map((c) => <option key={c.id} value={c.id}>{s.candidate(c.lot_no, c.product, Number(c.free_kg).toLocaleString('en-IN'), c.lab_report)}</option>)}
          </Select>
          <Input label={s.kg} inputMode="decimal" value={kg} error={fields.kg} onChange={(e) => setKg(e.target.value)} />
          <Button disabled={!lot || !kg.trim()} loading={add.isPending} onClick={() => add.mutate()}>{s.allocate}</Button>
        </div>
      ))}
    </Card>
  );
}
