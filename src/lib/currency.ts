/**
 * The currencies a user picks for new data (owner, 23 Dec 2026): INR and USD, for domestic and international buyers. Domestic is always
 * INR; export is USD by default and may be INR. Older records may still be in EUR, GBP or AED: they load, show and print as they are, and a
 * draft or correction of one keeps its currency (`currencyChoices(keep)` adds it as a third option). The API refuses any other new value.
 */
import type { Currency } from './types';
import { t } from '@/strings';

/** The two currencies offered for new data. */
export const PICK_CURRENCIES = ['INR', 'USD'] as const satisfies readonly Currency[];
export type PickCurrency = (typeof PICK_CURRENCIES)[number];

/** True for INR or USD. */
export const isPickCurrency = (c: string | null | undefined): c is PickCurrency => c === 'INR' || c === 'USD';

/** True for a stored EUR / GBP / AED value (not offered for new data). */
export const isOlderCurrency = (c: string | null | undefined): c is Currency => !!c && !isPickCurrency(c);

/**
 * The options of a currency Segmented: INR and USD, plus `keep` when it is an older currency of the record being edited, labelled "EUR (older)".
 * @param keep - the record's stored currency, or nothing for a new record.
 */
export function currencyChoices(keep?: string | null): { value: Currency; label: string }[] {
  const list: { value: Currency; label: string }[] = PICK_CURRENCIES.map((c) => ({ value: c, label: c }));
  return isOlderCurrency(keep) ? [...list, { value: keep, label: t.common.olderCurrency(keep) }] : list;
}
