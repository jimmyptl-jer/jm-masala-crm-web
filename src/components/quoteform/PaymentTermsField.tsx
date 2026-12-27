/**
 * The payment-terms field of the PI forms (Edit PI and Record existing PI; owner, 27 Dec 2026): the presets of the deal's type (export or
 * domestic, components/quoteform/model.ts `paymentOptionsFor`) in a dropdown, and "Other…" with a free-text box. A saved text that is not a
 * preset opens under "Other…". The quote form has the same dropdown inline (pages/QuoteForm.tsx). Text only: no amounts here.
 */
import { useState } from 'react';
import { Input, Select } from '@/components/ui';
import type { QuoteType } from '@/lib/types';
import { t } from '@/strings';
import { OTHER, paymentOptionsFor } from './model';

export function PaymentTermsField({ type, label, value, error, onChange, wrapperClassName }: {
  type: QuoteType; label: string; value: string; error?: string; onChange: (v: string) => void; wrapperClassName?: string;
}) {
  const s = t.quoteForm;
  const options = paymentOptionsFor(type);
  // "Other…" chosen on purpose stays open even while its text is empty
  const [otherChosen, setOtherChosen] = useState(false);
  const other = otherChosen || (value !== '' && !options.includes(value));
  return (
    <div className={wrapperClassName ?? 'space-y-3'}>
      <Select label={label} value={other ? OTHER : value} error={other ? undefined : error}
        onChange={(e) => {
          const v = e.target.value;
          // switching to "Other…" keeps a custom text and clears a preset; a preset closes the text box
          if (v === OTHER) { setOtherChosen(true); onChange(options.includes(value) ? '' : value); }
          else { setOtherChosen(false); onChange(v); }
        }}>
        <option value="">{s.paymentChoose}</option>
        {options.map((p) => <option key={p} value={p}>{p}</option>)}
        <option value={OTHER}>{s.paymentOther}</option>
      </Select>
      {other && <Input label={s.paymentOtherLabel} value={value} maxLength={500} error={error} onChange={(e) => onChange(e.target.value)} />}
    </div>
  );
}
