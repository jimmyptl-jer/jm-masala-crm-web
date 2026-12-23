/**
 * "Compare versions": the prices of two versions in the edit history of a quotation (or of an order's PI) side by side, with up / down markers. Closed until
 * "Compare prices" is pressed; then it loads GET /quotes/:id/compare (or GET /orders/:id/pi/compare) with `from` and `to`, which default to
 * the previous issued revision and the latest one. Every figure, change and percent comes from the API (nothing is calculated here); the
 * margin row is in the answer for administrators only. Shown only when there are two revisions or more and the route is live.
 * @param props.base - '/quotes/<id>' or '/orders/<id>/pi'.
 * @param props.revisions - the revisions to choose from (revision number, printed number, state).
 */
import clsx from 'clsx';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, GitCompareArrows } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api';
import { hasRoute } from '@/lib/config';
import { money, qty } from '@/lib/format';
import type { CompareLine, Comparison } from '@/lib/types';
import { Button, Card, ErrorNote, Select, Spinner } from '@/components/ui';
import { weights as w } from '@/strings/weights';

interface RevOption { revision: number; number: string | null; state: 'draft' | 'issued' }

/** A change with its arrow: up (success colour), down (danger colour) or none. */
function Delta({ change, pct, currency, isQty }: { change: string | null | undefined; pct?: string | null; currency?: string; isQty?: boolean }) {
  if (change === null || change === undefined) return <span className="text-ink-muted">—</span>;
  const n = Number(change);
  if (n === 0) return <span className="text-ink-muted">{w.same}</span>;
  const up = n > 0;
  const abs = change.replace(/^-/, '');
  const shown = isQty ? qty(abs) : money(abs, currency);
  return (
    <span className={clsx('inline-flex items-center gap-1 font-bold tabular-nums', up ? 'text-success-ink' : 'text-danger-ink')}>
      {up ? <ArrowUp className="h-3.5 w-3.5" aria-label={w.up} /> : <ArrowDown className="h-3.5 w-3.5" aria-label={w.down} />}
      {shown}{pct ? ` (${up ? '+' : ''}${pct}%)` : ''}
    </span>
  );
}

/** "before → after" for one figure; a missing side is a dash. */
const pair = (a: string | null | undefined, b: string | null | undefined, fmt: (v: string) => string) =>
  `${a === null || a === undefined ? '—' : fmt(a)} → ${b === null || b === undefined ? '—' : fmt(b)}`;

