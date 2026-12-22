/**
 * The two stock forms, as sheets: the mandi purchase (a new lot, or correcting one) and a cleaning run on a lot. Rate and charges are shown
 * to administrators only (the API refuses them from anyone else). Nothing is calculated here: wastage, stock and cost per kg come from the API.
 * API: POST /lots, PATCH /lots/:id, POST /lots/:id/cleaning, GET /products, GET /lots.
 */
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, Input, Select, Sheet, Textarea, errorMessage } from '@/components/ui';
import { api } from '@/lib/api';
import { todayIST } from '@/lib/format';
import { useProducts } from '@/lib/hooks';
import type { Lot, LotList } from '@/lib/types';
import { t } from '@/strings';

const s = t.stock;
const label = (p: { name: string; grade: string | null }) => `${p.name}${p.grade ? ` – ${p.grade}` : ''}`;

/** New lot (no `lot`) or correct one. */
export function PurchaseSheet({ lot, isAdmin, onClose, onSaved }: { lot?: Lot; isAdmin: boolean; onClose: () => void; onSaved: (l: Lot) => void }) {
  const products = useProducts();
  const used = !!lot && (lot.cleaning_runs.length > 0 || lot.allocations.length > 0);
  const [f, setF] = useState({
    product_id: lot?.bought_product.id ?? '', bought_kg: lot?.bought_kg.replace(/\.?0+$/, '') ?? '', bought_on: lot?.bought_on ?? todayIST(),
    seller: lot?.seller ?? '', farmer: lot?.farmer ?? '', village: lot?.village ?? '', note: lot?.note ?? '',
    cost_rate: lot?.cost?.cost_rate ?? '', cost_charges: lot?.cost?.cost_charges ?? '',
  });
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = { seller: f.seller.trim() || null, farmer: f.farmer.trim() || null, village: f.village.trim() || null, note: f.note.trim() || null };
      if (!used) Object.assign(body, { product_id: f.product_id, bought_kg: f.bought_kg.trim(), bought_on: f.bought_on });
      if (isAdmin) Object.assign(body, { cost_rate: f.cost_rate.trim() || null, cost_charges: f.cost_charges.trim() || null });
      return lot ? api.patch<Lot>(`/lots/${lot.id}`, body) : api.post<Lot>('/lots', body);
    },
    onSuccess: onSaved,
    onError: (e) => { setError(errorMessage(e)); setFields((e as { fields?: Record<string, string> }).fields ?? {}); },
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <Sheet open onClose={onClose} title={lot ? s.editTitle : s.purchaseTitle} footer={<Button className="w-full" loading={save.isPending} onClick={() => { setError(null); setFields({}); save.mutate(); }}>{s.save}</Button>}>
      <div className="space-y-3">
        {used && <p className="text-sm text-ink-muted">{s.inUse}</p>}
        <Select label={s.product} value={f.product_id} error={fields.product_id} disabled={used} onChange={set('product_id')}>
          <option value="">{s.choose}</option>
          {(products.data ?? []).map((p) => <option key={p.id} value={p.id}>{label(p)}</option>)}
        </Select>
        <div className="grid grid-cols-2 gap-2">
          <Input label={s.qty} inputMode="decimal" value={f.bought_kg} error={fields.bought_kg} disabled={used} onChange={set('bought_kg')} />
          <Input label={s.boughtOn} type="date" max={todayIST()} value={f.bought_on} error={fields.bought_on} disabled={used} onChange={set('bought_on')} />
        </div>
        <Input label={s.seller} optional value={f.seller} onChange={set('seller')} />
        <div className="grid grid-cols-2 gap-2">
          <Input label={s.farmer} optional value={f.farmer} onChange={set('farmer')} />
          <Input label={s.village} optional value={f.village} onChange={set('village')} />
        </div>
        {isAdmin && (
          <div className="rounded-lg border border-harvest-200 bg-harvest-100/40 p-3">
            <div className="grid grid-cols-2 gap-2">
              <Input label={s.rate} optional inputMode="decimal" value={f.cost_rate} error={fields.cost_rate} onChange={set('cost_rate')} />
              <Input label={s.charges} optional inputMode="decimal" value={f.cost_charges} error={fields.cost_charges} onChange={set('cost_charges')} />
            </div>
            <p className="mt-1 text-xs text-ink-muted">{s.costNote}</p>
          </div>
        )}
        <Textarea label={s.note} optional rows={2} value={f.note} onChange={set('note')} />
        {!lot && <p className="text-xs text-ink-muted">{s.lotNumberNote}</p>}
        {error && <p role="alert" className="text-sm text-danger-ink">{error}</p>}
      </div>
    </Sheet>
  );
}

