/**
 * The GST rows of the quote totals (SummaryPanel, TotalsBar), from the POST /quotes/calculate answer, without any arithmetic in the browser:
 *  - other state ('inter'): one IGST row = the API's igst_total;
 *  - same state ('intra'): CGST and SGST rows = the API's cgst_total and sgst_total;
 *  - export ('none'): no rows.
 * When every line has the same GST rate, the rate is added to the IGST label (the API's rate, not calculated).
 */
import { qty } from '@/lib/format';
import type { CalcResult } from '@/lib/types';
import { t } from '@/strings';

const s = t.quoteForm;

/** @returns [label, amount] pairs, amounts as the API's decimal strings. */
export function taxRows(calc: CalcResult): [string, string][] {
  if (calc.tax_mode === 'none' || calc.type === 'export') return [];
  const rates = [...new Set(calc.lines.map((l) => qty(l.gst_rate) || '0'))];
  const withRate = (label: string) => (rates.length === 1 ? s.taxRate(label, rates[0]!) : label);
  if (calc.tax_mode === 'inter') return [[withRate(s.igst), calc.igst_total]];
  return [[s.cgst, calc.cgst_total], [s.sgst, calc.sgst_total]];
}
