/**
 * Settings › Accounting and Settings › Banking (administrators; accounting part A, 23 Dec 2026).
 *  - AccountingPanel: the "post to the books automatically" switch (Settings `accounting.auto_post`, off by default), with the warning that
 *    the opening balances come first. Saves through PUT /settings (only this key changes).
 *    Below it (administrators, 24 Dec 2026) the supplier payment approval limit, Settings `accounting.payment_approval_above`: a supplier
 *    payment above it waits for an administrator; empty = never. API: GET / PUT /accounting/payment-settings.
 *  - BankingPanel: the company's bank accounts as ledger accounts of group 'bank' (codes 1050-01, 1050-02 … given by the API), with bank,
 *    account number, IFSC, branch and currency (INR, USD or EUR); add, rename, change details, deactivate. None pre-filled. A bank's opening balance is a line
 *    of the opening journal (Accounting › Opening balances), not stored here. Accounts staff see the banks in Accounting › Chart of accounts.
 *    API: GET /accounting/accounts?group=bank, POST /accounting/accounts, PATCH /accounting/accounts/:id.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CurrencySelect } from '@/components/CurrencySelect';
import { Button, EmptyState, ErrorNote, Input, NumberInput, Sheet, Spinner, StatusChip, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { drCr, type AccountRow, type BankDetails } from '@/lib/accounting';
import { hasRoute } from '@/lib/config';
import type { Settings } from '@/lib/types';
import { t } from '@/strings';
import { acc } from '@/strings/accounting';
import { useSectionSave } from './shared';

const S = acc.settings;

export function AccountingPanel({ settings }: { settings: Settings }) {
  const { busy, fatal, run } = useSectionSave();
  const on = settings.accounting?.auto_post === true;
  return (
    <div className="space-y-3">
      <label className="flex min-h-11 items-start gap-3 text-sm text-ink">
        <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-paprika" checked={on} disabled={busy} onChange={(e) => void run({ accounting: { auto_post: e.target.checked } })} />
        <span className="min-w-0 flex-1"><b>{S.autoPost}</b><br /><span className="text-ink-muted">{S.autoPostHint}</span></span>
      </label>
      <p role="note" className="rounded-xl border border-warning-bg bg-warning-bg p-3 text-sm text-warning-ink">{S.autoPostWarning} <Link to="/accounting/opening-balances" className="font-bold underline">{acc.nav.opening}</Link></p>
      {fatal !== null && <ErrorNote error={fatal} />}
      {hasRoute('PUT', '/accounting/payment-settings') && <PaymentLimit />}
    </div>
  );
}

/** The supplier payment approval limit (maker-checker): empty = no payment waits. The API checks and stores the amount. */
function PaymentLimit() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['accounting', 'payment-settings'], queryFn: () => api.get<{ payment_approval_above: string | null }>('/accounting/payment-settings') });
  const [v, setV] = useState<string | null>(null);
  const value = v ?? q.data?.payment_approval_above ?? '';
  const save = useMutation({
    mutationFn: () => api.put<{ payment_approval_above: string | null }>('/accounting/payment-settings', { payment_approval_above: value === '' ? null : value }),
    onSuccess: (r) => { qc.setQueryData(['accounting', 'payment-settings'], r); setV(null); toast(S.paymentLimitSaved); },
  });
  if (q.isPending) return <Spinner />;
  if (q.isError) return <ErrorNote error={q.error} onRetry={() => void q.refetch()} />;
  const fieldError = save.error instanceof ApiError ? save.error.fields?.payment_approval_above : undefined;
  return (
    <form className="space-y-2 border-t border-line-soft pt-3" noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate(); }}>
      <NumberInput label={S.paymentLimit} hint={S.paymentLimitHint} optional value={value} onChange={setV} error={fieldError} wrapperClassName="max-w-xs" />
      {save.isError && !fieldError && <ErrorNote error={save.error} />}
      <Button type="submit" variant="secondary" loading={save.isPending} disabled={v === null}>{S.paymentLimitSave}</Button>
    </form>
  );
}

