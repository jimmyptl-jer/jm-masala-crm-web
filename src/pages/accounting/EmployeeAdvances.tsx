/**
 * Employee advances (route `/accounting/employee-advances`; admin, accounts, auditor reads): money given to an employee ahead of spending,
 * with what is settled by expense vouchers paid from it, what came back and what is still open (all from the API). "Give advance" posts at
 * once (Dr 1410 Advances to Employees, Cr bank / cash); "Money returned" posts the return. Settling against bills is done with an expense
 * voucher "Paid from: Employee advance". API: GET / POST /accounting/employee-advances, POST /accounting/employee-advances/:id/return.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, Card, EmptyState, ErrorNote, Input, NumberInput, PageHeader, Select, Sheet, Spinner, StatusChip, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { inr } from '@/lib/accounting';
import { useMoneyAccounts, type Advance } from '@/lib/banking';
import { hasRoute, PROBE_ID } from '@/lib/config';
import { date as fmtDate, todayIST } from '@/lib/format';
import { expenses as x } from '@/strings/expenses';

export default function EmployeeAdvances() {
  const [open, setOpen] = useState(true);
  const [giving, setGiving] = useState(false);
  const [returning, setReturning] = useState<Advance | null>(null);
  const q = useQuery({ queryKey: ['accounting', 'employee-advances', open ? 'open' : 'all'], queryFn: () => api.get<{ data: Advance[] }>(`/accounting/employee-advances${open ? '?open=true' : ''}`) });
  const canReturn = hasRoute('POST', `/accounting/employee-advances/${PROBE_ID}/return`);
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={x.advTitle} subtitle={x.advSubtitle} action={hasRoute('POST', '/accounting/employee-advances') ? <Button onClick={() => setGiving(true)}>{x.newAdvance}</Button> : undefined} />
      <label className="inline-flex min-h-10 items-center gap-2 text-sm text-ink-secondary"><input type="checkbox" className="h-4 w-4 accent-paprika" checked={open} onChange={(e) => setOpen(e.target.checked)} />{x.onlyOpen}</label>
      <p className="text-sm text-ink-muted">{x.settleHint}</p>
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : q.data.data.length === 0 ? <EmptyState title={x.noAdvances} /> : (
        <Card className="overflow-hidden">
          <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[820px]">
            <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-semibold text-ink-muted">
              <th className="px-5 py-2.5">{x.colEmployee}</th><th className="px-3 py-2.5">{x.colDate}</th><th className="px-3 py-2.5 text-right">{x.colAmount}</th><th className="px-3 py-2.5 text-right">{x.colSettled}</th>
              <th className="px-3 py-2.5 text-right">{x.colReturned}</th><th className="px-3 py-2.5 text-right">{x.colOpen}</th><th className="px-5 py-2.5" />
            </tr></thead>
            <tbody className="divide-y divide-line-soft">{q.data.data.map((a) => (
              <tr key={a.id} className="hover:bg-surface-hover">
                <td className="px-5 py-2.5"><span className="break-words font-semibold text-ink">{a.employee.name}</span><div className="break-words text-xs text-ink-muted">{a.paid_account}{a.journal_no ? ` · ${a.journal_no}` : ''}{a.narration ? ` · ${a.narration}` : ''}</div>
                  {a.vouchers.length > 0 && <div className="break-words text-xs text-ink-muted">{a.vouchers.map((v) => `${v.no} ${inr(v.total)}`).join(', ')}</div>}</td>
                <td className="px-3 py-2.5 text-ink">{fmtDate(a.date)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-ink">{inr(a.amount)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-ink">{inr(a.settled)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-ink">{inr(a.returned)}</td>
                <td className="px-3 py-2.5 text-right">{Number(a.outstanding) > 0 ? <StatusChip tone="waiting">{inr(a.outstanding)}</StatusChip> : <StatusChip tone="done">{inr(a.outstanding)}</StatusChip>}</td>
                <td className="px-5 py-2.5 text-right">{canReturn && Number(a.outstanding) > 0 && <Button variant="secondary" onClick={() => setReturning(a)}>{x.returnMoney}</Button>}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </Card>
      )}
      {giving && <AdvanceSheet onClose={() => setGiving(false)} />}
      {returning && <AdvanceSheet advance={returning} onClose={() => setReturning(null)} />}
    </div>
  );
}

function AdvanceSheet({ advance, onClose }: { advance?: Advance; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const money = useMoneyAccounts();
  const [f, setF] = useState({ date: todayIST(), employee_name: '', amount: '', account: '', narration: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: () => advance
      ? api.post(`/accounting/employee-advances/${advance.id}/return`, { date: f.date, amount: f.amount, account_id: f.account })
      : api.post('/accounting/employee-advances', { date: f.date, employee_name: f.employee_name, amount: f.amount, paid_account_id: f.account, narration: f.narration || null }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['accounting'] }); toast(advance ? x.returnSaved : x.advanceSaved); onClose(); },
    onError: (e) => { if (e instanceof ApiError && e.fields) setErrors(e.fields); },
  });
  const list = (money.data ?? []).filter((a) => a.active);
  return (
    <Sheet open onClose={onClose} title={advance ? `${x.returnMoney}: ${advance.employee.name}` : x.newAdvance}
      footer={<div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>{x.cancel}</Button><Button loading={save.isPending} onClick={() => save.mutate()}>{x.save}</Button></div>}>
      <div className="space-y-3">
        {save.isError && !(save.error instanceof ApiError && save.error.fields) && <ErrorNote error={save.error} />}
        <Input label={x.date} type="date" value={f.date} error={errors.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        {!advance && <Input label={x.employee} value={f.employee_name} error={errors.employee_name} onChange={(e) => setF({ ...f, employee_name: e.target.value })} />}
        <NumberInput label={x.amount} hint={advance ? `${x.colOpen}: ${inr(advance.outstanding)}` : undefined} value={f.amount} error={errors.amount} onChange={(v) => setF({ ...f, amount: v })} />
        <Select label={advance ? x.returnTo : x.paidFromAccount} value={f.account} error={errors.paid_account_id ?? errors.account_id} onChange={(e) => setF({ ...f, account: e.target.value })}>
          <option value="" />{list.map((a) => <option key={a.id} value={a.id}>{a.code} {a.name}</option>)}
        </Select>
        {!advance && <Input label={x.narration} optional value={f.narration} onChange={(e) => setF({ ...f, narration: e.target.value })} />}
      </div>
    </Sheet>
  );
}
