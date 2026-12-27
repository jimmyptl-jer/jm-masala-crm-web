/**
 * The Deal margin card of the deal page (owner, 24 Dec 2026: "for the order put the purchase rate, expense and sell rate, not all the
 * complex stuff"; rules jm-masala-crm/docs/ORDER-PROFITABILITY.md "Deal margin (simple view)"). For admin, accounts and the auditor
 * (lib/roles.ts canReadBooks; the API refuses everyone else). One row per PI line (product, kg, sell ₹/kg, purchase ₹/kg), what the buyer
 * is charged on top, the expense list and the totals: sales, purchase, expenses, profit, margin %, profit per kg. Every figure comes from
 * the API; nothing is worked out here. Edit (admin, accounts, `canEdit`): a ₹/kg box per line, prefilled with the rate in use, and the
 * expense rows (what + ₹); Save replaces both. The detailed costing stays one link away ("Full costing ›").
 * API: GET / PUT /orders/:id/deal-margin.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, ErrorNote, Input, NumberInput, Spinner, errorMessage, useToast } from '@/components/ui';
import { ApiError, api } from '@/lib/api';
import { dateTime, kgs, money, moneyShort } from '@/lib/format';
import { dealMargin as s } from '@/strings/dealMargin';

/** GET /orders/:id/deal-margin. Rupees, 2-place text; null = not known. */
export interface DealMarginT {
  order_id: string; currency: string; editable: boolean;
  fx: { rate: string | null; source: 'pi' | 'today' | null };
  lines: { line: number; product: string; grade: string | null; unit: string; kg: string | null; sell_rate_per_kg: string | null; sell_amount: string | null; purchase_rate_per_kg: string | null; purchase_source: 'order' | 'lot' | 'quote' | null; purchase_amount: string | null }[];
  discount: string | null;
  charged: { label: string; amount: string | null } | null;
  expenses: { id: string; label: string; amount: string }[];
  totals: { kg: string | null; sales: string | null; charged: string | null; purchase: string | null; expenses: string; total_cost: string | null; profit: string | null; margin_pct: string | null; profit_per_kg: string | null };
  missing: number[];
  warnings: string[];
  updated_at: string | null;
  updated_by_name: string | null;
}

/** A rupee rate per kg with its paise ('210.5' -> '₹210.50'); '—' when not known. */
const perKg = (v: string | null) => (v === null ? '—' : `${v.startsWith('-') ? '-' : ''}₹${money(v.replace(/^-/, ''), 'INR', { symbol: false })}`);
const neg = (v: string | null) => !!v && v.startsWith('-');

