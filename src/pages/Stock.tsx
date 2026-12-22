/**
 * Stock and lots (route `/stock`), the design's Stock screen: tiles (in stock, reserved for orders, lab report missing, cleaning loss this
 * month), the lots in stock (or all), and the two forms: Mandi purchase and Record cleaning run (components/stock/LotForms.tsx). Every kg
 * and percentage comes from GET /lots; a row opens the Lot page. No cost is shown here.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { CleaningSheet, PurchaseSheet } from '@/components/stock/LotForms';
import { Button, Card, EmptyState, ErrorNote, Input, PageHeader, Spinner, useToast } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { hasRoute } from '@/lib/config';
import { date, kgs } from '@/lib/format';
import type { LotList } from '@/lib/types';
import { t } from '@/strings';

const s = t.stock;

export default function Stock() {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [all, setAll] = useState(false);
  const [sheet, setSheet] = useState<'purchase' | 'clean' | null>(null);
  const on = hasRoute('GET', '/lots');
  const list = useQuery({ queryKey: ['lots', { q, all }], enabled: on, queryFn: () => api.get<LotList>(`/lots${qs({ q: q.trim() || undefined, show: all ? 'all' : undefined })}`) });
  if (!on) return <div className="space-y-4"><PageHeader title={s.pageTitle} subtitle={s.pageSubtitle} /><p className="rounded-lg border border-line bg-surface-muted px-4 py-3 text-sm text-ink-muted">{s.unavailable}</p></div>;
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['lots'] }); };
  const tot = list.data?.totals;
  return (
    <div className="space-y-5">
      <PageHeader title={s.pageTitle} subtitle={s.pageSubtitle} actions={<div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={() => setSheet('clean')}>{s.clean}</Button><Button onClick={() => setSheet('purchase')}>{s.purchase}</Button></div>} />
      {tot && (
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Tile label={s.tiles.stock} value={kgs(tot.stock_kg)} sub={s.lotsCount(tot.lots)} />
          <Tile label={s.tiles.reserved} value={kgs(tot.reserved_kg)} sub={s.ordersCount(tot.orders)} />
          <Tile label={s.tiles.lab} value={String(tot.lab_missing)} sub={s.labNeeded} warn={tot.lab_missing > 0} />
          <Tile label={s.tiles.loss} value={tot.loss_pct_month ? `${tot.loss_pct_month}%` : '—'} sub={s.lossNote} />
        </section>
      )}
      <Card className="p-5">
        <div className="flex flex-wrap items-end gap-3">
          <Input label={s.search} wrapperClassName="min-w-[16rem] flex-1" value={q} onChange={(e) => setQ(e.target.value)} />
          <label className="flex min-h-tap items-center gap-2 text-sm text-ink-secondary"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} className="h-4 w-4 accent-brandgreen" />{s.showAll}</label>
        </div>
        {list.isPending ? <Spinner /> : list.isError ? <ErrorNote error={list.error} onRetry={() => void list.refetch()} /> : list.data.data.length === 0 ? <EmptyState title={s.none} /> : (
          <div className="mt-3 md:overflow-x-auto"><table className="rt w-full text-left text-[13.5px]">
            <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-semibold text-ink-muted">
              <th className="py-2 pr-3">{s.colLot}</th><th className="py-2 pr-3">{s.colProduct}</th><th className="py-2 pr-3">{s.colBought}</th><th className="py-2 pr-3">{s.colFrom}</th><th className="py-2 pr-3 text-right">{s.colStock}</th><th className="py-2 pr-3 text-right">{s.colFree}</th><th className="py-2">{s.colLab}</th>
            </tr></thead>
            <tbody className="divide-y divide-line-soft">{list.data.data.map((l) => (
              <tr key={l.id} onClick={() => navigate(`/stock/${l.id}`)} className="cursor-pointer hover:bg-surface-hover">
                <td data-label={s.colLot} className="py-2.5 pr-3"><Link to={`/stock/${l.id}`} className="font-semibold text-brandgreen hover:underline">{l.lot_no}</Link></td>
                <td data-label={s.colProduct} className="py-2.5 pr-3">{l.product.name}{l.product.grade ? ` · ${l.product.grade}` : ''}</td>
                <td data-label={s.colBought} className="py-2.5 pr-3">{date(l.bought_on)} · {l.mandi}</td>
                <td data-label={s.colFrom} className="py-2.5 pr-3">{[l.farmer, l.village].filter(Boolean).join(' · ') || '—'}</td>
                <td data-label={s.colStock} className="py-2.5 pr-3 text-right tabular-nums">{kgs(l.figures.stock_kg)}</td>
                <td data-label={s.colFree} className="py-2.5 pr-3 text-right tabular-nums">{kgs(l.figures.free_kg)}</td>
                <td data-label={s.colLab} className="py-2.5"><span className={clsx('rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.06em]', l.lab_report ? 'bg-success-bg text-success-ink' : 'bg-warning-bg text-warning-ink')}>{l.lab_report ? s.uploaded : s.missing}</span></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
      {sheet === 'purchase' && <PurchaseSheet isAdmin={isAdmin} onClose={() => setSheet(null)} onSaved={(l) => { refresh(); setSheet(null); toast(s.created(l.lot_no)); navigate(`/stock/${l.id}`); }} />}
      {sheet === 'clean' && <CleaningSheet onClose={() => setSheet(null)} onSaved={() => { refresh(); setSheet(null); toast(s.cleaned); }} />}
    </div>
  );
}

function Tile({ label, value, sub, warn }: { label: string; value: string; sub: string; warn?: boolean }) {
  return (
    <Card className="px-[18px] py-4">
      <p className="text-[12.5px] font-semibold text-ink-muted">{label}</p>
      <p className={clsx('mt-1 text-2xl font-bold tabular-nums', warn ? 'text-warning-ink' : 'text-ink')}>{value}</p>
      <p className="text-xs text-ink-muted">{sub}</p>
    </Card>
  );
}
