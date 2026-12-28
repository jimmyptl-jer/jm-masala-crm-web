/**
 * "Today's dollar rate" and "Today's euro rate" boxes at the top of the dashboard: each shows the rupees one US dollar (or one euro) is worth
 * today and who set it and when, and lets an administrator change it (the euro rate since 28 Dec 2026, when EUR became a third currency).
 * The rates are shared by the whole team and the API uses them in every quote calculation (rupee value of a dollar or euro quote, margin from
 * rupee costs, currency conversion); this screen only shows and edits them and never calculates.
 * API: GET /fx-rate (useFxRate, key ['fx-rate']: the dollar rate plus `eur`) and PUT /fx-rate { rate, currency: 'USD' | 'EUR' } (administrators
 * only; the answer has the GET shape and replaces the cached one). For anyone else (hasRoute('PUT', '/fx-rate') is false) the input is
 * hidden. A rate saved on an earlier day is still shown, with a warning asking for today's rate. Used by pages/Today.tsx.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { Button, NumberInput, errorMessage, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { hasRoute } from '@/lib/config';
import { date } from '@/lib/format';
import { useFxRate } from '@/lib/hooks';
import type { FxRate } from '@/lib/types';
import { t } from '@/strings';

const c = t.today;

/** '83.4500' -> '83.45' (the API stores 4 decimals; people think in 2). */
const shown = (rate: string) => rate.replace(/(\.\d\d)0+$/, '$1');

/** The words of one box: the dollar box or the euro box. */
const WORDS = {
  USD: { title: c.fxTitle, per: c.fxPer, notSetHint: c.fxNotSetHint, label: c.fxLabel, saved: c.fxSaved, invalid: c.fxInvalid },
  EUR: { title: c.fxTitleEur, per: c.fxPerEur, notSetHint: c.fxNotSetHintEur, label: c.fxLabelEur, saved: c.fxSavedEur, invalid: c.fxInvalidEur },
} as const;

/** Both rate boxes, side by side from md width up. */
export function FxRateBar() {
  const q = useFxRate();
  const canEdit = hasRoute('PUT', '/fx-rate');
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <RateBox currency="USD" fx={q.data} pending={q.isPending} error={q.isError ? errorMessage(q.error) : null} canEdit={canEdit} />
      <RateBox currency="EUR" fx={q.data?.eur} pending={q.isPending} error={q.isError ? errorMessage(q.error) : null} canEdit={canEdit} />
    </div>
  );
}

/**
 * One rate: its value, who set it and when (or a warning when it is missing or not today's), and for administrators an input and Save.
 * @param props.currency - 'USD' (the dollar rate) or 'EUR' (the euro rate).
 * @param props.fx - that rate from GET /fx-rate (undefined while loading, or the euro rate from an older API).
 * @param props.pending - GET /fx-rate is loading.
 * @param props.error - the load error message, or null.
 * @param props.canEdit - the person may call PUT /fx-rate (administrators).
 */
function RateBox({ currency, fx, pending, error: loadError, canEdit }: { currency: 'USD' | 'EUR'; fx: FxRate | undefined; pending: boolean; error: string | null; canEdit: boolean }) {
  const w = WORDS[currency];
  const qc = useQueryClient();
  const toast = useToast();
  const [value, setValue] = useState('');
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string>();

  // follow the saved rate until the person starts typing
  useEffect(() => { if (!dirty) setValue(fx?.rate ? shown(fx.rate) : ''); }, [fx?.rate, dirty]);

  const save = useMutation({
    mutationFn: () => api.put<FxRate>('/fx-rate', { rate: value, currency }),
    onSuccess: (saved) => { qc.setQueryData(['fx-rate'], saved); void qc.invalidateQueries({ queryKey: ['quote-calc'] }); void qc.invalidateQueries({ queryKey: ['price-hints'] }); setDirty(false); setError(undefined); toast(w.saved); },
    onError: (e) => { const msg = e instanceof ApiError && e.fields?.rate ? e.fields.rate : errorMessage(e); setError(msg); toast(c.fxFailed, 'error'); },
  });

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!/^\d+(\.\d{1,4})?$/.test(value) || Number(value) <= 0) { setError(w.invalid); return; }
    setError(undefined);
    save.mutate();
  };

  const stale = !!fx?.rate && !fx.is_today;
  const symbol = currency === 'EUR' ? '€' : 'US$';
  return (
    <section aria-label={w.title} className={clsx('flex flex-wrap items-end justify-between gap-x-4 gap-y-3 rounded-xl border bg-surface px-4 py-3.5 sm:px-5 sm:py-4', !fx?.rate || stale ? 'border-warning' : 'border-line')}>
      <div className="min-w-0 flex-[1_1_12rem]">
        <p className="text-[12.5px] font-bold text-ink-muted">{w.title}</p>
        <p className="mt-1 text-[26px] font-black leading-8 tabular-nums text-ink sm:text-[28px] md:font-bold" aria-live="polite">
          {fx?.rate ? <>₹{shown(fx.rate)} <span className="text-base font-medium text-ink-muted">{w.per}</span></> : <span className="text-ink-placeholder">{pending ? ' ' : c.fxNotSet}</span>}
        </p>
        <p className={clsx('mt-1 break-words text-[13px] leading-snug', !fx?.rate || stale ? 'font-bold text-warning-ink' : 'text-ink-muted')}>
          {loadError ?? (!fx?.rate ? (pending ? ' ' : canEdit ? w.notSetHint : c.fxAskAdmin) : stale ? (canEdit ? c.fxStale(date(fx.rate_date)) : c.fxStaleViewer(date(fx.rate_date))) : c.fxSetBy(fx.updated_by_name ?? '', date(fx.updated_at)))}
        </p>
      </div>
      {/* administrators only; the button lines up with the input: the label above the input is 18 px + 4 px (Field in ui.tsx) */}
      {canEdit && (
        <form onSubmit={submit} className="flex w-full items-start gap-2 sm:w-auto" noValidate aria-label={`${w.title} (${symbol})`}>
          <NumberInput label={w.label} decimals={4} value={value} error={error} wrapperClassName="min-w-0 flex-1 sm:w-36 sm:flex-none" onChange={(v) => { setValue(v); setDirty(true); setError(undefined); }} />
          <Button type="submit" variant="secondary" className="mt-[22px] shrink-0" loading={save.isPending} disabled={!dirty && !!fx?.rate && fx.is_today}>{c.fxSave}</Button>
        </form>
      )}
    </section>
  );
}
