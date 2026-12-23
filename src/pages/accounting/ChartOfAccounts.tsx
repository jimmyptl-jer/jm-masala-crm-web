/**
 * Chart of accounts (route `/accounting/accounts`; admin, accounts, auditor). Every ledger account with its balance on the chosen day (Dr or
 * Cr), filtered by type and search text; inactive accounts on request. A row opens the account's ledger. Administrators add an account and
 * edit one (name, active, group of a hand-made account, bank details of a bank); a system account can only be renamed (the API decides).
 * Bank accounts are added in Settings › Banking. API: GET /accounting/accounts?date=, POST /accounting/accounts, PATCH /accounting/accounts/:id.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { FilterBar } from '@/components/accounting/foundation';
import { Button, Card, Chip, EmptyState, ErrorNote, Input, PageHeader, Segmented, Select, Sheet, Spinner, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { drCr, inrCell, useAccounts, type AccountRow } from '@/lib/accounting';
import { todayIST } from '@/lib/format';
import { t } from '@/strings';
import { acc } from '@/strings/accounting';

const a = acc.accounts;
const TYPES = ['asset', 'liability', 'equity', 'income', 'expense'] as const;
/** The groups of each type (the API fixes the type from the group). Banks are added in Settings › Banking. */
const GROUPS_BY_TYPE: Record<(typeof TYPES)[number], string[]> = {
  asset: ['cash', 'receivable', 'supplier_advance', 'inventory', 'tax_input', 'tds_receivable', 'prepaid', 'fixed_asset', 'accumulated_depreciation', 'other_current_asset'],
  liability: ['payable', 'customer_advance', 'tax_output', 'tds_payable', 'commission_payable', 'outstanding_expense', 'loan', 'other_current_liability'],
  equity: ['capital', 'retained_earnings'],
  income: ['sales', 'other_income', 'fx_gain'],
  expense: ['cogs', 'purchase', 'direct_expense', 'selling_expense', 'indirect_expense', 'finance_expense', 'depreciation', 'fx_loss', 'stock_loss'],
};
const typeOfGroup = (g: string) => TYPES.find((t) => GROUPS_BY_TYPE[t].includes(g)) ?? 'asset';

