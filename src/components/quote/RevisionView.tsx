/**
 * Read-only display of one quote revision, in the PI deal page's style (owner, 28 Dec 2026), used by pages/QuoteDetail.tsx:
 * `RevisionView` is the body of the Quotation card (the lines, the totals with the paprika grand-total bar, notes, terms and conditions,
 * and the internal cost and margin); `revisionTerms` gives the rows of the Terms card. No API calls: it renders the `Revision` from
 * GET /quotes/:id (key ['quote', id]). All money values are decimal strings, only formatted here; nothing is added up. Related rules:
 * BR-03 (issued revisions are frozen), BR-06 (domestic GST split), BR-10 (freight/insurance only on CIF/CFR), BR-11 (round-off),
 * NFR-04 (cost is internal). A quotation of grades to choose from (`show_total` false, 28 Dec 2026) has no grand total: the bar shows the
 * highest option instead, the figure the pipeline counts.
 */
import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { money, moneyShort, qty } from '@/lib/format';
import type { QuoteDetail, Revision } from '@/lib/types';
import { Button } from '@/components/ui';
import { t } from '@/strings';

/**
 * True when a decimal string is not zero ("0", "0.00" and "" / null are zero).
 * Only looks for a non-zero digit in the text: money is never converted to a number in the browser.
 */
const nonZero = (v: string | null | undefined) => !!v && /[1-9]/.test(v);