export function BankingPanel() {
  const q = useQuery({ queryKey: ['accounting', 'accounts', 'banks'], queryFn: () => api.get<{ data: AccountRow[] }>('/accounting/accounts?group=bank') });
  const [editing, setEditing] = useState<AccountRow | 'new' | null>(null);
  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-secondary">{S.bankingHint}</p>
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : q.data.data.length === 0 ? <EmptyState title={S.noBanks} /> : (
        <ul className="divide-y divide-line-soft rounded-xl border border-line">
          {q.data.data.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="break-words text-[14.5px] font-bold text-ink">{b.code} {b.name} {!b.active && <StatusChip tone="neutral">{acc.accounts.inactive}</StatusChip>}</p>
                <p className="break-words text-[13px] text-ink-muted">{[b.bank?.bank_name, b.bank?.account_no, b.bank?.ifsc, b.bank?.branch, b.bank?.currency].filter(Boolean).join(' · ')}</p>
                <p className="text-[13px] text-ink-muted">{acc.balance}: {drCr(b.balance_dr, b.balance_cr)}</p>
              </div>
              <Button variant="ghost" onClick={() => setEditing(b)}>{acc.accounts.edit}</Button>
            </li>
          ))}
        </ul>
      )}
      <Button variant="secondary" onClick={() => setEditing('new')}>{S.addBank}</Button>
      {editing && <BankSheet bank={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function BankSheet({ bank, onClose }: { bank: AccountRow | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState(bank?.name ?? '');
  const [d, setD] = useState<BankDetails>(bank?.bank ?? { bank_name: '', account_no: '', ifsc: '', branch: '', currency: 'INR' });
  const [active, setActive] = useState(bank?.active ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [fatal, setFatal] = useState<unknown>(null);
  const body = { name: name.trim(), bank: { bank_name: d.bank_name.trim(), account_no: d.account_no.trim(), ifsc: (d.ifsc ?? '').trim().toUpperCase() || null, branch: (d.branch ?? '').trim() || null, currency: d.currency } };
  const save = useMutation({
    mutationFn: () => (bank ? api.patch(`/accounting/accounts/${bank.id}`, { ...body, active }) : api.post('/accounting/accounts', { ...body, group: 'bank' })),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['accounting'] }); toast(S.bankSaved); onClose(); },
    onError: (e) => { if (e instanceof ApiError && e.fields) setErrors(e.fields); else setFatal(e); },
  });
  const submit = (ev: FormEvent) => { ev.preventDefault(); setErrors({}); setFatal(null); save.mutate(); };
  return (
    <Sheet open onClose={onClose} title={bank ? S.editBank : S.addBank}
      footer={<div className="flex flex-wrap justify-end gap-2"><Button variant="ghost" onClick={onClose}>{t.common.cancel}</Button><Button type="submit" form="bank-form" loading={save.isPending}>{acc.accounts.save}</Button></div>}>
      <form id="bank-form" onSubmit={submit} className="space-y-3" noValidate>
        <Input label={S.ledgerName} hint={S.ledgerNameHint} value={name} onChange={(e) => setName(e.target.value)} error={errors.name} maxLength={120} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label={S.bankName} value={d.bank_name} onChange={(e) => setD({ ...d, bank_name: e.target.value })} error={errors['bank.bank_name']} maxLength={100} />
          <Input label={S.accountNo} value={d.account_no} onChange={(e) => setD({ ...d, account_no: e.target.value })} error={errors['bank.account_no']} maxLength={34} inputMode="numeric" />
          <Input label={S.ifsc} value={d.ifsc ?? ''} onChange={(e) => setD({ ...d, ifsc: e.target.value.toUpperCase() })} error={errors['bank.ifsc']} maxLength={11} optional />
          <Input label={S.branch} value={d.branch ?? ''} onChange={(e) => setD({ ...d, branch: e.target.value })} error={errors['bank.branch']} maxLength={100} optional />
          <CurrencySelect label={S.currency} value={d.currency} error={errors['bank.currency']} onChange={(c) => setD({ ...d, currency: (c ?? 'INR') as BankDetails['currency'] })} />
        </div>
        {bank && <label className="inline-flex min-h-11 items-center gap-2 text-sm text-ink-secondary"><input type="checkbox" className="h-4 w-4 accent-paprika" checked={active} onChange={(e) => setActive(e.target.checked)} />{acc.accounts.fActive}</label>}
        {fatal !== null && <ErrorNote error={fatal} />}
      </form>
    </Sheet>
  );
}
