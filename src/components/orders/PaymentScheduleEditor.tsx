/**
 * The payment schedule editor in the PI form (24 Dec 2026): 1 to 6 stages, each a name, a percentage, when it falls due (on confirmation,
 * before loading, against documents, after arrival, on a date) and the days after that or the date. A PI with no saved schedule shows
 * the one the API reads from the payment terms (it follows the terms as they are typed); changing a stage makes it the PI's own, and
 * "Use the payment terms instead" goes back. The amounts and the percentage total come from the API's preview
 * (POST /orders/:id/pi/schedule/preview, on the saved PI total): nothing is added up here. The API checks the stages again on save.
 * @param props.onChange — undefined: leave the schedule as it is; null: none (read from the terms); a list: save these stages.
 */
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, Input, Select } from '@/components/ui';
import { api } from '@/lib/api';
import { moneyShort } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { PAYMENT_TRIGGERS, TRIGGERS_WITH_DAYS, type PaymentStage, type PaymentTrigger, type SchedulePreview } from '@/lib/paymentSchedule';
import { paymentSchedule as s } from '@/strings/paymentSchedule';

interface Row { label: string; pct: string; trigger: PaymentTrigger; due_days: string; due_date: string }
const toRow = (x: PaymentStage): Row => ({ label: x.label, pct: x.pct, trigger: x.trigger, due_days: x.due_days == null ? '' : String(x.due_days), due_date: x.due_date ?? '' });
const toStage = (r: Row): PaymentStage => ({
  label: r.label.trim(), pct: r.pct.trim(), trigger: r.trigger,
  due_days: TRIGGERS_WITH_DAYS.includes(r.trigger) && r.due_days.trim() !== '' ? Number(r.due_days) : null,
  due_date: r.trigger === 'on_date' ? r.due_date || null : null,
});

export function PaymentScheduleEditor({ orderId, initial, saved, paymentTerms, fields, onChange }: {
  orderId: string; initial: PaymentStage[]; saved: boolean; paymentTerms: string; fields: Record<string, string>;
  onChange: (v: PaymentStage[] | null | undefined) => void;
}) {
  const [custom, setCustom] = useState(saved);
  const [rows, setRows] = useState<Row[]>(() => initial.map(toRow));
  const body = custom ? { payment_schedule: rows.map(toStage) } : { payment_schedule: null, payment_terms: paymentTerms.trim() || null };
  const debounced = useDebounced(JSON.stringify(body), 400);
  const preview = useQuery({
    queryKey: ['orders', orderId, 'schedule-preview', debounced], staleTime: 30_000, retry: false,
    queryFn: () => api.post<SchedulePreview>(`/orders/${orderId}/pi/schedule/preview`, JSON.parse(debounced) as object),
  });
  const p = preview.data;
  // while the schedule follows the payment terms, show the stages the API read from them
  useEffect(() => { if (!custom && p?.from_terms) setRows(p.stages.map(toRow)); }, [custom, p]);
  useEffect(() => { onChange(custom ? rows.map(toStage) : saved ? null : undefined); }, [custom, rows, saved, onChange]);

  const edit = (i: number, patch: Partial<Row>) => { setCustom(true); setRows((xs) => xs.map((r, j) => (j === i ? { ...r, ...patch } : r))); };
  const add = () => { setCustom(true); setRows((xs) => [...xs, { label: '', pct: '', trigger: 'against_documents', due_days: '', due_date: '' }]); };
  const remove = (i: number) => { setCustom(true); setRows((xs) => xs.filter((_, j) => j !== i)); };
  const amounts = p && p.stages.length === rows.length ? p.stages.map((x) => moneyShort(x.amount, p.currency)) : null;

  return (
    <fieldset className="space-y-2 rounded-lg border border-line p-3">
      <legend className="px-1 text-sm font-bold text-ink">{s.editorTitle}</legend>
      <p className="text-xs text-ink-muted">{custom ? s.editorSaved : s.editorFromTerms}</p>
      {rows.map((r, i) => (
        <div key={i} className="space-y-2 rounded-lg border border-line-soft bg-surface-muted p-2">
          <div className="flex items-start gap-2">
            <Input label={s.stageN(i + 1)} wrapperClassName="min-w-0 flex-1" maxLength={60} placeholder={s.labelHint} value={r.label} error={fields[`payment_schedule.${i}.label`]} onChange={(e) => edit(i, { label: e.target.value })} />
            <Button type="button" variant="ghost" className="mt-6 shrink-0 px-2 text-danger-ink" aria-label={s.removeStage(i + 1)} disabled={rows.length <= 1} onClick={() => remove(i)}><Trash2 className="h-4 w-4" aria-hidden /></Button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Input label={s.pct} inputMode="decimal" value={r.pct} error={fields[`payment_schedule.${i}.pct`]} onChange={(e) => edit(i, { pct: e.target.value })} />
            <Select label={s.trigger} wrapperClassName="sm:col-span-2" value={r.trigger} error={fields[`payment_schedule.${i}.trigger`]} onChange={(e) => edit(i, { trigger: e.target.value as PaymentTrigger })}>
              {PAYMENT_TRIGGERS.map((t) => <option key={t} value={t}>{s.triggers[t]}</option>)}
            </Select>
            {r.trigger === 'on_date'
              ? <Input label={s.dueDate} type="date" value={r.due_date} error={fields[`payment_schedule.${i}.due_date`]} onChange={(e) => edit(i, { due_date: e.target.value })} />
              : TRIGGERS_WITH_DAYS.includes(r.trigger)
                ? <Input label={s.days} hint={s.daysHint} inputMode="numeric" value={r.due_days} error={fields[`payment_schedule.${i}.due_days`]} onChange={(e) => edit(i, { due_days: e.target.value })} />
                : <div />}
          </div>
          <div className="flex flex-wrap justify-between gap-2 text-xs text-ink-muted">
            <span className="min-w-0 break-words">{p?.stages[i]?.due_text ?? ''}</span>
            <span className="font-semibold tabular-nums text-ink">{amounts?.[i] ?? '—'}</span>
          </div>
        </div>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={p && !p.balanced ? 'text-sm font-bold text-danger-ink' : 'text-sm text-ink-muted'}>{p ? s.pctTotal(p.pct_total) : ''}{p && !p.balanced ? ` · ${s.pctMustBe100}` : ''}</span>
        <div className="flex flex-wrap gap-2">
          {custom && <Button type="button" variant="ghost" onClick={() => setCustom(false)}>{s.useTerms}</Button>}
          <Button type="button" variant="secondary" disabled={rows.length >= 6} onClick={add}><Plus className="h-4 w-4" aria-hidden />{s.addStage}</Button>
        </div>
      </div>
      {fields.payment_schedule && <p role="alert" className="text-xs font-bold text-danger-ink">{fields.payment_schedule}</p>}
      {p && <p className="text-xs text-ink-muted">{s.amountsOnSaved(moneyShort(p.total, p.currency))}</p>}
    </fieldset>
  );
}