/** @param props.orderId the order. @param props.canEdit may change the rates and expenses (admin, accounts). @param props.fullCostingTo the detailed costing page. */
export function DealMarginCard({ orderId, canEdit, fullCostingTo }: { orderId: string; canEdit: boolean; fullCostingTo: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const key = ['deal-margin', orderId];
  const q = useQuery({ queryKey: key, queryFn: () => api.get<DealMarginT>(`/orders/${orderId}/deal-margin`) });
  const [form, setForm] = useState<null | { rates: Record<number, string>; expenses: { label: string; amount: string }[] }>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: (body: unknown) => api.put<DealMarginT>(`/orders/${orderId}/deal-margin`, body),
    onSuccess: (data) => { qc.setQueryData(key, data); void qc.invalidateQueries({ queryKey: key }); setForm(null); setFields({}); toast(s.saved); },
    onError: (e) => { if (e instanceof ApiError && e.fields) setFields(e.fields); toast(errorMessage(e), 'error'); },
  });

  const header = (d: DealMarginT | null) => (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <h2 className="text-base font-bold text-ink">{s.title}</h2>
        <p className="mt-0.5 text-xs text-ink-muted">{s.subtitle}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Link to={fullCostingTo} className="text-[13px] font-semibold text-paprika hover:underline">{s.fullCosting}</Link>
        {d && canEdit && d.editable && !form && (
          <Button variant="secondary" onClick={() => { setFields({}); setForm({ rates: Object.fromEntries(d.lines.map((l) => [l.line, l.purchase_source === 'order' ? l.purchase_rate_per_kg ?? '' : ''])), expenses: d.expenses.map((e) => ({ label: e.label, amount: e.amount })) }); }}>{s.edit}</Button>
        )}
      </div>
    </div>
  );

  if (q.isPending) return <Card className="p-4 md:px-5 md:py-[18px]">{header(null)}<div className="mt-3"><Spinner /></div></Card>;
  if (q.isError || !q.data) return <Card className="p-4 md:px-5 md:py-[18px]">{header(null)}<div className="mt-3"><ErrorNote error={q.error} onRetry={() => void q.refetch()} /></div></Card>;
  const d = q.data;

  const submit = () => {
    if (!form) return;
    setFields({});
    save.mutate({
      // every PI line, in order, so a field error `purchase.N.*` names line N; a line not sold by weight sends no rate
      purchase: d.lines.map((l) => ({ line: l.line, rate_per_kg: l.kg === null ? null : (form.rates[l.line] ?? '').trim() || null })),
      expenses: form.expenses.map((e) => ({ label: e.label.trim(), amount: e.amount.trim() })),
    });
  };
  const setExpense = (i: number, patch: Partial<{ label: string; amount: string }>) => form && setForm({ ...form, expenses: form.expenses.map((e, k) => (k === i ? { ...e, ...patch } : e)) });

  return (
    <Card className="p-4 md:px-5 md:py-[18px]">
      {header(d)}
      {d.currency !== 'INR' && d.fx.source === 'pi' && d.fx.rate && <p className="mt-2 text-xs text-ink-muted">{s.fxPi(d.fx.rate)}</p>}
      {d.warnings.length > 0 && <ul className="mt-2 space-y-1 text-xs text-warning-ink">{d.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}

      {/* the PI lines: product and kg, then sell and purchase per kg (three columns that fit a 360 px phone) */}
      <ul className="mt-3 divide-y divide-line">
        {d.lines.map((l, i) => (
          <li key={l.line} className="py-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <span className="min-w-0 break-words text-sm font-semibold text-ink">{l.product}{l.grade ? ` · ${l.grade}` : ''}</span>
              <span className="text-xs tabular-nums text-ink-muted">{l.kg === null ? s.notByWeight : kgs(l.kg, true)}</span>
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-3 text-sm">
              <div>
                <div className="text-xs font-medium text-ink-muted">{s.colSell}</div>
                <div className="tabular-nums text-ink">{perKg(l.sell_rate_per_kg)}</div>
              </div>
              {form && l.kg !== null ? (
                <NumberInput label={s.purchaseRate} value={form.rates[l.line] ?? ''} hint={l.purchase_source === 'lot' || l.purchase_source === 'quote' ? s.blankUses(perKg(l.purchase_rate_per_kg), l.purchase_source === 'lot' ? s.fromLot : s.fromQuote) : undefined} error={fields[`purchase.${i}.rate_per_kg`] ?? fields[`purchase.${i}.line`]} onChange={(v) => setForm({ ...form, rates: { ...form.rates, [l.line]: v } })} />
              ) : (
                <div>
                  <div className="text-xs font-medium text-ink-muted">{s.colPurchase}</div>
                  <div className="tabular-nums text-ink">{perKg(l.purchase_rate_per_kg)}{(l.purchase_source === 'quote' || l.purchase_source === 'lot') && <span className="ml-1.5 text-xs text-ink-muted">({l.purchase_source === 'lot' ? s.fromLot : s.fromQuote})</span>}</div>
                </div>
              )}
            </div>
          </li>
        ))}
        {d.discount && (
          <li className="flex items-baseline justify-between gap-3 py-2.5 text-sm"><span className="text-ink-muted">{s.discount}</span><span className="tabular-nums text-ink">-{moneyShort(d.discount)}</span></li>
        )}
        {d.charged && (
          <li className="flex items-baseline justify-between gap-3 py-2.5 text-sm"><span className="text-ink-muted">{d.charged.label} <span className="text-xs">({s.chargedHint})</span></span><span className="tabular-nums text-ink">{moneyShort(d.charged.amount)}</span></li>
        )}
      </ul>

      {/* the expenses: a plain list of what + rupees */}
      <h3 className="mt-4 text-sm font-semibold text-ink">{s.expenses}</h3>
      {form ? (
        <div className="mt-2 space-y-3">
          {form.expenses.map((e, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_9rem_auto]">
              <Input label={s.expenseWhat} placeholder={s.expenseWhatPlaceholder} maxLength={80} value={e.label} error={fields[`expenses.${i}.label`]} wrapperClassName="col-span-2 sm:col-span-1" onChange={(ev) => setExpense(i, { label: ev.target.value })} />
              <NumberInput label={s.expenseAmount} value={e.amount} error={fields[`expenses.${i}.amount`]} onChange={(v) => setExpense(i, { amount: v })} />
              <Button variant="ghost" aria-label={s.removeExpense} className="mb-0.5" onClick={() => setForm({ ...form, expenses: form.expenses.filter((_, k) => k !== i) })}><Trash2 className="h-4 w-4" /></Button>
            </div>
          ))}
          {fields.expenses && <p className="text-xs text-danger-ink">{fields.expenses}</p>}
          {form.expenses.length < 30 && <Button variant="secondary" onClick={() => setForm({ ...form, expenses: [...form.expenses, { label: '', amount: '' }] })}><Plus className="h-4 w-4" />{s.addExpense}</Button>}
          <div className="flex flex-wrap gap-2 border-t border-line pt-3">
            <Button loading={save.isPending} onClick={submit}>{s.save}</Button>
            <Button variant="ghost" disabled={save.isPending} onClick={() => { setForm(null); setFields({}); }}>{s.cancel}</Button>
          </div>
        </div>
      ) : d.expenses.length === 0 ? <p className="mt-1 text-sm text-ink-muted">{s.noExpenses}</p> : (
        <ul className="mt-1 divide-y divide-line">{d.expenses.map((e) => (
          <li key={e.id} className="flex items-baseline justify-between gap-3 py-2 text-sm"><span className="min-w-0 break-words text-ink">{e.label}</span><span className="tabular-nums text-ink">{moneyShort(e.amount)}</span></li>
        ))}</ul>
      )}

      {/* the totals, from the API */}
      <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3 text-sm sm:grid-cols-3">
        <div><dt className="text-xs font-medium text-ink-muted">{s.sales}</dt><dd className="break-words tabular-nums text-ink">{moneyShort(d.totals.sales)}</dd></div>
        <div><dt className="text-xs font-medium text-ink-muted">{s.purchase}</dt><dd className="break-words tabular-nums text-ink">{moneyShort(d.totals.purchase)}</dd></div>
        <div><dt className="text-xs font-medium text-ink-muted">{s.expensesTotal}</dt><dd className="break-words tabular-nums text-ink">{moneyShort(d.totals.expenses)}</dd></div>
        <div><dt className="text-xs font-medium text-ink-muted">{s.profit}</dt><dd className={clsx('break-words font-bold tabular-nums', neg(d.totals.profit) ? 'text-danger-ink' : 'text-ink')}>{moneyShort(d.totals.profit)}</dd></div>
        <div><dt className="text-xs font-medium text-ink-muted">{s.margin}</dt><dd className={clsx('break-words font-bold tabular-nums', neg(d.totals.margin_pct) ? 'text-danger-ink' : 'text-ink')}>{d.totals.margin_pct === null ? '—' : `${d.totals.margin_pct}%`}</dd></div>
        <div><dt className="text-xs font-medium text-ink-muted">{s.perKg}</dt><dd className={clsx('break-words tabular-nums', neg(d.totals.profit_per_kg) ? 'text-danger-ink' : 'text-ink')}>{perKg(d.totals.profit_per_kg)}</dd></div>
      </dl>
      {d.missing.length > 0 && <p className="mt-2 text-xs text-ink-muted">{s.missing}</p>}
      {!d.editable && canEdit && <p className="mt-2 text-xs text-ink-muted">{s.cancelled}</p>}
      {d.updated_by_name && d.updated_at && <p className="mt-2 text-xs text-ink-muted">{s.updated(d.updated_by_name, dateTime(d.updated_at))}</p>}
    </Card>
  );
}
