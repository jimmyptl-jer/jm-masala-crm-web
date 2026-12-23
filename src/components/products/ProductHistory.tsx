/**
 * The edit history of one grade (owner, 23 Dec 2026): every saved create, edit and archive, newest first, with who, when and each field
 * before -> after. API: GET /products/:id/history (key ['product-history', id]); a role that sees no money gets no rate or GST changes
 * (the API leaves them out). Shows the first 10 saves, then a "Show more" button. Read only.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, ErrorNote, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';
import type { ProductHistoryEntry } from '@/lib/types';
import { spec as s } from '@/strings/spec';
import { SpecStatusChip, specsText } from './spec';

/** A stored value as words: text as it is, lists joined, bag weights as "25 kg PP bags: 25 kg", the specification list as
 *  "Purity: 99% min (on quote line) · Moisture: 9% max", yes / no, "empty". */
function valueText(v: unknown, field?: string): string {
  if (v === null || v === undefined || v === '') return s.historyEmptyValue;
  if (field === 'specs') return Array.isArray(v) && v.length ? specsText(v) : s.historyEmptyValue;
  if (typeof v === 'boolean') return v ? s.yes : s.no;
  if (Array.isArray(v)) {
    if (v.length === 0) return s.historyEmptyValue;
    return v.map((x) => (x && typeof x === 'object' ? [String((x as { packing?: unknown }).packing ?? ''), (x as { bag_kg?: unknown }).bag_kg ? `${String((x as { bag_kg: unknown }).bag_kg)} kg` : null, (x as { tare_kg?: unknown }).tare_kg ? `tare ${String((x as { tare_kg: unknown }).tare_kg)} kg` : null].filter(Boolean).join(': ') : String(x))).join(', ');
  }
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

const fieldName = (f: string) => s.fieldNames[f] ?? f.replace(/_/g, ' ');

/** @param props.productId - the grade's id. */
export function ProductHistory({ productId }: { productId: string }) {
  const [shown, setShown] = useState(10);
  const q = useQuery({ queryKey: ['product-history', productId], queryFn: () => api.get<{ data: ProductHistoryEntry[] }>(`/products/${productId}/history`) });
  if (q.isPending) return <Spinner />;
  if (q.isError) return <ErrorNote error={q.error} onRetry={() => void q.refetch()} />;
  const rows = q.data.data;
  if (rows.length === 0) return <p className="text-sm text-ink-muted">{s.historyEmpty}</p>;
  return (
    <div className="space-y-2">
      <ol className="space-y-2">
        {rows.slice(0, shown).map((h) => (
          <li key={h.id} className="rounded-xl border border-line bg-surface-muted p-3">
            <p className="text-sm font-semibold text-ink">{s.historyAction[h.action]} <span className="font-normal text-ink-muted">· {s.historyBy(dateTime(h.at), h.by_name)}</span></p>
            <ul className="mt-1.5 space-y-1 text-sm">
              {h.changes.map((c) => (
                <li key={c.field} className="break-words text-ink-secondary">
                  <span className="font-semibold text-ink">{fieldName(c.field)}:</span>{' '}
                  {c.field === 'spec_status' ? <><SpecStatusChip status={c.before === 'verified' ? 'verified' : 'pending'} /> → <SpecStatusChip status={c.after === 'verified' ? 'verified' : 'pending'} /></>
                    : <><span className="text-ink-muted line-through decoration-line-strong">{valueText(c.before, c.field)}</span> → <span>{valueText(c.after, c.field)}</span></>}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      {rows.length > shown && <Button variant="secondary" onClick={() => setShown((n) => n + 20)}>{s.historyMore(Math.min(20, rows.length - shown))}</Button>}
    </div>
  );
}
