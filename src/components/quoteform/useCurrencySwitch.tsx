/**
 * Switching a quote (or a draft PI) between INR, USD and EUR (owner, 23 Dec 2026: "a calculation from INR to USD when I change the currency";
 * EUR added 28 Dec 2026). When the currency changes, the line rates, freight, insurance and discount are converted by the API at the saved
 * dollar and euro rates (POST /fx-rate/convert, half-up to 2 places): this screen never does money maths. INR <-> USD uses the dollar rate,
 * INR <-> EUR the euro rate, USD <-> EUR both. The unit stays the same (a rupee rate per MT becomes a dollar rate per MT); the internal cost
 * stays in rupees (the API converts it for the margin).
 * Switching straight back without touching a converted figure restores the figures as they were, so INR -> USD -> INR loses nothing to rounding.
 * Without the saved rate it needs (409 `no_fx_rate`) nothing is switched: the note offers "Switch without converting". An older GBP / AED
 * currency is never converted (no rate is held for it): only the currency changes.
 * `useCurrencySwitch` is for pages/QuoteForm.tsx (the currency dropdown, and a new buyer whose default currency differs); `useFigureSwitch`
 * with its own `SwitchAdapter` is the same behaviour for another form (the PI edit in pages/OrderDetail.tsx).
 */
import { useRef, useState } from 'react';
import { Button } from '@/components/ui';
import { ApiError, api } from '@/lib/api';
import { hasRoute } from '@/lib/config';
import { isPickCurrency } from '@/lib/currency';
import { date } from '@/lib/format';
import type { Currency } from '@/lib/types';
import { currencySwitch as s } from '@/strings/currencySwitch';
import { normNum, type FormState } from './model';

/** The answer of POST /fx-rate/convert. */
interface Converted { values: (string | null)[]; rate: string; rate_date: string | null; is_today: boolean }

/** What the note under the currency control says. */
export type SwitchNote =
  | { kind: 'converted'; from: Currency; to: Currency; rate: string; rate_date: string | null; is_today: boolean }
  | { kind: 'restored'; to: Currency }
  | { kind: 'noRate'; from: Currency; to: Currency }
  | { kind: 'error'; message: string; to: Currency };

/** The figures a switch converts, by key: `rate:<line key>` for each line's rate, then `freight`, `insurance` and `discount`. */
export type Figures = Record<string, string>;

/** How a form's state is read and written by the switch. */
export interface SwitchAdapter<S> {
  /** The form's currency now. */
  currency: (st: S) => Currency;
  /** The form's convertible figures now. */
  figures: (st: S) => Figures;
  /** The state with `currency` set and the given figures replaced (keys not in `values` stay as they are). */
  apply: (st: S, currency: Currency, values: Figures) => S;
}

const sameFigures = (a: Figures, b: Figures) => JSON.stringify(a) === JSON.stringify(b);
/** A typed amount that can be converted (a number; "" and "5." while typing are normalised or skipped). */
const amount = (v: string): string | null => { const n = normNum(v); return /^\d+(\.\d{1,2})?$/.test(n) ? n : null; };

/** The quote form's figures: each line's rate by its uid, freight, insurance and discount. */
const quoteFormAdapter: SwitchAdapter<FormState> = {
  currency: (f) => f.currency,
  figures: (f) => ({ ...Object.fromEntries(f.lines.map((l) => [`rate:${l.uid}`, l.rate])), freight: f.freight, insurance: f.insurance, discount: f.discount }),
  apply: (f, currency, v) => ({
    ...f, currency, freight: v.freight ?? f.freight, insurance: v.insurance ?? f.insurance, discount: v.discount ?? f.discount,
    lines: f.lines.map((l) => (v[`rate:${l.uid}`] !== undefined ? { ...l, rate: v[`rate:${l.uid}`]! } : l)),
  }),
};

/**
 * The currency switch for any form, through `adapter`.
 * @param state - the form as it is now.
 * @param setState - the form's state setter (an updater function).
 * @param onChanged - marks the form dirty and clears the currency error.
 * @param adapter - reads and writes the currency and the figures of this form.
 * @returns `switchTo(next, base?)` (convert), `switchOnly(next)` (no conversion), the `note` to show, `busy` while converting, `clearNote`.
 */