export default function ChartOfAccounts() {
  const { isAdmin } = useAuth();
  const [date, setDate] = useState(todayIST());
  const [type, setType] = useState<'all' | (typeof TYPES)[number]>('all');
  const [q, setQ] = useState('');
  const [inactive, setInactive] = useState(false);
  const [editing, setEditing] = useState<AccountRow | 'new' | null>(null);
  const query = useAccounts(date);
  const rows = useMemo(() => (query.data?.data ?? []).filter((r) =>
    (inactive || r.active) && (type === 'all' || r.type === type) && (!q.trim() || `${r.code} ${r.name}`.toLowerCase().includes(q.trim().toLowerCase()))), [query.data, inactive, type, q]);

  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={a.title} subtitle={a.subtitle} action={isAdmin ? <Button onClick={() => setEditing('new')}>{a.add}</Button> : undefined} />
      <FilterBar>
        <Input label={acc.asOf} type="date" value={date} onChange={(e) => setDate(e.target.value || todayIST())} />
        <Input label={a.search} value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="inline-flex min-h-11 items-center gap-2 text-sm text-ink-secondary"><input type="checkbox" className="h-4 w-4 accent-paprika" checked={inactive} onChange={(e) => setInactive(e.target.checked)} />{a.showInactive}</label>
      </FilterBar>
      <Segmented value={type} onChange={setType} options={[{ value: 'all', label: acc.all }, ...TYPES.map((t) => ({ value: t, label: acc.types[t] ?? t }))]} />
      {query.isPending ? <Spinner /> : query.isError ? <ErrorNote error={query.error} onRetry={() => void query.refetch()} /> : rows.length === 0 ? <EmptyState title={a.empty} /> : (
        <Card className="overflow-hidden">
          <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[760px]">
            <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted">
              <th className="px-3 py-2.5 md:pl-5">{acc.code}</th><th className="px-3 py-2.5">{acc.name}</th><th className="px-3 py-2.5">{acc.group}</th>
              <th className="px-3 py-2.5 text-right">{acc.dr}</th><th className="px-3 py-2.5 text-right">{acc.cr}</th>{isAdmin && <th className="px-3 py-2.5 md:pr-5"><span className="sr-only">{a.edit}</span></th>}
            </tr></thead>
            <tbody className="divide-y divide-line-soft">{rows.map((r) => (
              <tr key={r.id} className="hover:bg-surface-hover">
                <td className="px-3 py-2.5 tabular-nums text-ink md:pl-5">{r.code}</td>
                <td className="px-3 py-2.5">
                  <Link to={`/accounting/ledger/${r.id}`} title={a.openLedger} className="break-words font-bold text-paprika hover:underline">{r.name}</Link>
                  <span className="ml-2 inline-flex flex-wrap gap-1 align-middle">
                    {r.locked && <span title={a.systemHint}><Chip><Lock className="mr-1 inline h-3 w-3" aria-hidden />{a.system}</Chip></span>}
                    {!r.active && <Chip tone="danger">{a.inactive}</Chip>}
                  </span>
                  {r.bank && <p className="mt-0.5 break-words text-xs text-ink-muted">{[r.bank.bank_name, r.bank.account_no, r.bank.ifsc, r.bank.currency].filter(Boolean).join(' · ')}</p>}
                </td>
                <td className="px-3 py-2.5 text-ink-secondary">{acc.types[r.type]} · {a.groups[r.group] ?? r.group}</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-ink">{inrCell(r.balance_dr)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-ink">{inrCell(r.balance_cr)}</td>
                {isAdmin && <td className="px-3 py-2.5 text-right md:pr-5"><Button variant="ghost" onClick={() => setEditing(r)} aria-label={`${a.edit} ${r.code} ${r.name}`}>{a.edit}</Button></td>}
              </tr>
            ))}</tbody>
          </table></div>
        </Card>
      )}
      {editing && <AccountSheet account={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

/** Add or edit an account (administrators). New: code, name, type, group, parent. Edit: name, active and group (hand-made accounts only). */
function AccountSheet({ account, onClose }: { account: AccountRow | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [code, setCode] = useState(account?.code ?? '');
  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<(typeof TYPES)[number]>(account ? typeOfGroup(account.group) : 'expense');
  const [group, setGroup] = useState(account?.group ?? 'indirect_expense');
  const [parent, setParent] = useState(account?.parent_code ?? '');
  const [active, setActive] = useState(account?.active ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: () => account
      ? api.patch(`/accounting/accounts/${account.id}`, { name: name.trim(), ...(account.locked ? {} : { active, ...(account.group === 'bank' ? {} : { group }), parent_code: parent.trim() || null }) })
      : api.post('/accounting/accounts', { code: code.trim(), name: name.trim(), group, parent_code: parent.trim() || null }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['accounting'] }); toast(account ? a.saved : a.created); onClose(); },
    onError: (e) => { if (e instanceof ApiError && e.fields) setErrors(e.fields); else setErrors({ _: e instanceof Error ? e.message : String(e) }); },
  });
  const submit = (ev: FormEvent) => { ev.preventDefault(); setErrors({}); save.mutate(); };
  const lockedGroup = !!account && (account.locked || account.group === 'bank');
  return (
    <Sheet open onClose={onClose} title={account ? a.formTitleEdit : a.formTitleNew}
      footer={<div className="flex flex-wrap justify-end gap-2"><Button variant="ghost" onClick={onClose}>{t.common.cancel}</Button><Button type="submit" form="account-form" loading={save.isPending}>{a.save}</Button></div>}>
      <form id="account-form" onSubmit={submit} className="space-y-3" noValidate>
        {account?.locked && <p className="text-sm text-ink-muted">{a.systemHint}</p>}
        {!account && <Input label={a.fCode} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} error={errors.code} hint={a.fCodeHint} maxLength={30} />}
        <Input label={a.fName} value={name} onChange={(e) => setName(e.target.value)} error={errors.name} maxLength={120} />
        {!lockedGroup && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label={a.fType} value={type} onChange={(e) => { const t = e.target.value as (typeof TYPES)[number]; setType(t); setGroup(GROUPS_BY_TYPE[t][0]!); }}>
              {TYPES.map((t) => <option key={t} value={t}>{acc.types[t]}</option>)}
            </Select>
            <Select label={a.fGroup} value={group} onChange={(e) => setGroup(e.target.value)} error={errors.group}>
              {GROUPS_BY_TYPE[type].map((g) => <option key={g} value={g}>{a.groups[g] ?? g}</option>)}
            </Select>
          </div>
        )}
        {!account?.locked && <Input label={a.fParent} value={parent} onChange={(e) => setParent(e.target.value.toUpperCase())} error={errors.parent_code} optional maxLength={30} />}
        {account && !account.locked && (
          <label className="inline-flex min-h-11 items-center gap-2 text-sm text-ink-secondary"><input type="checkbox" className="h-4 w-4 accent-paprika" checked={active} onChange={(e) => setActive(e.target.checked)} />{a.fActive}</label>
        )}
        {account && <p className="text-sm text-ink-muted">{acc.balance}: {drCr(account.balance_dr, account.balance_cr)}</p>}
        {errors._ && <ErrorNote error={new Error(errors._)} />}
      </form>
    </Sheet>
  );
}
