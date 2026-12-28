/**
 * The currencies a user picks for new data: INR and USD (owner, 23 Dec 2026), plus EUR (owner, 28 Dec 2026). Domestic is always INR;
 * export is USD by default and may be INR or EUR. Older records may still be in GBP or AED: they load, show and print as they are, and a
 * draft or correction of one keeps its currency (`currencyChoices(keep)` adds it as an extra option). The API refuses any other new value.
 * Used by components/CurrencySelect.tsx (the one currency dropdown) and the quote form model.
 */
import type { Currency } from './types';
import { t } from '@/strings';

/** The three currencies offered for new data. */
export const PICK_CURRENCIES = ['INR', 'USD', 'EUR'] as const satisfies readonly Currency[];
export type PickCurrency = (typeof PICK_CURRENCIES)[number];

/** True for INR, USD or EUR. */
export const isPickCurrency = (c: string | null | undefined): c is PickCurrency => c === 'INR' || c === 'USD' || c === 'EUR';

/** True for a stored GBP / AED value (not offered for new data). */
export const isOlderCurrency = (c: string | null | undefined): c is Currency => !!c && !isPickCurrency(c);

/**
 * The options of a currency dropdown: INR, USD and EUR, plus `keep` when it is an older currency of the record being edited, labelled "GBP (older)".
 * @param keep - the record's stored currency, or nothing for a new record.
 */
export function currencyChoices(keep?: string | null): { value: Currency; label: string }[] {
  const list: { value: Currency; label: string }[] = PICK_CURRENCIES.map((c) => ({ value: c, label: c }));
  return isOlderCurrency(keep) ? [...list, { value: keep, label: t.common.olderCurrency(keep) }] : list;
}
