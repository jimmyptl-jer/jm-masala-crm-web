/**
 * Lot page (route `/stock/:id`), the design's Lot screen: bought, after cleaning, reserved and free stock (all from the API); where it came
 * from (mandi, seller, farmer, village, grade bought and grade now); the cleaning runs; the lab report; where it went (allocations to orders,
 * with Release for reserved ones); and for administrators only the cost. Actions: Record cleaning run, Upload lab report, Correct details.
 * API: GET/PATCH /lots/:id, POST /lots/:id/cleaning, PUT/GET /lots/:id/lab-report, POST /lots/:id/allocations/:aid/release.
 */
import clsx from 'clsx';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Paperclip } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { LotBooksCard } from '@/components/accounting/LotBooksCard';
import { CleaningSheet, PurchaseSheet } from '@/components/stock/LotForms';
import { Button, Card, ErrorNote, Spinner, StatGrid, StatTile, errorMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { hasRoute, PROBE_ID } from '@/lib/config';
import { date, kgs, money, moneyShort } from '@/lib/format';
import type { Lot } from '@/lib/types';
import { t } from '@/strings';
import { pur } from '@/strings/purchases';

const s = t.stock;
const name = (p: { name: string; grade: string | null }) => `${p.name}${p.grade ? ` – ${p.grade}` : ''}`;

export default function LotDetail() {
  const { id = '' } = useParams();
  const { isAdmin, me } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [sheet, setSheet] = useState<'clean' | 'edit' | null>(null);
  const q = useQuery({ queryKey: ['lots', id], queryFn: () => api.get<Lot>(`/lots/${id}`) });
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['lots'] }); void qc.invalidateQueries({ queryKey: ['orders'] }); };
  const lab = useMutation({ mutationFn: (f: File) => api.putFile(`/lots/${id}/lab-report`, f), onSuccess: () => { refresh(); toast(s.labSaved); }, onError: (e) => toast(errorMessage(e), 'error') });
  const rel = useMutation({ mutationFn: (aid: string) => api.post(`/lots/${id}/allocations/${aid}/release`, {}), onSuccess: () => { refresh(); toast(s.released); }, onError: (e) => toast(errorMessage(e), 'error') });
  if (q.isPending) return <Spinner />;
  if (q.isError || !q.data) return <ErrorNote error={q.error} onRetry={() => void q.refetch()} />;
  const l = q.data;
  const f = l.figures;
  const from: [string, string | null][] = [[s.mandi, `${l.mandi} · ${date(l.bought_on)}`], [s.seller2, l.seller], [s.farmer2, l.farmer], [s.village2, l.village], [s.boughtAs, name(l.bought_product)], [s.grade, name(l.product)]];
  return (
    <div className="space-y-4 md:space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Link to="/stock" className="inline-flex min-h-tap items-center text-sm font-semibold text-paprika hover:underline">{s.back}</Link>
          <h1 className="mt-1 break-words text-[22px] font-bold leading-tight tracking-tight text-ink md:text-[26px]">{s.lot} {l.lot_no}</h1>
          <p className="mt-1 text-sm text-ink-muted">{name(l.product)}{l.note ? ` · ${l.note}` : ''}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setSheet('edit')}>{s.edit}</Button>
          <label className={clsx('tap inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-sm font-semibold text-ink-secondary hover:bg-surface-hover', lab.isPending && 'opacity-60')}>
            <Paperclip className="h-4 w-4" aria-hidden />{l.lab_report ? s.replaceLab : s.uploadLab}
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" disabled={lab.isPending}
              onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ''; if (!x) return; if (x.size > 10 * 1024 * 1024) { toast(s.tooBig, 'error'); return; } lab.mutate(x); }} />
          </label>
          <Button onClick={() => setSheet('clean')}>{s.clean}</Button>
        </div>
      </div>

      <StatGrid long>
        <StatTile label={s.bought} value={kgs(f.bought_kg)} sub={`${date(l.bought_on)} · ${l.mandi}`} />
        <StatTile label={s.afterCleaning} value={kgs(f.after_cleaning_kg)} sub={s.wastage(Number(f.wastage_kg).toLocaleString('en-IN'), f.wastage_pct)} />
        <StatTile label={s.reserved} value={kgs(f.reserved_kg)} sub={s.ordersCount(new Set(l.allocations.filter((a) => a.status === 'reserved').map((a) => a.order_id)).size)} />
        <StatTile label={s.free} value={kgs(f.free_kg)} sub={s.readyToQuote} className="ring-1 ring-paprika-200" />
      </StatGrid>

      <div className="grid items-start gap-4 md:gap-[18px] xl:grid-cols-2">
        <div className="min-w-0 space-y-4 md:space-y-[18px]">
          <Card className="p-4 md:px-5 md:py-[18px]">
            <h2 className="text-base font-bold text-ink">{s.cameFrom}</h2>
            <dl className="mt-2 text-sm">{from.map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-t border-line-soft py-2 first:border-t-0"><dt className="text-ink-muted">{k}</dt><dd className="text-right text-ink">{v || '—'}</dd></div>)}
              <div className="flex justify-between gap-3 border-t border-line-soft py-2"><dt className="text-ink-muted">{s.labReport}</dt><dd className="text-right">{l.lab_report
                ? <button type="button" onClick={() => void api.openFile(l.lab_report!.url).catch((e) => toast(errorMessage(e), 'error'))} className="font-semibold text-paprika hover:underline">{l.lab_report.name}</button>
                : <span className="font-semibold text-warning-ink">{s.missing}</span>}</dd></div>
            </dl>
          </Card>
          {l.cost && (
            <Card className="p-4 ring-1 ring-harvest-200 md:px-5 md:py-[18px]">
              <h2 className="text-base font-bold text-ink">{s.cost}</h2>
              <dl className="mt-2 text-sm">{([[s.costRate, l.cost.cost_rate && `${money(l.cost.cost_rate, 'INR')}/kg`], [s.costCharges, l.cost.cost_charges && moneyShort(l.cost.cost_charges, 'INR')], [s.costTotal, l.cost.total_cost && moneyShort(l.cost.total_cost, 'INR')], [s.costPerKg, l.cost.cost_per_kg && `${money(l.cost.cost_per_kg, 'INR')}/kg`]] as [string, string | null][])
                .map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-t border-line-soft py-2 first:border-t-0"><dt className="text-ink-muted">{k}</dt><dd className="tabular-nums text-ink">{v || '—'}</dd></div>)}</dl>
            </Card>
          )}
          {/* the books (part C): supplier, purchase bill, journals; admin, accounts and auditor only */}
          {hasRoute('GET', `/accounting/lots/${PROBE_ID}/books`) && <LotBooksCard lotId={l.id} role={me?.role} />}
        </div>
        <div className="min-w-0 space-y-4 md:space-y-[18px]">
          <Card className="p-4 md:px-5 md:py-[18px]">
            <h2 className="text-base font-bold text-ink">{s.runs}</h2>
            {l.cleaning_runs.length === 0 ? <p className="mt-2 text-sm text-ink-muted">{s.noRuns}</p> : (
              <ul className="mt-2 divide-y divide-line-soft text-sm">{l.cleaning_runs.map((r) => (
                <li key={r.id} className="py-2.5"><span className="font-semibold text-ink">{date(r.date)}</span> · {s.run(Number(r.input_kg).toLocaleString('en-IN'), Number(r.output_kg).toLocaleString('en-IN'), Number(r.wastage_kg).toLocaleString('en-IN'), name(r.output_product))}
                  <span className="block text-xs text-ink-muted">{r.by_name}{r.note ? ` · ${r.note}` : ''}</span></li>
              ))}</ul>
            )}
          </Card>
          <Card className="p-4 md:px-5 md:py-[18px]">
            <h2 className="text-base font-bold text-ink">{s.went}</h2>
            {l.allocations.length === 0 ? <p className="mt-2 text-sm text-ink-muted">{s.noAllocations}</p> : (
              <ul className="mt-2 divide-y divide-line-soft text-sm">{l.allocations.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-2 py-2.5">
                  <Link to={`/orders/${a.order_id}`} className="font-semibold text-paprika hover:underline">{a.order_no}</Link>
                  <span className="text-ink-secondary">{a.buyer_name}</span>
                  <span className="ml-auto tabular-nums">{kgs(a.kg)}</span>
                  <span className={clsx('rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.06em]', a.status === 'reserved' ? 'bg-warning-bg text-warning-ink' : a.status === 'dispatched' ? 'bg-success-bg text-success-ink' : 'bg-surface-muted text-ink-muted')}>{s.state[a.status]}</span>
                  {a.status === 'reserved' && <Button variant="secondary" className="min-h-10 text-xs" loading={rel.isPending} onClick={() => rel.mutate(a.id)}>{s.release}</Button>}
                </li>
              ))}</ul>
            )}
          </Card>
          {(l.adjustments ?? []).length > 0 && (
            <Card className="p-4 md:px-5 md:py-[18px]">
              <h2 className="text-base font-bold text-ink">{pur.adjustments.title}</h2>
              <ul className="mt-2 divide-y divide-line-soft text-sm">{l.adjustments!.map((a) => (
                <li key={a.id} className="py-2.5"><span className="font-semibold text-ink">{date(a.date)}</span> · {pur.adjustments.kinds[a.kind] ?? a.kind} · <span className="tabular-nums">{kgs(a.kg)}</span>
                  <span className="block text-xs text-ink-muted">{a.reason} · {a.by_name}</span></li>
              ))}</ul>
            </Card>
          )}
        </div>
      </div>
      {sheet === 'clean' && <CleaningSheet lot={l} onClose={() => setSheet(null)} onSaved={() => { refresh(); setSheet(null); toast(s.cleaned); }} />}
      {sheet === 'edit' && <PurchaseSheet lot={l} isAdmin={isAdmin} onClose={() => setSheet(null)} onSaved={() => { refresh(); setSheet(null); toast(s.saved); }} />}
    </div>
  );
}