/** A cleaning run; `lot` fixed (Lot page) or chosen from the lots in stock (Stock page). */
export function CleaningSheet({ lot, onClose, onSaved }: { lot?: Lot; onClose: () => void; onSaved: (l: Lot) => void }) {
  const products = useProducts();
  const lots = useQuery({ queryKey: ['lots', 'in_stock'], enabled: !lot, queryFn: () => api.get<LotList>('/lots') });
  const [lotId, setLotId] = useState(lot?.id ?? '');
  const chosen = lot ?? lots.data?.data.find((l) => l.id === lotId);
  const [f, setF] = useState({ date: todayIST(), input_kg: '', output_kg: '', output_product_id: lot?.product.id ?? '', note: '' });
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () => api.post<Lot>(`/lots/${lotId}/cleaning`, { date: f.date, input_kg: f.input_kg.trim(), output_kg: f.output_kg.trim(), output_product_id: f.output_product_id, note: f.note.trim() || null }),
    onSuccess: onSaved,
    onError: (e) => { setError(errorMessage(e)); setFields((e as { fields?: Record<string, string> }).fields ?? {}); },
  });
  const grades = (products.data ?? []).filter((p) => !chosen || p.name === chosen.product.name);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <Sheet open onClose={onClose} title={s.cleanTitle} footer={<Button className="w-full" disabled={!lotId} loading={save.isPending} onClick={() => { setError(null); setFields({}); save.mutate(); }}>{s.save}</Button>}>
      <div className="space-y-3">
        {lot ? <p className="text-sm font-semibold text-ink">{lot.lot_no} · {label(lot.product)}</p> : (
          <Select label={s.lot} value={lotId} onChange={(e) => { setLotId(e.target.value); const l = lots.data?.data.find((x) => x.id === e.target.value); setF({ ...f, output_product_id: l?.product.id ?? '' }); }}>
            <option value="">{s.choose}</option>
            {(lots.data?.data ?? []).map((l) => <option key={l.id} value={l.id}>{l.lot_no} · {label(l.product)} · {Number(l.figures.stock_kg).toLocaleString('en-IN')} kg</option>)}
          </Select>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Input label={s.input} inputMode="decimal" value={f.input_kg} error={fields.input_kg} onChange={set('input_kg')} />
          <Input label={s.output} inputMode="decimal" value={f.output_kg} error={fields.output_kg} onChange={set('output_kg')} />
        </div>
        <Select label={s.outputGrade} value={f.output_product_id} error={fields.output_product_id} onChange={set('output_product_id')}>
          <option value="">{s.choose}</option>
          {grades.map((p) => <option key={p.id} value={p.id}>{label(p)}</option>)}
        </Select>
        <Input label={s.date} type="date" max={todayIST()} value={f.date} error={fields.date} onChange={set('date')} />
        <Textarea label={s.note} optional rows={2} value={f.note} onChange={set('note')} />
        <p className="text-xs text-ink-muted">{s.workedOut}</p>
        {error && <p role="alert" className="text-sm text-danger-ink">{error}</p>}
      </div>
    </Sheet>
  );
}
