/**
 * Settings > Defaults form (admin only): default draft validity days and follow-up days (SRS follow-up
 * rule, BR-07/BR-08 defaults), and the owner's document standard of 23 Dec 2026 (docs QUOTE-DOCUMENT.md):
 * quotation validity in hours (24), PI validity in days (5), the PI's advance in % (30), the MOQ and the
 * standard packing printed on the quotation and the PI.
 * Saves through useSectionSave -> PUT /settings; cache key ['settings'] is updated. Used for the validity
 * of new quotes and the first follow-up date after a quote is issued.
 * Rendered by pages/Settings.tsx. Composes NumberInput and SaveBar.
 */

import { useState, type FormEvent } from 'react';
import { Input, NumberInput } from '@/components/ui';
import type { Settings } from '@/lib/types';
import { t } from '@/strings';
import { SaveBar, useSectionSave } from './shared';

const s = t.settings;
/**
 * True when `v` is a whole number (digits only) between min and max inclusive. Used for the day-count
 * fields.
 * @param v — the typed text. @param min / max — allowed bounds.
 */
const inRange = (v: string, min: number, max: number) => /^\d+$/.test(v) && Number(v) >= min && Number(v) <= max;

/**
 * "Defaults" section of Settings (admin): default quote validity in days (1 to 365) and default follow-up
 * in days (0 to 60). New quotes start with the validity; after a quote is sent its first follow-up date is
 * that many days ahead.
 * @param props.settings — current settings from GET /settings; used once to fill the form.
 * Save: range checks in the browser (messages under the inputs), then run({ validity_days, followup_days })
 * -> PUT /settings -> toast. The inputs are NumberInput with decimals=0 and hold text; they are converted
 * to numbers only when sent (they are day counts, not money).
 * Local state: validity, followup (strings).
 */
export function DefaultsPanel({ settings }: { settings: Settings }) {
  // Save plumbing from shared.tsx (busy, errors, setErrors for client checks, fatal, run).
  const { busy, errors, setErrors, fatal, run } = useSectionSave();
  // Typed text of the validity-days field.
  const [validity, setValidity] = useState(String(settings.validity_days));
  // Typed text of the follow-up-days field.
  const [followup, setFollowup] = useState(String(settings.followup_days));
  // The document standard (the API sends its standard values when they were never saved).
  const [hours, setHours] = useState(String(settings.quote_validity_hours ?? 24));
  const [piDays, setPiDays] = useState(String(settings.pi_validity_days ?? 5));
  const [advance, setAdvance] = useState(String(settings.payment_advance_pct ?? 30));
  const [moq, setMoq] = useState(settings.moq_text ?? '');
  const [packing, setPacking] = useState(settings.standard_packing ?? '');

  /**
   * Form submit: validate both ranges (setErrors and stop if wrong), otherwise save with run(). @param ev —
   * submit event.
   */
  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const v: Record<string, string> = {};
    if (!inRange(validity, 1, 365)) v.validity_days = s.validityInvalid;
    if (!inRange(followup, 0, 60)) v.followup_days = s.followupInvalid;
    if (!inRange(hours, 1, 720)) v.quote_validity_hours = s.quoteHoursInvalid;
    if (!inRange(piDays, 1, 90)) v.pi_validity_days = s.piDaysInvalid;
    if (!inRange(advance, 0, 100)) v.payment_advance_pct = s.advanceInvalid;
    if (Object.keys(v).length) { setErrors(v); return; }
    await run({
      validity_days: Number(validity), followup_days: Number(followup),
      quote_validity_hours: Number(hours), pi_validity_days: Number(piDays), payment_advance_pct: Number(advance), moq_text: moq.trim(), standard_packing: packing.trim(),
    });
  };

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <p className="text-sm text-fg-secondary">{s.defaultsHelp}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <NumberInput label={s.validityDays} decimals={0} value={validity} onChange={setValidity} error={errors.validity_days} />
        <NumberInput label={s.followupDays} decimals={0} value={followup} onChange={setFollowup} error={errors.followup_days} />
      </div>
      <h3 className="pt-2 text-sm font-semibold text-fg">{s.standardHeading}</h3>
      <p className="text-sm text-fg-secondary">{s.standardHelp}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <NumberInput label={s.quoteHours} decimals={0} value={hours} onChange={setHours} error={errors.quote_validity_hours} />
        <NumberInput label={s.piDays} decimals={0} value={piDays} onChange={setPiDays} error={errors.pi_validity_days} />
        <NumberInput label={s.advancePct} decimals={0} value={advance} onChange={setAdvance} error={errors.payment_advance_pct} hint={s.advanceHint} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label={s.moq} value={moq} onChange={(e) => setMoq(e.target.value)} error={errors.moq_text} maxLength={200} hint={s.leaveEmptyHint} autoComplete="off" />
        <Input label={s.standardPacking} value={packing} onChange={(e) => setPacking(e.target.value)} error={errors.standard_packing} maxLength={200} hint={s.leaveEmptyHint} autoComplete="off" />
      </div>
      <SaveBar busy={busy} fatal={fatal} />
    </form>
  );
}
