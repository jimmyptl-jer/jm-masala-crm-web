/**
 * One bank account (route `/accounting/banking/:accountId`; admin, accounts, auditor). Two tabs:
 *   Statement lines   the imported lines (filter by status). An unmatched line opens "Reconcile": the journals already in the books with the same
 *                     amount (within 5 days, or with the line's UTR) to match, or posting the line as a bank charge, interest, a transfer or
 *                     another account. Matched lines can be unmatched; a line posted from the statement is undone by an administrator
 *                     (reversal). "Import statement" reads a CSV / .xlsx file, shows the guessed column mapping over the file's first rows,
 *                     and imports (lines already there are skipped).
 *   Reconciliation    the bank reconciliation statement on a date, worked out by the API.
 * API: GET /accounting/bank/:id/lines, POST /accounting/bank/:id/import (?preview=1), GET /accounting/bank/lines/:id/suggestions,
 * POST .../match, .../unmatch, .../post, .../undo, DELETE /accounting/bank/lines/:id, GET /accounting/bank/:id/reconciliation.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AccountPicker } from '@/components/accounting/foundation';
import { Button, Card, ConfirmDialog, EmptyState, ErrorNote, Input, PageHeader, Segmented, Select, Sheet, Spinner, StatusChip, useToast, type StatusTone } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { inr, inrCell, useAccounts } from '@/lib/accounting';
import type { BankLine, ColumnMapping, ImportPreview, ImportResult, Reconciliation, Suggestion } from '@/lib/banking';
import { hasRoute, PROBE_ID } from '@/lib/config';
import { date as fmtDate, todayIST } from '@/lib/format';
import { banking as b } from '@/strings/banking';

const TONE: Record<string, StatusTone> = { unmatched: 'waiting', matched: 'done', posted: 'info' };

export default function BankAccount() {
  const { accountId = '' } = useParams();
  const [tab, setTab] = useState<'lines' | 'reconcile'>('lines');
  const [status, setStatus] = useState<'' | 'unmatched' | 'matched' | 'posted'>('unmatched');
  const [importing, setImporting] = useState(false);
  const [line, setLine] = useState<BankLine | null>(null);
  const q = useQuery({ queryKey: ['accounting', 'bank', 'lines', accountId, status], queryFn: () => api.get<{ account: { code: string; name: string }; data: BankLine[]; counts: Record<string, number> }>(`/accounting/bank/${accountId}/lines${qs({ status: status || undefined })}`) });
  const canImport = hasRoute('POST', `/accounting/bank/${PROBE_ID}/import`);
  const title = q.data ? `${q.data.account.code} ${q.data.account.name}` : b.title;
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={title} subtitle={<Link to={`/accounting/bank-book?account=${accountId}`} className="text-paprika hover:underline">{b.bankBookTitle}</Link>}
        action={canImport ? <Button onClick={() => setImporting(true)}>{b.importStatement}</Button> : undefined} />
      <Segmented value={tab} onChange={setTab} options={[{ value: 'lines', label: b.tabs.lines }, { value: 'reconcile', label: b.tabs.reconcile }]} />
      {tab === 'reconcile' ? <ReconStatement accountId={accountId} /> : (
        <>
          <Segmented value={status} onChange={setStatus} options={[
            { value: 'unmatched', label: `${b.status.unmatched} (${q.data?.counts.unmatched ?? 0})` }, { value: 'matched', label: `${b.status.matched} (${q.data?.counts.matched ?? 0})` },
            { value: 'posted', label: `${b.status.posted} (${q.data?.counts.posted ?? 0})` }, { value: '', label: b.statusAll },
          ]} />
          {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : q.data.data.length === 0 ? <EmptyState title={b.noLines} /> : (
            <Card className="overflow-hidden">
              <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[860px]">
                <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-semibold text-ink-muted">
                  <th className="px-5 py-2.5">{b.colDate}</th><th className="px-3 py-2.5">{b.colDescription}</th><th className="px-3 py-2.5">{b.colRef}</th>
                  <th className="px-3 py-2.5 text-right">{b.colOut}</th><th className="px-3 py-2.5 text-right">{b.colIn}</th><th className="px-3 py-2.5 text-right">{b.colBalance}</th><th className="px-5 py-2.5">{b.colStatus}</th>
                </tr></thead>
                <tbody className="divide-y divide-line-soft">{q.data.data.map((l) => (
                  <tr key={l.id} className="cursor-pointer hover:bg-surface-hover" onClick={() => setLine(l)}>
                    <td className="px-5 py-2.5 text-ink">{fmtDate(l.date)}</td>
                    <td className="px-3 py-2.5 break-words text-ink">{l.description}</td>
                    <td className="px-3 py-2.5 break-words text-ink-secondary">{l.reference ?? ''}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink">{inrCell(l.withdrawal)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink">{inrCell(l.deposit)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink-muted">{l.balance ? inr(l.balance) : ''}</td>
                    <td className="px-5 py-2.5"><span className="flex flex-wrap items-center gap-2"><StatusChip tone={TONE[l.status] ?? 'neutral'}>{b.status[l.status]}</StatusChip>
                      {l.journal_id && <Link onClick={(e) => e.stopPropagation()} to={`/accounting/journals/${l.journal_id}`} className="text-paprika hover:underline">{l.journal_no}</Link>}</span></td>
                  </tr>
                ))}</tbody>
              </table></div>
            </Card>
          )}
        </>
      )}
      {importing && <ImportSheet accountId={accountId} onClose={() => setImporting(false)} />}
      {line && <LineSheet accountId={accountId} line={line} onClose={() => setLine(null)} />}
    </div>
  );
}

function ImportSheet({ accountId, onClose }: { accountId: string; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [m, setM] = useState<ColumnMapping | null>(null);
  const mapQs = (x: ColumnMapping) => qs({
    header_row: x.header_row, date: x.date, description: x.description.join(',') || undefined, debit: x.debit ?? undefined, credit: x.credit ?? undefined,
    amount: x.amount ?? undefined, drcr: x.drcr ?? undefined, balance: x.balance ?? undefined, reference: x.reference ?? undefined, date_format: x.date_format,
  });
  const read = useMutation({
    mutationFn: (x: ColumnMapping | null) => api.putFile<ImportPreview>(`/accounting/bank/${accountId}/import${x ? `${mapQs(x)}&preview=1` : '?preview=1'}`, file!, 'POST'),
    onSuccess: (p) => { setPreview(p); setM(p.mapping); },
  });
  const save = useMutation({
    mutationFn: () => api.putFile<ImportResult>(`/accounting/bank/${accountId}/import${mapQs(m!)}`, file!, 'POST'),
    onSuccess: (r) => { void qc.invalidateQueries({ queryKey: ['accounting'] }); toast(b.imported(r.imported, r.duplicates)); onClose(); },
  });
  const header = preview && m && m.header_row > 0 ? preview.rows[m.header_row - 1] ?? [] : [];
  const width = preview?.rows[0]?.length ?? 0;
  const cols = Array.from({ length: width }, (_, i) => ({ value: String(i), label: b.colN(i, header[i] ?? '') }));
  const pick = (label: string, value: number | null, set: (v: number | null) => void) => (
    <Select label={label} value={value === null ? '' : String(value)} onChange={(e) => set(e.target.value === '' ? null : Number(e.target.value))}>
      <option value="">{b.notUsed}</option>{cols.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
    </Select>
  );
  const upd = (p: Partial<ColumnMapping>) => setM((x) => (x ? { ...x, ...p } : x));
  return (
    <Sheet open onClose={onClose} title={b.importTitle} huge footer={
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>{b.cancel}</Button>
        {preview && m && <Button variant="secondary" loading={read.isPending} onClick={() => read.mutate(m)}>{b.preview}</Button>}
        {preview && m ? <Button loading={save.isPending} disabled={preview.line_count === 0} onClick={() => save.mutate()}>{b.doImport}</Button>
          : <Button loading={read.isPending} disabled={!file} onClick={() => read.mutate(null)}>{b.readFile}</Button>}
      </div>
    }>
      <div className="space-y-4">
        <p className="text-sm text-ink-secondary">{b.importHint}</p>
        <Input label={b.chooseFile} type="file" accept=".csv,.txt,.xlsx" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPreview(null); setM(null); }} />
        {(read.isError || save.isError) && <ErrorNote error={read.error ?? save.error} />}
        {preview && m && (
          <>
            <h3 className="text-[15px] font-bold text-ink">{b.mappingTitle}</h3>
            <p className="text-sm text-ink-muted">{b.mappingHint}</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Select label={b.headerRow} value={String(m.header_row)} onChange={(e) => upd({ header_row: Number(e.target.value) })}>
                <option value="0">{b.noHeader}</option>{preview.rows.slice(0, 40).map((r, i) => <option key={i} value={i + 1}>{`${i + 1}: ${r.filter(Boolean).slice(0, 4).join(' | ')}`.slice(0, 80)}</option>)}
              </Select>
              {pick(b.mDate, m.date, (v) => upd({ date: v ?? 0 }))}
              <Select label={b.dateFormat} value={m.date_format} onChange={(e) => upd({ date_format: e.target.value as ColumnMapping['date_format'] })}>
                {Object.entries(b.dateFormats).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
              {pick(b.mDescription, m.description[0] ?? null, (v) => upd({ description: [v, m.description[1]].filter((x): x is number => x !== null && x !== undefined) }))}
              {pick(b.mDescription2, m.description[1] ?? null, (v) => upd({ description: [m.description[0], v].filter((x): x is number => x !== null && x !== undefined) }))}
              {pick(b.mReference, m.reference, (v) => upd({ reference: v }))}
              {pick(b.mDebit, m.debit, (v) => upd({ debit: v, amount: v !== null ? null : m.amount }))}
              {pick(b.mCredit, m.credit, (v) => upd({ credit: v, amount: v !== null ? null : m.amount }))}
              {pick(b.mBalance, m.balance, (v) => upd({ balance: v }))}
              {pick(b.mAmount, m.amount, (v) => upd({ amount: v, debit: v !== null ? null : m.debit, credit: v !== null ? null : m.credit }))}
              {m.amount !== null && pick(b.mDrcr, m.drcr, (v) => upd({ drcr: v }))}
            </div>
            <p className="text-sm font-bold text-ink">{b.previewLines(preview.line_count, preview.skipped)}</p>
            <h4 className="text-sm font-bold text-ink-muted">{b.readLines}</h4>
            <div className="overflow-x-auto rounded-lg border border-line"><table className="w-full min-w-[640px] text-left text-[13px]">
              <thead><tr className="border-b border-line-strong text-xs text-ink-muted"><th className="px-3 py-2">{b.colDate}</th><th className="px-3 py-2">{b.colDescription}</th><th className="px-3 py-2">{b.colRef}</th><th className="px-3 py-2 text-right">{b.colOut}</th><th className="px-3 py-2 text-right">{b.colIn}</th><th className="px-3 py-2 text-right">{b.colBalance}</th></tr></thead>
              <tbody className="divide-y divide-line-soft">{preview.lines.map((l) => (
                <tr key={l.row}><td className="px-3 py-1.5">{fmtDate(l.date)}</td><td className="px-3 py-1.5 break-words">{l.description}</td><td className="px-3 py-1.5">{l.reference ?? ''}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{inrCell(l.withdrawal)}</td><td className="px-3 py-1.5 text-right tabular-nums">{inrCell(l.deposit)}</td><td className="px-3 py-1.5 text-right tabular-nums">{l.balance ? inr(l.balance) : ''}</td></tr>
              ))}</tbody>
            </table></div>
            <h4 className="text-sm font-bold text-ink-muted">{b.firstRows}</h4>
            <div className="max-h-72 overflow-auto rounded-lg border border-line"><table className="w-full text-left text-xs">
              <tbody className="divide-y divide-line-soft">{preview.rows.slice(0, 30).map((r, i) => (
                <tr key={i} className={i + 1 === m.header_row ? 'bg-paprika-50 font-bold' : ''}><td className="px-2 py-1 text-ink-muted">{i + 1}</td>{r.map((c, k) => <td key={k} className="whitespace-nowrap px-2 py-1">{c}</td>)}</tr>
              ))}</tbody>
            </table></div>
          </>
        )}
      </div>
    </Sheet>
  );
}

function LineSheet({ accountId, line, onClose }: { accountId: string; line: BankLine; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const accounts = useAccounts();
  const [as, setAs] = useState<'bank_charge' | 'interest' | 'transfer' | 'other'>('bank_charge');
  const [counter, setCounter] = useState('');
  const [narration, setNarration] = useState('');
  const [journalId, setJournalId] = useState('');
  const [reason, setReason] = useState('');
  const [revDate, setRevDate] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const sugg = useQuery({ queryKey: ['accounting', 'bank', 'suggest', line.id], queryFn: () => api.get<{ data: Suggestion[] }>(`/accounting/bank/lines/${line.id}/suggestions`), enabled: line.status === 'unmatched' });
  const done = (msg: string) => { void qc.invalidateQueries({ queryKey: ['accounting'] }); toast(msg); onClose(); };
  const match = useMutation({ mutationFn: (id: string) => api.post(`/accounting/bank/lines/${line.id}/match`, { journal_id: id }), onSuccess: () => done(b.matched) });
  const unmatch = useMutation({ mutationFn: () => api.post(`/accounting/bank/lines/${line.id}/unmatch`), onSuccess: () => done(b.unmatched) });
  const post = useMutation({ mutationFn: () => api.post(`/accounting/bank/lines/${line.id}/post`, { as, account_id: as === 'transfer' || as === 'other' ? counter || null : null, narration: narration || null }), onSuccess: () => done(b.posted) });
  const undo = useMutation({ mutationFn: () => api.post(`/accounting/bank/lines/${line.id}/undo`, { reason, date: revDate || null }), onSuccess: () => done(b.unmatched) });
  const del = useMutation({ mutationFn: () => api.del(`/accounting/bank/lines/${line.id}`), onSuccess: () => done(b.deleteLine) });
  const canKeep = hasRoute('POST', `/accounting/bank/lines/${PROBE_ID}/match`);
  const canUndo = hasRoute('POST', `/accounting/bank/lines/${PROBE_ID}/undo`);
  const all = accounts.data?.data ?? [];
  const pickable = as === 'transfer' ? all.filter((a) => (a.group === 'bank' || a.group === 'cash') && a.id !== accountId) : all.filter((a) => a.id !== accountId);
  const err = match.error ?? unmatch.error ?? post.error ?? undo.error ?? del.error;
  return (
    <Sheet open onClose={onClose} title={line.status === 'posted' ? b.undoTitle : b.reconcileTitle} wide>
      <div className="space-y-4">
        <Card className="p-4">
          <div className="flex flex-wrap justify-between gap-2 text-sm">
            <span className="text-ink-muted">{fmtDate(line.date)}</span>
            <span className="font-bold tabular-nums text-ink">{line.deposit !== '0.00' ? `${b.colIn} ${inr(line.deposit)}` : `${b.colOut} ${inr(line.withdrawal)}`}</span>
          </div>
          <p className="mt-1 break-words text-sm text-ink">{line.description}</p>
          {line.reference && <p className="mt-1 break-words text-xs text-ink-muted">{b.colRef}: {line.reference}</p>}
          {line.journal_id && <p className="mt-2 text-sm"><Link to={`/accounting/journals/${line.journal_id}`} className="font-semibold text-paprika hover:underline">{line.journal_no}</Link></p>}
        </Card>
        {err && <ErrorNote error={err} />}
        {line.status === 'unmatched' && (
          <>
            <section className="space-y-2">
              <h3 className="text-[15px] font-bold text-ink">{b.suggestions}</h3>
              <p className="text-xs text-ink-muted">{b.suggestionsHint}</p>
              {sugg.isPending ? <Spinner /> : sugg.isError ? <ErrorNote error={sugg.error} /> : sugg.data.data.length === 0 ? <p className="text-sm text-ink-secondary">{b.noSuggestions}</p> : (
                <ul className="divide-y divide-line-soft rounded-lg border border-line">{sugg.data.data.map((s) => (
                  <li key={s.journal_id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                    <span className="min-w-0 break-words text-sm"><Link to={`/accounting/journals/${s.journal_id}`} className="font-semibold text-paprika hover:underline">{s.no}</Link> <span className="text-ink-muted">{fmtDate(s.date)} · {b.daysApart(s.days_apart)}</span>
                      {s.utr_match && <> <StatusChip tone="done">{b.utrMatch}</StatusChip></>}<br /><span className="text-ink-secondary">{s.narration}</span></span>
                    {canKeep && <Button variant="secondary" loading={match.isPending && match.variables === s.journal_id} onClick={() => match.mutate(s.journal_id)}>{b.match}</Button>}
                  </li>
                ))}</ul>
              )}
              {canKeep && (
                <div className="flex flex-wrap items-end gap-2">
                  <Input wrapperClassName="flex-1 min-w-[14rem]" label={b.journalId} value={journalId} onChange={(e) => setJournalId(e.target.value.trim())} placeholder={b.matchById} />
                  <Button variant="secondary" disabled={!/^[0-9a-f]{24}$/i.test(journalId)} loading={match.isPending && match.variables === journalId} onClick={() => match.mutate(journalId)}>{b.match}</Button>
                </div>
              )}
            </section>
            {canKeep && (
              <section className="space-y-3 border-t border-line pt-4">
                <h3 className="text-[15px] font-bold text-ink">{b.postTitle}</h3>
                <Select label={b.postAs} value={as} onChange={(e) => { setAs(e.target.value as typeof as); setCounter(''); }}>
                  {Object.entries(b.postAsOptions).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </Select>
                {(as === 'transfer' || as === 'other') && <AccountPicker label={b.counterAccount} value={counter} onChange={setCounter} accounts={pickable} />}
                <Input label={b.narration} optional value={narration} onChange={(e) => setNarration(e.target.value)} />
                <div className="flex flex-wrap justify-between gap-2">
                  <Button variant="danger" onClick={() => setConfirmDelete(true)}>{b.deleteLine}</Button>
                  <Button loading={post.isPending} disabled={(as === 'transfer' || as === 'other') && !counter} onClick={() => post.mutate()}>{b.post}</Button>
                </div>
              </section>
            )}
          </>
        )}
        {line.status === 'matched' && canKeep && <div className="flex justify-end"><Button variant="secondary" loading={unmatch.isPending} onClick={() => unmatch.mutate()}>{b.unmatch}</Button></div>}
        {line.status === 'posted' && canUndo && (
          <section className="space-y-3">
            <p className="text-sm text-ink-secondary">{b.undoMsg}</p>
            <Input label={b.reason} value={reason} onChange={(e) => setReason(e.target.value)} />
            <Input label={b.reversalDate} type="date" optional value={revDate} onChange={(e) => setRevDate(e.target.value)} />
            <div className="flex justify-end"><Button variant="danger" disabled={reason.trim().length < 3} loading={undo.isPending} onClick={() => undo.mutate()}>{b.undo}</Button></div>
          </section>
        )}
      </div>
      <ConfirmDialog open={confirmDelete} title={b.deleteLineQ} message={b.deleteLineMsg} confirmLabel={b.deleteLine} danger busy={del.isPending} onConfirm={() => del.mutate()} onClose={() => setConfirmDelete(false)} />
    </Sheet>
  );
}

function ReconStatement({ accountId }: { accountId: string }) {
  const [day, setDay] = useState(todayIST());
  const q = useQuery({ queryKey: ['accounting', 'bank', 'recon', accountId, day], queryFn: () => api.get<Reconciliation>(`/accounting/bank/${accountId}/reconciliation${qs({ date: day })}`) });
  const row = (label: string, value: string, strong = false) => (
    <div className={`flex flex-wrap justify-between gap-2 py-2 ${strong ? 'font-bold text-ink' : 'text-ink-secondary'}`}><span className="min-w-0 break-words">{label}</span><span className="tabular-nums text-ink">{inr(value)}</span></div>
  );
  const items = (list: { key: string; date: string; no: string; text: string; amount: string; to?: string }[]) => list.length > 0 && (
    <ul className="mb-2 ml-3 divide-y divide-line-soft border-l border-line pl-3 text-[13px]">{list.map((x) => (
      <li key={x.key} className="flex flex-wrap justify-between gap-2 py-1"><span className="min-w-0 break-words">{fmtDate(x.date)} {x.to ? <Link to={x.to} className="text-paprika hover:underline">{x.no}</Link> : x.no} <span className="text-ink-muted">{x.text}</span></span><span className="tabular-nums">{inr(x.amount)}</span></li>
    ))}</ul>
  );
  return (
    <div className="space-y-4">
      <Card className="p-3 md:p-4"><Input wrapperClassName="max-w-xs" label={b.reconDate} type="date" value={day} onChange={(e) => setDay(e.target.value || todayIST())} /></Card>
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : (
        <Card className="divide-y divide-line-soft p-4 md:p-5 text-sm">
          {row(b.bookBalance, q.data.book_balance, true)}
          <div>{row(b.addUnpresented, q.data.unpresented.total)}{items(q.data.unpresented.items.map((x) => ({ key: x.journal_id, date: x.date, no: x.no, text: x.narration, amount: x.amount, to: `/accounting/journals/${x.journal_id}` })))}</div>
          <div>{row(b.lessUncredited, q.data.uncredited.total)}{items(q.data.uncredited.items.map((x) => ({ key: x.journal_id, date: x.date, no: x.no, text: x.narration, amount: x.amount, to: `/accounting/journals/${x.journal_id}` })))}</div>
          <div>{row(b.addBankDeposits, q.data.bank_not_in_books.deposits)}{items(q.data.bank_not_in_books.items.filter((x) => x.deposit !== '0.00').map((x) => ({ key: x.id, date: x.date, no: x.reference ?? '', text: x.description, amount: x.deposit })))}</div>
          <div>{row(b.lessBankWithdrawals, q.data.bank_not_in_books.withdrawals)}{items(q.data.bank_not_in_books.items.filter((x) => x.withdrawal !== '0.00').map((x) => ({ key: x.id, date: x.date, no: x.reference ?? '', text: x.description, amount: x.withdrawal })))}</div>
          {row(b.expectedBank, q.data.expected_bank_balance, true)}
          {q.data.statement_balance === null ? <p className="py-2 text-ink-muted">{b.noStatement}</p> : (
            <>
              {row(b.statementBalance, q.data.statement_balance, true)}
              <div className="flex flex-wrap items-center justify-between gap-2 py-2"><span className="font-bold text-ink">{b.difference}</span>
                {q.data.difference === '0.00' ? <StatusChip tone="done">{b.reconciled}</StatusChip> : <span className="font-bold tabular-nums text-danger">{inr(q.data.difference)}</span>}</div>
            </>
          )}
          <p className="pt-2 text-xs text-ink-muted">{b.printHint}</p>
        </Card>
      )}
    </div>
  );
}
