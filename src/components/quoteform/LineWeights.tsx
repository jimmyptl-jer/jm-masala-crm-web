/**
 * The bags-and-weight line under a quote / PI form line: "120 bags of 25 kg · Net 3,000 kg · Gross 3,024 kg · ₹1,600.00 / kg · ₹16,00,000.00 / MT".
 * Every figure comes from POST /quotes/calculate (the API rounds bags UP to whole bags and warns when the quantity is not a whole number
 * of bags; a gross weight only when the packing has an empty bag weight). Nothing is calculated here, only formatted.
 * @param props.calcLine - this line's calculation result, or undefined while there is none.
 * @param props.currency - the quote currency, for the per-KG / per-MT prices.
 */
import { kgs, money, qty } from '@/lib/format';
import type { CalcResult, Currency } from '@/lib/types';
import { weights as w } from '@/strings/weights';

export function LineWeights({ calcLine, currency }: { calcLine: CalcResult['lines'][number] | undefined; currency: Currency }) {
  if (!calcLine || !calcLine.net_weight_kg) return null;
  const parts: { text: string; muted?: boolean }[] = [];
  if (calcLine.bags !== null && calcLine.bags !== undefined && calcLine.bag_kg) parts.push({ text: w.bagsOf(calcLine.bags, qty(calcLine.bag_kg)) });
  else parts.push({ text: w.noBagSize, muted: true });
  parts.push({ text: w.net(kgs(calcLine.net_weight_kg)) });
  if (calcLine.gross_weight_kg) parts.push({ text: w.gross(kgs(calcLine.gross_weight_kg)) });
  else if (calcLine.bags !== null && calcLine.bags !== undefined) parts.push({ text: w.noTare, muted: true });
  // the per-KG price can have up to 4 decimals (money() shows 2): then it is shown as the API sent it
  if (calcLine.kg_rate) parts.push({ text: w.perKg(/\.\d{3,}$/.test(calcLine.kg_rate) ? `${currency} ${calcLine.kg_rate}` : money(calcLine.kg_rate, currency)) });
  if (calcLine.mt_rate) parts.push({ text: w.perMt(money(calcLine.mt_rate, currency)) });
  return (
    <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 rounded-lg bg-surface-muted px-3 py-2 text-sm tabular-nums text-ink-secondary" aria-label={w.lineAria}>
      {parts.map((p) => <span key={p.text} className={p.muted ? 'text-ink-muted' : 'font-bold text-ink'}>{p.text}</span>)}
    </p>
  );
}

/** The weight rows of the summary panel (total bags, net, gross), from the calculation's `weights`; nothing when there are none. */
export function WeightTotals({ calc }: { calc: CalcResult | undefined }) {
  const t = calc?.weights;
  if (!t || (!t.net_weight_kg && t.bags === null)) return null;
  const row = (label: string, value: string) => <div key={label} className="flex justify-between gap-3 text-sm"><dt className="text-ink-muted">{label}</dt><dd className="tabular-nums text-ink-secondary">{value}</dd></div>;
  return (
    <dl className="mt-3 space-y-1 border-t border-line pt-3">
      {t.bags !== null && row(w.totalBags, t.bags.toLocaleString('en-IN'))}
      {t.net_weight_kg && row(w.totalNet, kgs(t.net_weight_kg, true))}
      {t.gross_weight_kg && row(w.totalGross, kgs(t.gross_weight_kg, true))}
    </dl>
  );
}
