/**
 * "Which grades did the buyer take?": Make order for a Won quotation of grades to choose from (owner, 28 Dec 2026). Each line of the
 * issued quotation can be ticked and its quantity changed; only the ticked lines go on the PI, at the quoted rates, and the API works
 * out the PI's total. API: POST /orders { quote_id, lines: [{ line_id, quantity }] } -> the new order; the page then opens it.
 * Nothing is added up here: the rate and the line amount shown are the API's strings.
 */
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/lib/api';
import { money, qty } from '@/lib/format';
import type { Revision } from '@/lib/types';
import { Button, NumberInput, Sheet, errorMessage, useToast } from '@/components/ui';
import { useInvalidateQuote } from './shared';
import { t } from '@/strings';

/** True when a decimal string is above zero (digits only: money and quantities never become floats here). */
const positive = (v: string) => /^\d*\.?\d*$/.test(v) && /[1-9]/.test(v);

/**
 * @param props.quoteId — the Won quote.
 * @param props.revision — its issued revision (the lines offered).
 * Local state: `picked` (line id -> quantity text) for the ticked lines; `tried` shows the errors after the first press.
 */
export function PickGradesSheet({ open, onClose, quoteId, revision }: { open: boolean; onClose: () => void; quoteId: string; revision: Revision }) {
  const d = t.quoteDetail;
  const nav = useNavigate();
  const toast = useToast();
  const invalidate = useInvalidateQuote();
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [tried, setTried] = useState(false);
  const chosen = revision.lines.filter((l) => picked[l.id] !== undefined);
  const bad = chosen.some((l) => !positive(picked[l.id]!));

  const make = useMutation({
    mutationFn: () => api.post<{ id: string; order_no: string }>('/orders', { quote_id: quoteId, lines: chosen.map((l) => ({ line_id: l.id, quantity: picked[l.id] })) }),
    onSuccess: (r) => { invalidate(quoteId); toast(t.orders.orderCreated(r.order_no)); nav(`/orders/${r.id}`); },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  const submit = () => { setTried(true); if (chosen.length && !bad) make.mutate(); };
  const toggle = (id: string, quantity: string) => setPicked((p) => {
    const next = { ...p };
    if (next[id] === undefined) next[id] = quantity; else delete next[id];
    return next;
  });

  return (
    <Sheet open={open} onClose={onClose} title={d.pickTitle}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose} disabled={make.isPending}>{t.common.cancel}</Button>
          <Button className="flex-[2]" loading={make.isPending} onClick={submit}>{d.pickConfirm}</Button>
        </div>
      }>
      <p className="text-sm text-ink-secondary">{d.pickHint}</p>
      <ul className="mt-3 divide-y divide-line-soft border-y border-line-soft">
        {revision.lines.map((l) => {
          const on = picked[l.id] !== undefined;
          return (
            <li key={l.id} className="py-3">
              <label className="flex cursor-pointer items-start gap-3">
                <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-paprika" checked={on} onChange={() => toggle(l.id, l.quantity)} />
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-[14.5px] font-bold text-ink">{l.product.name}{l.product.grade ? ` · ${l.product.grade}` : ''}</span>
                  <span className="mt-0.5 block text-[12.5px] tabular-nums text-ink-muted">
                    {money(l.rate, revision.currency)} {d.perUnit(l.product.unit)} · {qty(l.quantity)} {l.product.unit}{l.packing ? ` · ${l.packing}` : ''}
                  </span>
                </span>
              </label>
              {on && (
                <NumberInput wrapperClassName="ml-8 mt-2 max-w-[12rem]" label={d.pickQty(l.product.unit)} decimals={3} value={picked[l.id]!}
                  onChange={(v) => setPicked((p) => ({ ...p, [l.id]: v }))} error={tried && !positive(picked[l.id]!) ? d.pickQtyBad : undefined} />
              )}
            </li>
          );
        })}
      </ul>
      {tried && chosen.length === 0 && <p role="alert" className="mt-2 text-sm font-bold text-danger-ink">{d.pickNone}</p>}
    </Sheet>
  );
}