export function RevisionCompare({ base, revisions }: { base: string; revisions: RevOption[] }) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState<number | ''>('');
  const [to, setTo] = useState<number | ''>('');
  const params = [from !== '' ? `from=${from}` : '', to !== '' ? `to=${to}` : ''].filter(Boolean).join('&');
  const path = `${base}/compare${params ? `?${params}` : ''}`;
  const live = hasRoute('GET', `${base}/compare`);
  const q = useQuery({ queryKey: ['compare', base, from, to], queryFn: () => api.get<Comparison>(path), enabled: open && live, retry: false });
  if (revisions.length < 2 || !live) return null;

  const c = q.data;
  const cur = c?.to.currency ?? '';
  const sorted = [...revisions].sort((a, b) => a.revision - b.revision);
  // "Original", "Edit 1", "Edit 2" ... by place in the history (a PI's revision counter can skip numbers)
  const label = (r: RevOption) => w.revLabel(sorted.indexOf(r), r.number, r.state === 'draft');
  const fromValue = from !== '' ? from : c?.from.revision ?? '';
  const toValue = to !== '' ? to : c?.to.revision ?? '';

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold text-ink"><GitCompareArrows className="h-4 w-4 text-paprika" aria-hidden />{w.compareTitle}</h2>
        <Button variant="secondary" onClick={() => setOpen((x) => !x)} aria-expanded={open}>{open ? w.compareHide : w.compareShow}</Button>
      </div>
      {open && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label={w.compareFrom} value={String(fromValue)} onChange={(e) => setFrom(e.target.value === '' ? '' : Number(e.target.value))}>
              {sorted.map((r) => <option key={r.revision} value={r.revision}>{label(r)}</option>)}
            </Select>
            <Select label={w.compareTo} value={String(toValue)} onChange={(e) => setTo(e.target.value === '' ? '' : Number(e.target.value))}>
              {sorted.map((r) => <option key={r.revision} value={r.revision}>{label(r)}</option>)}
            </Select>
          </div>
          {q.isLoading && <Spinner />}
          {q.isError && <ErrorNote error={q.error} onRetry={() => void q.refetch()} />}
          {c && (
            <>
              {c.currency_changed && <p role="status" className="rounded-lg bg-warning-bg p-3 text-sm text-warning-ink">{w.currencyChanged(c.from.currency, c.to.currency)}</p>}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-line text-xs font-semibold uppercase tracking-wide text-ink-muted">
                      <th className="py-2 pr-2">{w.colProduct}</th><th className="py-2 pr-2">{w.colQty}</th><th className="py-2 pr-2">{w.colRate}</th>
                      <th className="py-2 pr-2">{w.colAmount}</th><th className="py-2">{w.colChange}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {c.lines.map((l, i) => <LineRow key={`${l.product_id}-${i}`} l={l} cur={cur} fromCur={c.from.currency} />)}
                  </tbody>
                </table>
              </div>
              <dl className="space-y-1 border-t border-line pt-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{w.totalsTitle}</p>
                {([['subtotal', w.subtotal], ['discount', w.discount], ['freight', w.freight], ['insurance', w.insurance], ['gst_total', w.gst], ['grand_total', w.grand]] as const)
                  .filter(([k]) => k === 'subtotal' || k === 'grand_total' || Number(c.totals.before[k]) !== 0 || Number(c.totals.after[k]) !== 0)
                  .map(([k, text]) => (
                    <div key={k} className={clsx('flex flex-wrap justify-between gap-x-3 text-sm', k === 'grand_total' && 'font-bold')}>
                      <dt className="text-ink-secondary">{text}</dt>
                      <dd className="flex flex-wrap items-center gap-3 tabular-nums text-ink">
                        <span>{money(c.totals.before[k], c.from.currency)} → {money(c.totals.after[k], cur)}</span>
                        <Delta change={c.totals.change?.[k]} pct={k === 'grand_total' ? c.totals.pct?.grand_total : k === 'subtotal' ? c.totals.pct?.subtotal : null} currency={cur} />
                      </dd>
                    </div>
                  ))}
                {c.margin && (
                  <div className="flex flex-wrap justify-between gap-x-3 rounded-lg border border-dashed border-warning bg-warning-bg px-2 py-1 text-sm text-warning-ink">
                    <dt>{w.marginRow}</dt><dd className="tabular-nums">{pair(c.margin.before, c.margin.after, (v) => money(v, cur))}</dd>
                  </div>
                )}
              </dl>
            </>
          )}
        </>
      )}
    </Card>
  );
}

/** One product of the comparison: quantity, rate and amount before → after, and the change of the amount (rate change under it). */
function LineRow({ l, cur, fromCur }: { l: CompareLine; cur: string; fromCur: string }) {
  const tag = l.status === 'added' ? w.added : l.status === 'removed' ? w.removed : null;
  return (
    <tr className="border-b border-line align-top">
      <td className="py-2 pr-2">
        <span className="font-bold text-ink">{l.product_name}</span>{l.grade && <span className="text-ink-muted"> · {l.grade}</span>}
        {tag && <span className={clsx('ml-2 rounded-full px-2 py-0.5 text-xs font-bold', l.status === 'added' ? 'bg-success-bg text-success-ink' : 'bg-danger-bg text-danger-ink')}>{tag}</span>}
      </td>
      <td className="py-2 pr-2 tabular-nums text-ink-secondary">{pair(l.before?.quantity, l.after?.quantity, (v) => `${qty(v)} ${l.unit}`)}</td>
      <td className="py-2 pr-2 tabular-nums text-ink-secondary">{pair(l.before?.rate, l.after?.rate, (v) => money(v, fromCur === cur ? cur : undefined))}</td>
      <td className="py-2 pr-2 tabular-nums text-ink-secondary">{pair(l.before?.amount, l.after?.amount, (v) => money(v, fromCur === cur ? cur : undefined))}</td>
      <td className="space-y-0.5 py-2">
        <div><Delta change={l.change?.amount} pct={l.pct?.amount} currency={cur} /></div>
        {l.change && Number(l.change.rate) !== 0 && <div className="text-xs text-ink-muted">{w.colRate}: <Delta change={l.change.rate} pct={l.pct?.rate} currency={cur} /></div>}
      </td>
    </tr>
  );
}
