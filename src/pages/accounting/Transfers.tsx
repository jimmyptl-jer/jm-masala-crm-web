/**
 * Transfers between own accounts (route `/accounting/transfers`; admin, accounts, auditor reads): money moved between the company's bank and
 * cash accounts. "New transfer" (admin, accounts) posts one journal at once (Dr the receiving account, Cr the paying one).
 * API: GET / POST /accounting/bank/transfers.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, EmptyState, ErrorNote, Input, NumberInput, PageHeader, Select, Sheet, Spinner, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { inr } from '@/lib/accounting';
import { useMoneyAccounts, type Transfer } from '@/lib/banking';
import { hasRoute } from '@/lib/config';
import { date as fmtDate, todayIST } from '@/lib/format';
import { banking as b } from '@/strings/banking';

export default function Transfers() {
  const [open, setOpen] = useState(false);
  const q = useQuery({ queryKey: ['accounting', 'bank', 'transfers'], queryFn: () => api.get<{ data: Transfer[] }>('/accounting/bank/transfers') });
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={b.transfersTitle} subtitle={b.transfersSubtitle} action={hasRoute('POST', '/accounting/bank/transfers') ? <Button onClick={() => setOpen(true)}>{b.newTransfer}</Button> : undefined} />
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : q.data.data.length === 0 ? <EmptyState title={b.noTransfers} /> : (
        <Card className="overflow-hidden">
          <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[760px]">
            <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-semibold text-ink-muted">
              <th className="px-5 py-2.5">{b.date}</th><th className="px-3 py-2.5">{b.fromAccount}</th><th className="px-3 py-2.5">{b.toAccount}</th><th className="px-3 py-2.5">{b.reference}</th><th className="px-3 py-2.5 text-right">{b.amount}</th><th className="px-5 py-2.5">{b.colJournal}</th>
            </tr></thead>
            <tbody className="divide-y divide-line-soft">{q.data.data.map((t) => (
              <tr key={t.id} className="hover:bg-surface-hover">
                <td className="px-5 py-2.5 text-ink">{fmtDate(t.date)}</td>
                <td className="px-3 py-2.5 break-words text-ink">{t.from_account}</td>
                <td className="px-3 py-2.5 break-words text-ink">{t.to_account}</td>
                <td className="px-3 py-2.5 break-words text-ink-secondary">{t.reference ?? ''}{t.narration ? <div className="text-xs text-ink-muted">{t.narration}</div> : null}</td>
                <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-ink">{inr(t.amount)}</td>
                <td className="px-5 py-2.5">{t.journal_id ? <Link to={`/accounting/journals/${t.journal_id}`} className="text-paprika hover:underline">{t.journal_no}</Link> : '—'}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </Card>
      )}
      {open && <TransferSheet onClose={() => setOpen(false)} />}
    </div>
  );
}

function TransferSheet({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const accts = useMoneyAccounts();
  const [f, setF] = useState({ date: todayIST(), from_account_id: '', to_account_id: '', amount: '', reference: '', narration: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: () => api.post('/accounting/bank/transfers', { ...f, reference: f.reference || null, narration: f.narration || null }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['accounting'] }); toast(b.transferSaved); onClose(); },
    onError: (e) => { if (e instanceof ApiError && e.fields) setErrors(e.fields); },
  });
  const list = (accts.data ?? []).filter((a) => a.active);
  const opts = list.map((a) => <option key={a.id} value={a.id}>{a.code} {a.name}</option>);
  return (
    <Sheet open onClose={onClose} title={b.newTransfer} footer={<div className="flex flex-wrap justify-end gap-2"><Button variant="ghost" onClick={onClose}>{b.cancel}</Button><Button loading={save.isPending} onClick={() => save.mutate()}>{b.save}</Button></div>}>
      <div className="space-y-3">
        {save.isError && !(save.error instanceof ApiError && save.error.fields) && <ErrorNote error={save.error} />}
        <Input label={b.date} type="date" value={f.date} error={errors.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        <Select label={b.fromAccount} value={f.from_account_id} error={errors.from_account_id} onChange={(e) => setF({ ...f, from_account_id: e.target.value })}><option value="" />{opts}</Select>
        <Select label={b.toAccount} value={f.to_account_id} error={errors.to_account_id} onChange={(e) => setF({ ...f, to_account_id: e.target.value })}><option value="" />{opts}</Select>
        <NumberInput label={b.amount} value={f.amount} error={errors.amount} onChange={(v) => setF({ ...f, amount: v })} />
        <Input label={b.reference} optional value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} />
        <Input label={b.narration} optional value={f.narration} onChange={(e) => setF({ ...f, narration: e.target.value })} />
      </div>
    </Sheet>
  );
}