export function useFigureSwitch<S>(state: S, setState: (fn: (st: S) => S) => void, onChanged: () => void, adapter: SwitchAdapter<S>) {
  const [note, setNote] = useState<SwitchNote | null>(null);
  const [busy, setBusy] = useState(false);
  /** The last conversion: the figures before and after it, so switching straight back restores them exactly. */
  const last = useRef<{ from: Currency; to: Currency; before: Figures; after: Figures } | null>(null);

  /** Just sets the currency, figures unchanged. */
  const switchOnly = (next: Currency) => { setState((st) => adapter.apply(st, next, {})); onChanged(); setNote(null); last.current = null; };

  /**
   * Switches to `next`, converting the figures. @param base - the state to start from (a new buyer's form before it is set), default the current one.
   */
  async function switchTo(next: Currency, base: S = state) {
    const from = adapter.currency(base);
    if (next === from || busy) return;
    const figs = adapter.figures(base);
    const keys = Object.keys(figs);
    const all = keys.map((k) => figs[k]!);
    // nothing to convert (or an older currency with no rate held: GBP, AED): only the currency changes
    if (!isPickCurrency(from) || !isPickCurrency(next) || all.every((v) => amount(v) === null || !/[1-9]/.test(v)) || !hasRoute('POST', '/fx-rate/convert')) { switchOnly(next); return; }
    // straight back after a conversion, nothing touched: the figures as they were
    const prev = last.current;
    if (prev && prev.to === from && prev.from === next && sameFigures(prev.after, figs)) {
      setState((st) => adapter.apply(st, next, prev.before));
      onChanged();
      last.current = null;
      setNote({ kind: 'restored', to: next });
      return;
    }
    setBusy(true);
    try {
      const r = await api.post<Converted>('/fx-rate/convert', { from, to: next, values: all.map(amount) });
      const after: Figures = Object.fromEntries(keys.map((k, i) => [k, amount(figs[k]!) === null ? figs[k]! : r.values[i] ?? figs[k]!]));
      // a figure typed while the request ran is kept as typed
      setState((st) => {
        const now = adapter.figures(st);
        return adapter.apply(st, next, Object.fromEntries(keys.filter((k) => now[k] === figs[k]).map((k) => [k, after[k]!])));
      });
      onChanged();
      last.current = { from, to: next, before: figs, after };
      setNote({ kind: 'converted', from, to: next, rate: r.rate, rate_date: r.rate_date, is_today: r.is_today });
    } catch (e) {
      setNote(e instanceof ApiError && e.status === 409 ? { kind: 'noRate', from, to: next } : { kind: 'error', message: e instanceof Error ? e.message : String(e), to: next });
    } finally { setBusy(false); }
  }

  return { switchTo, switchOnly, note, busy, clearNote: () => setNote(null) };
}

/**
 * The quote form's currency switch.
 * @param form - the quote form as it is now.
 * @param setForm - the form's state setter.
 * @param onChanged - marks the form dirty and clears the currency error (QuoteForm's `upd` side effects).
 */
export function useCurrencySwitch(form: FormState, setForm: (fn: (f: FormState) => FormState) => void, onChanged: () => void) {
  return useFigureSwitch(form, setForm, onChanged, quoteFormAdapter);
}

/** The note under the currency control after a switch. */
export function CurrencySwitchNote({ note, onSwitchOnly }: { note: SwitchNote | null; onSwitchOnly: (to: Currency) => void }) {
  if (!note) return null;
  if (note.kind === 'converted') {
    return (
      <p role="status" className={note.is_today ? 'mt-1 text-xs text-ink-muted' : 'mt-1 text-xs font-semibold text-warning-ink'}>
        {s.converted(note.from, note.to, note.rate, note.rate_date ? date(note.rate_date) : '', note.is_today)}
      </p>
    );
  }
  if (note.kind === 'restored') return <p role="status" className="mt-1 text-xs text-ink-muted">{s.restored(note.to)}</p>;
  return (
    <div role="alert" className="mt-1 text-xs text-danger-ink">
      <p>{note.kind === 'noRate' ? s.noRate(note.from, note.to) : s.failed(note.message)}</p>
      <Button variant="ghost" className="mt-1" onClick={() => onSwitchOnly(note.to)}>{s.switchOnly(note.to)}</Button>
    </div>
  );
}
