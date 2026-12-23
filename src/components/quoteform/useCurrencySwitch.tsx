/**
 * Switching a quote between INR and USD (owner, 23 Dec 2026: "a calculation from INR to USD when I change the currency"). When the
 * currency changes, the line rates, freight, insurance and discount are converted at the saved dollar rate by the API
 * (POST /fx-rate/convert, half-up to 2 places): this screen never does money maths. The unit stays the same (a rupee rate per MT becomes
 * a dollar rate per MT); the internal cost stays in rupees (the API converts it for the margin).
 * Switching straight back without touching a converted figure restores the figures as they were, so INR -> USD -> INR loses nothing to rounding.
 * Without a saved dollar rate nothing is switched: the note offers "Switch without converting".
 * Used by pages/QuoteForm.tsx (the currency control, and a new buyer whose default currency differs).
 */
import { useRef, useState } from 'react';
import { Button } from '@/components/ui';
import { ApiError, api } from '@/lib/api';
import { hasRoute } from '@/lib/config';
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
  | { kind: 'noRate'; to: Currency }
  | { kind: 'error'; message: string; to: Currency };

/** The figures a switch converts: each line's rate (by line id), then freight, insurance and discount. */
type Figures = { rates: Record<string, string>; freight: string; insurance: string; discount: string };
const figuresOf = (f: FormState): Figures => ({ rates: Object.fromEntries(f.lines.map((l) => [l.uid, l.rate])), freight: f.freight, insurance: f.insurance, discount: f.discount });
const sameFigures = (a: Figures, b: Figures) => JSON.stringify(a) === JSON.stringify(b);
/** A typed amount that can be converted (a number; "" and "5." while typing are normalised or skipped). */
const amount = (v: string): string | null => { const n = normNum(v); return /^\d+(\.\d{1,2})?$/.test(n) ? n : null; };
const isPick = (c: string): c is 'INR' | 'USD' => c === 'INR' || c === 'USD';

/**
 * @param form - the quote form as it is now.
 * @param setForm - the form's state setter.
 * @param onChanged - marks the form dirty and clears the currency error (QuoteForm's `upd` side effects).
 */
export function useCurrencySwitch(form: FormState, setForm: (fn: (f: FormState) => FormState) => void, onChanged: () => void) {
  const [note, setNote] = useState<SwitchNote | null>(null);
  const [busy, setBusy] = useState(false);
  /** The last conversion: the figures before and after it, so switching straight back restores them exactly. */
  const last = useRef<{ from: Currency; to: Currency; before: Figures; after: Figures } | null>(null);

  /** Just sets the currency, figures unchanged. */
  const switchOnly = (next: Currency) => { setForm((f) => ({ ...f, currency: next })); onChanged(); setNote(null); last.current = null; };

  /**
   * Switches to `next`, converting the figures. @param base - the form to start from (a new buyer's form before it is set), default the current one.
   */
  async function switchTo(next: Currency, base: FormState = form) {
    const from = base.currency;
    if (next === from || busy) return;
    const figs = figuresOf(base);
    const all = [...Object.values(figs.rates), figs.freight, figs.insurance, figs.discount];
    // nothing to convert (or a currency with no rate held: EUR, GBP, AED): only the currency changes
    if (!isPick(from) || !isPick(next) || all.every((v) => amount(v) === null || !/[1-9]/.test(v)) || !hasRoute('POST', '/fx-rate/convert')) { switchOnly(next); return; }
    // straight back after a conversion, nothing touched: the figures as they were
    const prev = last.current;
    if (prev && prev.to === from && prev.from === next && sameFigures(prev.after, figs)) {
      const b = prev.before;
      setForm((f) => ({ ...f, currency: next, freight: b.freight, insurance: b.insurance, discount: b.discount, lines: f.lines.map((l) => (l.uid in b.rates ? { ...l, rate: b.rates[l.uid]! } : l)) }));
      onChanged();
      last.current = null;
      setNote({ kind: 'restored', to: next });
      return;
    }
    const uids = Object.keys(figs.rates);
    setBusy(true);
    try {
      const r = await api.post<Converted>('/fx-rate/convert', { from, to: next, values: all.map(amount) });
      const out = (i: number, was: string) => (amount(was) === null ? was : r.values[i] ?? was);
      const after: Figures = {
        rates: Object.fromEntries(uids.map((u, i) => [u, out(i, figs.rates[u]!)])),
        freight: out(uids.length, figs.freight), insurance: out(uids.length + 1, figs.insurance), discount: out(uids.length + 2, figs.discount),
      };
      // a figure typed while the request ran is kept as typed
      setForm((f) => ({
        ...f, currency: next,
        freight: f.freight === figs.freight ? after.freight : f.freight,
        insurance: f.insurance === figs.insurance ? after.insurance : f.insurance,
        discount: f.discount === figs.discount ? after.discount : f.discount,
        lines: f.lines.map((l) => (l.uid in after.rates && l.rate === figs.rates[l.uid] ? { ...l, rate: after.rates[l.uid]! } : l)),
      }));
      onChanged();
      last.current = { from, to: next, before: figs, after };
      setNote({ kind: 'converted', from, to: next, rate: r.rate, rate_date: r.rate_date, is_today: r.is_today });
    } catch (e) {
      setNote(e instanceof ApiError && e.status === 409 ? { kind: 'noRate', to: next } : { kind: 'error', message: e instanceof Error ? e.message : String(e), to: next });
    } finally { setBusy(false); }
  }

  return { switchTo, switchOnly, note, busy, clearNote: () => setNote(null) };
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
      <p>{note.kind === 'noRate' ? s.noRate : s.failed(note.message)}</p>
      <Button variant="ghost" className="mt-1" onClick={() => onSwitchOnly(note.to)}>{s.switchOnly(note.to)}</Button>
    </div>
  );
}
