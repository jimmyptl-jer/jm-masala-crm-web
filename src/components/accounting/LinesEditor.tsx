/**
 * The lines editor of the manual journal form and the opening balances (accounting part A): one card per line with the account, a debit or
 * a credit, an optional party (a buyer or a supplier, for debtors and creditors) and a line note; add and remove lines. Under the lines the
 * LIVE balance from the API (POST /accounting/journals/check, 400 ms after typing stops): debits, credits, the difference and whether it
 * balances. The web never adds the amounts itself. Field errors from the API arrive as `lines.<i>.<field>`.
 */
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SearchSelect } from '@/components/SearchSelect';
import { Button, Card, NumberInput, Select, StatusChip, Input } from '@/components/ui';
import { AccountPicker } from '@/components/accounting/foundation';
import { api } from '@/lib/api';
import { inr, type Account, type BalanceCheck } from '@/lib/accounting';
import { hasRoute } from '@/lib/config';
import { useBuyers } from '@/lib/hooks';
import { acc } from '@/strings/accounting';

export interface EditLine { key: number; account_id: string; debit: string; credit: string; narration: string; party_kind: '' | 'buyer' | 'supplier'; party_id: string }
let seq = 0;
export const blankLine = (): EditLine => ({ key: ++seq, account_id: '', debit: '', credit: '', narration: '', party_kind: '', party_id: '' });

/** The lines as the API takes them. */
export const linesBody = (lines: EditLine[]) => lines.map((l) => ({
  account_id: l.account_id || null, debit: l.debit || null, credit: l.credit || null, narration: l.narration.trim() || null,
  party: l.party_kind && l.party_id ? { kind: l.party_kind, id: l.party_id } : null,
}));

/** The API's live totals of the lines typed so far (debounced). */
export function useBalanceCheck(lines: EditLine[]) {
  const body = lines.map((l) => ({ account_id: l.account_id || null, debit: l.debit || null, credit: l.credit || null }));
  const key = JSON.stringify(body);
  const [debounced, setDebounced] = useState(key);
  useEffect(() => { const id = window.setTimeout(() => setDebounced(key), 400); return () => window.clearTimeout(id); }, [key]);
  return useQuery({
    queryKey: ['accounting', 'journal-check', debounced],
    queryFn: () => api.post<BalanceCheck>('/accounting/journals/check', { lines: JSON.parse(debounced) as unknown[] }),
    enabled: hasRoute('POST', '/accounting/journals/check') && lines.some((l) => l.debit || l.credit),
    placeholderData: (prev) => prev,
  });
}

export function LinesEditor({ lines, onChange, accounts, errors, parties = true }: {
  lines: EditLine[]; onChange: (lines: EditLine[]) => void; accounts: Account[]; errors: Record<string, string>; parties?: boolean;
}) {
  const f = acc.form;
  const buyers = useBuyers({});
  const suppliers = useQuery({
    queryKey: ['accounting', 'suppliers', 'active'],
    queryFn: () => api.get<{ data: { id: string; name: string }[] }>('/accounting/suppliers?show=active').then((r) => r.data),
    enabled: parties && hasRoute('GET', '/accounting/suppliers'),
  });
  const set = (i: number, patch: Partial<EditLine>) => onChange(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const err = (i: number, k: string) => errors[`lines.${i}.${k}`];
  return (
    <div className="space-y-3">
      {lines.map((l, i) => (
        <Card key={l.key} className="space-y-3 p-3 md:p-4">
          <div className="grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <AccountPicker label={`${acc.account} ${i + 1}`} value={l.account_id} onChange={(v) => set(i, { account_id: v })} accounts={accounts} error={err(i, 'account_id')} />
            <NumberInput label={acc.debit} value={l.debit} onChange={(v) => set(i, { debit: v, ...(v ? { credit: '' } : {}) })} error={err(i, 'debit')} inputMode="decimal" />
            <NumberInput label={acc.credit} value={l.credit} onChange={(v) => set(i, { credit: v, ...(v ? { debit: '' } : {}) })} error={err(i, 'credit')} inputMode="decimal" />
          </div>
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,2fr)_auto] md:items-end">
            {parties ? (
              <>
                <Select label={acc.party} value={l.party_kind} onChange={(e) => set(i, { party_kind: e.target.value as EditLine['party_kind'], party_id: '' })} optional>
                  <option value="">{acc.opening.noParty}</option>
                  <option value="buyer">{acc.opening.buyer}</option>
                  {hasRoute('GET', '/accounting/suppliers') && <option value="supplier">{acc.opening.supplier}</option>}
                </Select>
                {l.party_kind ? (
                  <SearchSelect label={l.party_kind === 'buyer' ? acc.opening.buyer : acc.opening.supplier} value={l.party_id} onChange={(v) => set(i, { party_id: v })}
                    options={l.party_kind === 'buyer' ? (buyers.data ?? []).map((b) => ({ value: b.id, label: b.company_name })) : (suppliers.data ?? []).map((s) => ({ value: s.id, label: s.name }))}
                    error={err(i, 'party.id') ?? err(i, 'party')} />
                ) : <div className="hidden md:block" />}
              </>
            ) : null}
            <Input label={f.lineNarration} value={l.narration} onChange={(e) => set(i, { narration: e.target.value })} optional maxLength={300} wrapperClassName={parties ? '' : 'md:col-span-3'} />
            <Button variant="ghost" aria-label={`${f.removeLine} ${i + 1}`} disabled={lines.length <= 1} onClick={() => onChange(lines.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" aria-hidden /></Button>
          </div>
        </Card>
      ))}
      {errors.lines && <p role="alert" className="text-sm font-bold text-danger-ink">{errors.lines}</p>}
      <Button variant="secondary" onClick={() => onChange([...lines, blankLine()])}><Plus className="h-4 w-4" aria-hidden />{f.addLine}</Button>
    </div>
  );
}

/** The API's live totals: debits, credits, difference and Balanced / Not balanced. */
export function BalanceBar({ check, pending }: { check: BalanceCheck | undefined; pending: boolean }) {
  const f = acc.form;
  return (
    <Card className="flex flex-wrap items-center gap-x-6 gap-y-2 p-3 md:p-4" >
      <div aria-live="polite" className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <span className="text-sm text-ink-muted">{f.debits} <b className="tabular-nums text-ink">{check ? inr(check.debit) : '—'}</b></span>
        <span className="text-sm text-ink-muted">{f.credits} <b className="tabular-nums text-ink">{check ? inr(check.credit) : '—'}</b></span>
        <span className="text-sm text-ink-muted">{f.difference} <b className="tabular-nums text-ink">{check ? inr(check.difference) : '—'}{check?.heavier ? ` ${check.heavier === 'debit' ? acc.dr : acc.cr}` : ''}</b></span>
        {pending ? <span className="text-sm text-ink-muted">{f.checking}</span> : check ? <StatusChip tone={check.balanced ? 'done' : 'overdue'}>{check.balanced ? f.balanced : f.unbalanced}</StatusChip> : null}
      </div>
      <p className="w-full text-xs text-ink-muted">{f.balanceHint}</p>
    </Card>
  );
}
