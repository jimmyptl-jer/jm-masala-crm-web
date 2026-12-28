/**
 * The one currency dropdown of the app (owner, 28 Dec 2026: "a choice to select the currency from a drop down in all the forms"). Built on
 * the ui `Select`; the options are INR, USD and EUR (`currencyChoices` in lib/currency.ts), plus the record's older GBP / AED currency when
 * it is being edited (`keep`), plus an optional "none" option. A domestic deal passes `locked`: it shows INR and cannot change.
 * No API calls; a caller that converts figures on a change (the quote form, the PI edit) does that in its `onChange`.
 * Used by the inquiry form, buyer form, quote form, record-existing form, partner service sheet, bank account settings, order cost lines
 * and the PI edit.
 */
import { Select } from '@/components/ui';
import { currencyChoices, isOlderCurrency } from '@/lib/currency';
import type { Currency } from '@/lib/types';
import { t } from '@/strings';

/**
 * @param props.label - the field label.
 * @param props.value - the chosen currency; null or '' when none is chosen (only with `noneLabel`).
 * @param props.onChange - called with the new currency, or null for the "none" option.
 * @param props.keep - the record's stored currency: an older one (GBP / AED) stays offered, labelled "GBP (older)", with a hint under it.
 * @param props.noneLabel - adds a first "none" option with this text (e.g. an inquiry with no currency yet).
 * @param props.locked - a domestic deal: shows INR, disabled, with "Domestic deals are always in INR." under it.
 * @param props.disabled - greys it out (e.g. while a conversion runs, or the document's currency is fixed).
 * @param props.hint / error / optional / wrapperClassName - as for Select; `error` replaces the older-currency hint.
 */
export function CurrencySelect({ label, value, onChange, keep, noneLabel, locked, disabled, hint, error, optional, wrapperClassName }: {
  label: string; value: string | null | undefined; onChange: (c: Currency | null) => void; keep?: string | null; noneLabel?: string;
  locked?: boolean; disabled?: boolean; hint?: string; error?: string; optional?: boolean; wrapperClassName?: string;
}) {
  if (locked) {
    return (
      <Select label={label} value="INR" disabled hint={hint ?? t.common.domesticInr} wrapperClassName={wrapperClassName} onChange={() => undefined}>
        <option value="INR">INR</option>
      </Select>
    );
  }
  const current = value || '';
  // the stored value always shows, even when the caller did not pass it as `keep`
  const choices = currencyChoices(keep ?? (isOlderCurrency(current) ? current : null));
  const olderHint = isOlderCurrency(current) ? t.common.olderCurrencyHint(current) : undefined;
  return (
    <Select
      label={label} value={current} disabled={disabled} error={error} optional={optional} wrapperClassName={wrapperClassName}
      hint={error ? undefined : olderHint ?? hint}
      onChange={(e) => onChange((e.target.value || null) as Currency | null)}
    >
      {noneLabel !== undefined && <option value="">{noneLabel}</option>}
      {choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
    </Select>
  );
}
