/**
 * Suppliers (route `/accounting/suppliers`; admin, accounts, auditor). The supplier master of the books (part C): list with search and
 * "show inactive"; admin and accounts add and change suppliers in a sheet (`SupplierSheet`, also used by the supplier page). A row opens
 * the supplier page (ledger, open bills). API: GET/POST /accounting/suppliers, PATCH /accounting/suppliers/:id.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { Button, Card, EmptyState, ErrorNote, Input, PageHeader, Spinner, Textarea, Sheet, errorMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { fieldErrors, useSuppliers, type Supplier } from '@/lib/purchases';
import { canKeepBooks } from '@/lib/roles';
import { pur } from '@/strings/purchases';

const s = pur.suppliers;

export function SupplierSheet({ supplier, onClose, onSaved }: { supplier?: Supplier; onClose: () => void; onSaved: (x: Supplier) => void }) {
  const [f, setF] = useState({
    name: supplier?.name ?? '', gstin: supplier?.gstin ?? '', pan: supplier?.pan ?? '', state: supplier?.state ?? '', state_code: supplier?.state_code ?? '',
    address: supplier?.address ?? '', phone: supplier?.phone ?? '', email: supplier?.email ?? '', tds_section: supplier?.tds_section ?? '', notes: supplier?.notes ?? '',
    account_name: supplier?.bank?.account_name ?? '', bank_name: supplier?.bank?.bank_name ?? '', account_no: supplier?.bank?.account_no ?? '', ifsc: supplier?.bank?.ifsc ?? '', branch: supplier?.bank?.branch ?? '',
    active: supplier?.active ?? true,
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () => {
      const t = (v: string) => v.trim() || null;
      const body = {
        name: f.name.trim(), gstin: t(f.gstin), pan: t(f.pan), state: t(f.state), state_code: t(f.state_code), address: t(f.address), phone: t(f.phone), email: t(f.email),
        tds_section: t(f.tds_section), notes: t(f.notes), active: f.active,
        bank: { account_name: t(f.account_name), bank_name: t(f.bank_name), account_no: t(f.account_no), ifsc: t(f.ifsc), branch: t(f.branch) },
      };
      return supplier ? api.patch<Supplier>(`/accounting/suppliers/${supplier.id}`, body) : api.post<Supplier>('/accounting/suppliers', body);
    },
    onSuccess: onSaved,
    onError: (e) => { setError(errorMessage(e)); setErrs(fieldErrors(e)); },
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <Sheet open onClose={onClose} title={supplier ? s.edit : s.add} footer={<Button className="w-full" loading={save.isPending} onClick={() => { setError(null); setErrs({}); save.mutate(); }}>{pur.common.save}</Button>}>
      <div className="space-y-3">
        <Input label={s.name} value={f.name} error={errs.name} onChange={set('name')} />
        <Input label={s.gstin} optional value={f.gstin} error={errs.gstin} hint={s.gstinHint} onChange={set('gstin')} />
        <div className="grid grid-cols-2 gap-2">
          <Input label={s.state} optional value={f.state} error={errs.state} onChange={set('state')} />
          <Input label={s.stateCode} optional inputMode="numeric" maxLength={2} value={f.state_code} error={errs.state_code} onChange={set('state_code')} />
        </div>
        <p className="text-xs text-ink-muted">{s.stateCodeHint}</p>
        <Input label={s.pan} optional value={f.pan} error={errs.pan} onChange={set('pan')} />
        <Textarea label={s.address} optional rows={2} value={f.address} error={errs.address} onChange={set('address')} />
        <div className="grid grid-cols-2 gap-2">
          <Input label={s.phone} optional value={f.phone} error={errs.phone} onChange={set('phone')} />
          <Input label={s.email} optional type="email" value={f.email} error={errs.email} onChange={set('email')} />
        </div>
        <Input label={s.tds} optional value={f.tds_section} error={errs.tds_section} hint={s.tdsHint} onChange={set('tds_section')} />
        <fieldset className="space-y-2 rounded-lg border border-line p-3">
          <legend className="px-1 text-[12.5px] font-bold text-ink-muted">{s.bank}</legend>
          <Input label={s.accountName} optional value={f.account_name} onChange={set('account_name')} />
          <div className="grid grid-cols-2 gap-2">
            <Input label={s.bankName} optional value={f.bank_name} onChange={set('bank_name')} />
            <Input label={s.branch} optional value={f.branch} onChange={set('branch')} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input label={s.accountNo} optional value={f.account_no} error={errs['bank.account_no']} onChange={set('account_no')} />
            <Input label={s.ifsc} optional value={f.ifsc} error={errs['bank.ifsc']} onChange={set('ifsc')} />
          </div>
        </fieldset>
        <Textarea label={s.notes} optional rows={2} value={f.notes} onChange={set('notes')} />
        {supplier && <label className="inline-flex min-h-10 items-center gap-2 text-sm text-ink-secondary"><input type="checkbox" className="h-4 w-4 accent-paprika" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />{s.active}</label>}
        {error && <p role="alert" className="text-sm text-danger-ink">{error}</p>}
      </div>
    </Sheet>
  );
}

export default function Suppliers() {
  const { role } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [all, setAll] = useState(false);
  const [adding, setAdding] = useState(false);
  const list = useSuppliers(all ? 'all' : 'active', q.trim());
  const write = canKeepBooks(role);
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={s.title} subtitle={s.subtitle} action={write ? <Button onClick={() => setAdding(true)}>{s.add}</Button> : undefined} />
      <div className="flex flex-wrap items-end gap-3">
        <Input label={pur.common.search} value={q} onChange={(e) => setQ(e.target.value)} wrapperClassName="min-w-[14rem] flex-1 md:flex-none" />
        <label className="inline-flex min-h-11 items-center gap-2 text-sm text-ink-secondary"><input type="checkbox" className="h-4 w-4 accent-paprika" checked={all} onChange={(e) => setAll(e.target.checked)} />{s.showInactive}</label>
      </div>
      {list.isPending ? <Spinner /> : list.isError ? <ErrorNote error={list.error} onRetry={() => void list.refetch()} /> : list.data.data.length === 0 ? <EmptyState title={s.empty} /> : (
        <Card className="overflow-hidden">
          <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[720px]">
            <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted">
              <th className="px-3 py-2.5 md:pl-5">{s.name}</th><th className="px-3 py-2.5">{s.gstin}</th><th className="px-3 py-2.5">{s.state}</th><th className="px-3 py-2.5">{s.phone}</th><th className="px-3 py-2.5 md:pr-5">{s.tds}</th>
            </tr></thead>
            <tbody className="divide-y divide-line-soft">{list.data.data.map((x) => (
              <tr key={x.id} className="hover:bg-surface-hover">
                <td className="px-3 py-2.5 md:pl-5"><Link to={`/accounting/suppliers/${x.id}`} className="break-words font-bold text-paprika hover:underline">{x.name}</Link>{!x.active && <span className="ml-2 text-xs text-ink-muted">{s.inactive}</span>}</td>
                <td className="px-3 py-2.5 tabular-nums text-ink-secondary">{x.gstin ?? '—'}</td>
                <td className="px-3 py-2.5 text-ink-secondary">{[x.state, x.state_code].filter(Boolean).join(' · ') || '—'}</td>
                <td className="px-3 py-2.5 text-ink-secondary">{x.phone ?? '—'}</td>
                <td className="px-3 py-2.5 text-ink-secondary md:pr-5">{x.tds_section ?? '—'}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </Card>
      )}
      {!write && <p className="text-xs text-ink-muted">{pur.common.readOnly}</p>}
      {adding && <SupplierSheet onClose={() => setAdding(false)} onSaved={() => { setAdding(false); void qc.invalidateQueries({ queryKey: ['accounting', 'suppliers'] }); toast(pur.common.saved); }} />}
    </div>
  );
}