/** One row of the totals list: label on the left, amount on the right. */
function TotalRow({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-3 py-1.5"><dt className="text-ink-muted">{label}</dt><dd className="tabular-nums">{value}</dd></div>;
}

/**
 * The rows of the Terms card (label, value), empty ones left out: currency, validity, basis (Incoterm and ports), payment terms,
 * delivery time and delivery basis.
 */
export function revisionTerms(revision: Revision): [string, string][] {
  const d = t.quoteDetail;
  const validity = revision.validity_hours ? d.validityHours(revision.validity_hours) : revision.state === 'issued' ? d.validityDays(revision.validity_days) : d.validityOnIssue;
  const basis = [revision.incoterm, revision.port_loading].filter(Boolean).join(' ');
  return ([
    [d.currency, revision.currency],
    [d.validity, validity],
    [d.basis, basis],
    [d.portDischarge, revision.port_discharge],
    [d.paymentTerms, revision.payment_terms],
    [d.deliveryTime, revision.delivery_time],
    [d.deliveryBasis, revision.delivery_basis],
  ] as [string, string | null | undefined][]).filter((r): r is [string, string] => !!r[1]);
}

/**
 * The Quotation card's body for ONE revision.
 *
 * What the user sees: the lines (phones: one row per line; desktop: a table with quantity, rate, GST for a domestic quote, and amount);
 * for a domestic quote each line's IGST or CGST+SGST under it; the totals (subtotal, then discount, freight, insurance, GST and round-off
 * when they apply) and the paprika bar with the amount in words and the grand total; for grades to choose from, a note and the bar with
 * the highest option; special notes; the terms and conditions (folded); and, when a line has a cost rate, "Show cost & margin", which
 * shows each line's cost and margin and the totals in a dashed, clearly internal box.
 *
 * @param props.quote - the QuoteDetail (its `type`: a domestic quote shows GST).
 * @param props.revision - the revision to show.
 * Local state: `showCost`. The parent keys this component per revision, so the cost box closes again when another version is chosen.
 */
export function RevisionView({ quote, revision }: { quote: QuoteDetail; revision: Revision }) {
  const [showCost, setShowCost] = useState(false);
  const d = t.quoteDetail;
  const cur = revision.currency;
  const domestic = quote.type === 'domestic';
  const options = revision.show_total === false;
  const hasCost = revision.lines.some((l) => l.cost_rate !== null);
  const m = revision.margin;
  const th = 'border-b-[1.5px] border-ink px-1.5 py-2 font-semibold';
  const td = 'whitespace-nowrap border-b border-line-soft px-1.5 py-2.5 text-right align-top tabular-nums';
  // the GST split of a domestic line, e.g. "GST 5% · IGST 2,200.00"
  const gstText = (l: Revision['lines'][number]) => nonZero(l.igst)
    ? `${d.gst(qty(l.gst_rate))} · ${d.igst} ${money(l.igst, cur, { symbol: false })}`
    : `${d.gst(qty(l.gst_rate))} · ${d.cgst} ${money(l.cgst, cur, { symbol: false })} + ${d.sgst} ${money(l.sgst, cur, { symbol: false })}`;
  // the cost and margin of line i (m.lines is in the same order as the lines)
  const costText = (i: number) => {
    const l = revision.lines[i]!;
    const margin = m?.lines?.[i];
    return `${d.costRate}: ${l.cost_rate !== null ? money(l.cost_rate, 'INR') : d.noCost}${margin != null ? ` · ${d.marginLine}: ${money(margin, cur)}` : ''}`;
  };
  // the highest option: the line with the largest amount with its GST (the API's pipeline value, quote-calc dearest_line)
  const highest = options ? revision.grand_total : null;

  return (
    <div>
      {/* phone: one row per line */}
      <ul className="mt-3 divide-y divide-line-soft border-t border-line-soft md:hidden">{revision.lines.map((l, i) => (
        <li key={l.id} className="py-2.5">
          <div className="flex justify-between gap-3">
            <div className="min-w-0">
              <div className="break-words text-[14.5px] font-bold text-ink">{l.product.name}{l.product.grade ? ` · ${l.product.grade}` : ''}</div>
              <div className="mt-0.5 break-words text-[12.5px] tabular-nums text-ink-muted">{qty(l.quantity)} {l.product.unit} × {money(l.rate, cur, { symbol: false })}{l.packing ? ` · ${l.packing}` : ''}</div>
              {domestic && <div className="mt-0.5 break-words text-[12.5px] text-ink-muted">{gstText(l)}</div>}
            </div>
            <div className="shrink-0 text-right text-[14.5px] font-bold tabular-nums text-ink">{moneyShort(l.amount, cur)}</div>
          </div>
          {showCost && <div className="mt-1.5 rounded-md bg-gold-100 px-2.5 py-1.5 text-[12.5px] text-ink">{costText(i)}</div>}
        </li>
      ))}</ul>

      {/* desktop: the lines table */}
      <div className="mt-3.5 hidden overflow-x-auto md:block"><table className="w-full text-left text-sm">
        <thead><tr className="text-[12.5px] text-ink-muted">
          <th className={th}>{d.colItem}</th>
          <th className={`${th} text-right`}>{d.colQty}</th>
          <th className={`${th} text-right`}>{d.colRate}</th>
          {domestic && <th className={`${th} text-right`}>{d.colGst}</th>}
          <th className={`${th} text-right`}>{d.colAmount}</th>
        </tr></thead>
        <tbody>{revision.lines.map((l, i) => (
          <tr key={l.id}>
            <td className="border-b border-line-soft px-1.5 py-2.5 align-top font-bold text-ink">
              {l.product.name}{l.product.grade ? ` · ${l.product.grade}` : ''}
              {l.packing && <span className="block text-[12.5px] font-normal text-ink-muted">{d.packing}: {l.packing}</span>}
              {domestic && <span className="block text-[12.5px] font-normal tabular-nums text-ink-muted">{gstText(l)}</span>}
              {showCost && <span className="mt-1 block rounded-md bg-gold-100 px-2 py-1 text-[12.5px] font-normal text-ink">{costText(i)}</span>}
            </td>
            <td className={td}>{qty(l.quantity)} {l.product.unit}</td>
            <td className={td}>{money(l.rate, cur, { symbol: false })}<span className="block text-[11.5px] text-ink-muted">{d.perUnit(l.product.unit)}</span></td>
            {domestic && <td className={td}>{qty(l.gst_rate)}%</td>}
            <td className={td}>{moneyShort(l.amount, cur)}</td>
          </tr>
        ))}</tbody>
      </table></div>

      {options ? (
        <>
          <p className="mt-3 rounded-lg bg-surface-muted px-3 py-2 text-sm text-ink-secondary">{d.optionsNote}</p>
          {highest && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-paprika px-4 py-3.5 text-onpaprika">
              <span className="min-w-0 break-words text-[13px] text-onpaprika-soft">{d.highestOption}</span>
              <span className="break-words text-xl font-bold tabular-nums md:text-[22px]">{moneyShort(highest, cur)}</span>
            </div>
          )}
        </>
      ) : (
        <>
          <dl className="ml-auto mt-1.5 max-w-sm text-sm">
            <TotalRow label={d.subtotal} value={moneyShort(revision.subtotal, cur)} />
            {nonZero(revision.discount) && <TotalRow label={d.discount} value={moneyShort(revision.discount, cur)} />}
            {nonZero(revision.freight) && <TotalRow label={d.freight} value={moneyShort(revision.freight, cur)} />}
            {nonZero(revision.insurance) && <TotalRow label={d.insurance} value={moneyShort(revision.insurance, cur)} />}
            {(domestic || nonZero(revision.gst_total)) && <TotalRow label={d.gstTotal} value={moneyShort(revision.gst_total, cur)} />}
            {nonZero(revision.round_off) && <TotalRow label={d.roundOff} value={money(revision.round_off, cur)} />}
          </dl>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-paprika px-4 py-3.5 text-onpaprika">
            <span className="min-w-0 break-words text-[13px] text-onpaprika-soft">{revision.amount_words || d.grandTotal}</span>
            <span className="break-words text-xl font-bold tabular-nums md:text-[22px]">{moneyShort(revision.grand_total, cur)}</span>
          </div>
        </>
      )}

      {revision.notes && (
        <section className="mt-4">
          <h3 className="mb-1 text-sm font-bold text-ink">{d.notes}</h3>
          <p className="whitespace-pre-line text-sm text-ink">{revision.notes}</p>
        </section>
      )}

      {revision.terms.length > 0 && (
        <details className="mt-3 rounded-lg border border-line-soft px-3">
          <summary className="min-h-tap cursor-pointer py-2.5 text-sm font-semibold text-ink">{d.termsConditions}</summary>
          <ol className="list-decimal space-y-1 pb-3 pl-5 text-sm text-ink-secondary">
            {revision.terms.map((x, i) => <li key={i}>{x}</li>)}
          </ol>
        </details>
      )}

      {(hasCost || m) && (
        <section className="mt-3 space-y-2">
          <Button variant="secondary" className="w-full md:w-auto" aria-expanded={showCost} onClick={() => setShowCost((v) => !v)}>
            {showCost ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
            {showCost ? d.hideCost : d.showCost}
          </Button>
          {showCost && (
            <div className="rounded-xl border-2 border-dashed border-gold-600 bg-gold-100/60 p-4" role="region" aria-label={d.internalTitle}>
              <p className="mb-2 text-sm font-semibold text-wood-800">{d.internalTitle}</p>
              {m && m.total !== null ? (
                <dl className="space-y-1 text-base">
                  <div className="flex justify-between gap-3"><dt>{d.marginTotal}</dt><dd className="font-semibold tabular-nums">{money(m.total, cur)}</dd></div>
                  <div className="flex justify-between gap-3"><dt>{d.marginPct}</dt><dd className="font-semibold tabular-nums">{m.pct !== null ? `${m.pct}%` : '—'}</dd></div>
                  {!m.complete && <p className="pt-1 text-sm text-danger-ink">{d.marginIncomplete}</p>}
                </dl>
              ) : (
                <p className="text-sm text-ink-secondary">{d.noMargin}</p>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
