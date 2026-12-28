/**
 * The Profitability section of an order (owner, 23 Dec 2026; rules jm-masala-crm/docs/ORDER-PROFITABILITY.md), on
 * /accounting/profitability/orders/:id (since 24 Dec 2026 the deal page shows the simple Deal margin card and links here as "Full costing"). Only for admin, accounts and the auditor (lib/roles.ts canReadBooks; the API refuses everyone else).
 * Shows the API's figures only (nothing is worked out here): the tiles (sales value, total cost, net profit, margin), the sub-tabs (P&L summary,
 * Purchase, Processing, Quality & Lab, Logistics, Other expenses, Buyer recoveries, Estimated vs actual), the cost lines with their state in
 * the books, the lines read from the journals (read-only), the lots "included in COGS", what stops the financial close, the snapshots.
 * Actions for admin and accounts (canKeepBooks): add / edit a cost (with the API's preview of its effect), attach bills, import a posted
 * voucher or bill, allocate one cost across orders, accept open items, close; reopen for administrators. Print / PDF and Excel for all three.
 * API: GET /orders/:id/profitability and the routes under it, /profitability/categories, /profitability/allocations*.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { FileSpreadsheet, Paperclip, Plus, Printer } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '@/auth/AuthProvider';
import { CurrencySelect } from '@/components/CurrencySelect';
import { Button, Card, ConfirmDialog, ErrorNote, Input, Select, Sheet, Spinner, StatGrid, StatTile, TableWrap, Textarea, errorMessage, useToast } from '@/components/ui';
import { ApiError, api } from '@/lib/api';
import { printHtml } from '@/lib/browserPrint';
import { hasRoute, PROBE_ID } from '@/lib/config';
import { date, dateTime, kgs, moneyShort } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { canKeepBooks, isAdmin as isAdminRole } from '@/lib/roles';
import { GROUP_TAB, type AllocationOrder, type CostCategory, type CostLine, type ImportCandidate, type Levels, type OrderProfitT, type ProfitPreview } from '@/lib/profitability';
import { profitability as p } from '@/strings/profitability';

type Tab = keyof typeof p.tabs;
const TABS = Object.keys(p.tabs) as Tab[];
const SUMMARY_ROWS: (keyof Levels)[] = ['net_sales', 'cogs', 'gross_profit', 'direct_costs', 'selling_costs', 'contribution', 'overhead', 'other_income', 'net_profit', 'total_cost', 'margin_pct', 'markup_pct', 'profit_per_kg', 'profit_per_mt'];
const pct = (v: string | null) => (v === null ? '—' : `${v}%`);
const cell = (k: keyof Levels, v: string | null) => (k === 'margin_pct' || k === 'markup_pct' ? pct(v) : moneyShort(v));
const th = 'border-b-[1.5px] border-line-strong px-2 py-2 text-xs font-bold text-ink-muted';
const td = 'border-b border-line-soft px-2 py-2 text-[13.5px]';

export function OrderProfitability({ orderId }: { orderId: string }) {
  const { role } = useAuth();
  const keep = canKeepBooks(role) && hasRoute('POST', `/orders/${PROBE_ID}/profitability/lines`);
  const admin = isAdminRole(role);
  const qc = useQueryClient();
  const toast = useToast();
  const key = ['profitability', orderId];
  const q = useQuery({ queryKey: key, queryFn: () => api.get<OrderProfitT>(`/orders/${orderId}/profitability`) });
  const [tab, setTab] = useState<Tab>('summary');
  const [sheet, setSheet] = useState<null | { kind: 'line'; line: CostLine | null } | { kind: 'import' } | { kind: 'allocate' } | { kind: 'accept'; key: string; message: string } | { kind: 'reopen' } | { kind: 'close' }>(null);
  const [closeNote, setCloseNote] = useState('');
  const done = (data: OrderProfitT, msg: string) => { qc.setQueryData(key, data); void qc.invalidateQueries({ queryKey: ['profitability'] }); toast(msg); setSheet(null); };
  const act = useMutation({
    mutationFn: (a: { call: () => Promise<OrderProfitT>; msg: string }) => a.call().then((d) => ({ d, msg: a.msg })),
    onSuccess: ({ d, msg }) => done(d, msg),
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  if (q.isPending) return <Card className="p-4"><Spinner /></Card>;
  if (q.isError || !q.data) return <Card className="p-4"><ErrorNote error={q.error} onRetry={() => void q.refetch()} /></Card>;
  const d = q.data;
  const isClosed = d.sheet.status === 'closed';
  const canEdit = keep && !isClosed;
  const print = () => api.get<{ html: string }>(`/orders/${orderId}/profitability/document`).then((r) => printHtml(r.html, `Profitability ${d.order.order_no}`)).catch((e) => toast(errorMessage(e), 'error'));
  const excel = () => void api.download(`/orders/${orderId}/profitability/export.xlsx`, `profitability-${d.order.order_no.replace(/[^A-Za-z0-9-]+/g, '-')}.xlsx`).catch((e) => toast(errorMessage(e), 'error'));
  const linesOf = (t: Tab) => d.lines.filter((l) => GROUP_TAB[l.group] === t);
  const booksOf = (t: Tab) => d.books.filter((b) => b.group !== 'revenue' && GROUP_TAB[b.group] === t);

  return (
    <Card className="space-y-4 p-4 md:px-[22px] md:py-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="break-words text-base font-bold text-ink md:text-[17px]">{p.title} · {d.order.order_no}</h2>
          <p className="mt-0.5 break-words text-[13px] text-ink-muted">{p.subtitle}{d.order.net_kg ? ` · ${p.netKg(kgs(d.order.net_kg))}` : ''}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canEdit && <Button onClick={() => setSheet({ kind: 'line', line: null })}><Plus className="h-4 w-4" aria-hidden />{p.addLine}</Button>}
          {canEdit && <Button variant="secondary" onClick={() => setSheet({ kind: 'import' })}>{p.importBtn}</Button>}
          {canEdit && <Button variant="secondary" onClick={() => setSheet({ kind: 'allocate' })}>{p.allocate}</Button>}
          <Button variant="secondary" onClick={() => void print()}><Printer className="h-4 w-4" aria-hidden />{p.print}</Button>
          <Button variant="secondary" onClick={excel}><FileSpreadsheet className="h-4 w-4" aria-hidden />{p.excel}</Button>
        </div>
      </div>

      <StatGrid label={p.title}>
        <StatTile label={p.tiles.sales} value={moneyShort(d.tiles.sales_value)} sub={p.tiles.basis[d.tiles.basis]} />
        <StatTile label={p.tiles.cost} value={moneyShort(d.tiles.total_cost)} />
        <StatTile label={p.tiles.profit} value={moneyShort(d.tiles.net_profit)} tone={d.tiles.net_profit.startsWith('-') ? 'danger' : 'default'} />
        <StatTile label={p.tiles.margin} value={pct(d.tiles.margin_pct)} />
      </StatGrid>

      {isClosed && <p className="rounded-lg bg-success-bg px-3 py-2 text-sm font-semibold text-success-ink">{p.closed(d.sheet.snapshot_version, d.sheet.closed_by, d.sheet.closed_at ? dateTime(d.sheet.closed_at) : '')}</p>}
      {[...d.alerts.map((a) => ({ k: a.kind, m: a.message, danger: true })), ...d.warnings.map((w, i) => ({ k: `w${i}`, m: w, danger: false }))].map((a) => (
        <p key={a.k} className={clsx('break-words rounded-lg px-3 py-2 text-sm font-semibold', a.danger ? 'bg-danger-bg text-danger-ink' : 'bg-warning-bg text-warning-ink')}>{a.m}</p>
      ))}

      <div role="tablist" aria-label={p.title} className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={clsx('min-h-11 shrink-0 rounded-lg px-3 text-sm font-bold', tab === t ? 'bg-paprika-50 text-paprika' : 'text-ink-secondary hover:bg-surface-hover')}>{p.tabs[t]}</button>
        ))}
      </div>

      {tab === 'summary' && <Summary d={d} />}
      {(tab === 'purchase' || tab === 'processing' || tab === 'quality' || tab === 'logistics' || tab === 'other') && (
        <div className="space-y-4">
          <LineList lines={linesOf(tab)} orderId={orderId} canEdit={canEdit} onEdit={(l) => setSheet({ kind: 'line', line: l })} onChanged={(x) => done(x, p.saved)} />
          <Books rows={booksOf(tab)} />
          {tab === 'purchase' && <Lots d={d} />}
          {tab === 'logistics' && d.buyer_paid.lines.length > 0 && (
            <section>
              <h3 className="text-sm font-bold text-ink">{p.buyerPaid} · {moneyShort(d.buyer_paid.total)}</h3>
              <LineList lines={d.buyer_paid.lines} orderId={orderId} canEdit={false} onEdit={() => undefined} onChanged={() => undefined} />
            </section>
          )}
        </div>
      )}
      {tab === 'recoveries' && (
        <div className="space-y-3">
          <dl className="grid grid-cols-3 gap-2 text-sm">
            {([[p.recoverable, d.recoveries.recoverable], [p.recovered, d.recoveries.recovered], [p.outstanding, d.recoveries.outstanding]] as const).map(([k, v]) => <div key={k}><dt className="text-xs font-bold text-ink-muted">{k}</dt><dd className="font-bold tabular-nums text-ink">{moneyShort(v)}</dd></div>)}
          </dl>
          {d.recoveries.from_vouchers !== '0.00' && <p className="text-sm text-ink-secondary">{p.fromVouchers}: <span className="font-bold tabular-nums text-ink">{moneyShort(d.recoveries.from_vouchers)}</span></p>}
          <LineList lines={d.recoveries.lines} orderId={orderId} canEdit={canEdit} onEdit={(l) => setSheet({ kind: 'line', line: l })} onChanged={(x) => done(x, p.saved)} />
          <Vouchers rows={d.vouchers} />
          <Books rows={d.recoveries.books} />
        </div>
      )}
      {tab === 'compare' && <Compare d={d} />}

      <Budget d={d} orderId={orderId} canEdit={canEdit} onSaved={(x) => done(x, p.saved)} />

      <section className="space-y-2 border-t border-line-soft pt-3">
        <h3 className="text-sm font-bold text-ink">{p.blockersTitle}</h3>
        {d.blockers.length === 0 ? <p className="text-sm text-ink-muted">{p.blockersNone}</p> : (
          <ul className="divide-y divide-line-soft">{d.blockers.map((b) => (
            <li key={b.key} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <div className="min-w-0 break-words">
                <div className={b.accepted ? 'text-ink-muted line-through' : 'text-ink'}>{b.message}</div>
                {b.accepted && <div className="text-xs text-ink-muted">{p.accepted(b.accepted.by, b.accepted.note)}</div>}
              </div>
              {canEdit && (b.accepted
                ? <Button variant="ghost" loading={act.isPending} onClick={() => act.mutate({ call: () => api.post(`/orders/${orderId}/profitability/accept`, { key: b.key, note: null }), msg: p.saved })}>{p.withdraw}</Button>
                : <Button variant="secondary" onClick={() => setSheet({ kind: 'accept', key: b.key, message: b.message })}>{p.accept}</Button>)}
            </li>
          ))}</ul>
        )}
        <div className="flex flex-wrap gap-2">
          {canEdit && <Button onClick={() => setSheet({ kind: 'close' })}>{p.close}</Button>}
          {isClosed && admin && hasRoute('POST', `/orders/${PROBE_ID}/profitability/reopen`) && <Button variant="secondary" onClick={() => setSheet({ kind: 'reopen' })}>{p.reopen}</Button>}
        </div>
        {d.snapshots.length > 0 && <div className="text-xs text-ink-muted"><span className="font-bold">{p.snapshots}: </span>{d.snapshots.map((s) => p.snapshotRow(s.version, s.kind, s.by, dateTime(s.at)) + (s.note ? ` (${s.note})` : '')).join(' · ')}</div>}
      </section>

      {sheet?.kind === 'line' && <LineSheet orderId={orderId} line={sheet.line} onClose={() => setSheet(null)} onSaved={(x) => done(x, p.saved)} />}
      {sheet?.kind === 'import' && <ImportSheet orderId={orderId} onClose={() => setSheet(null)} onSaved={(x) => done(x, p.saved)} />}
      {sheet?.kind === 'allocate' && <AllocateSheet orderId={orderId} orderNo={d.order.order_no} onClose={() => setSheet(null)} onSaved={() => { void qc.invalidateQueries({ queryKey: ['profitability'] }); toast(p.allocSaved); setSheet(null); }} />}
      {sheet?.kind === 'accept' && <TextSheet title={p.accept} detail={sheet.message} label={p.acceptNote} busy={act.isPending} onClose={() => setSheet(null)} onSave={(note) => act.mutate({ call: () => api.post(`/orders/${orderId}/profitability/accept`, { key: sheet.key, note }), msg: p.saved })} />}
      {sheet?.kind === 'reopen' && <TextSheet title={p.reopenTitle} label={p.reopenReason} busy={act.isPending} onClose={() => setSheet(null)} onSave={(reason) => act.mutate({ call: () => api.post(`/orders/${orderId}/profitability/reopen`, { reason }), msg: p.reopenedToast })} />}
      <ConfirmDialog open={sheet?.kind === 'close'} title={p.closeConfirm} busy={act.isPending} confirmLabel={p.close} onClose={() => setSheet(null)}
        message={<div className="space-y-3"><p>{p.closeMsg}</p><Input label={p.closeNote} optional value={closeNote} onChange={(e) => setCloseNote(e.target.value)} /></div>}
        onConfirm={() => act.mutate({ call: () => api.post(`/orders/${orderId}/profitability/close`, { note: closeNote.trim() || null }), msg: p.closedToast })} />
    </Card>
  );
}

function Summary({ d }: { d: OrderProfitT }) {
  return (
    <div className="space-y-2">
      <TableWrap label={p.tabs.summary}>
        <table className="w-full min-w-[420px] text-left">
          <thead><tr><th className={th} /><th className={`${th} text-right`}>{p.columns.estimated}</th><th className={`${th} text-right`}>{p.columns.committed}</th><th className={`${th} text-right`}>{p.columns.actual}</th></tr></thead>
          <tbody>{SUMMARY_ROWS.map((k) => (
            <tr key={k} className={k === 'net_profit' || k === 'gross_profit' || k === 'contribution' ? 'font-bold' : ''}>
              <td className={`${td} text-ink`}>{p.rows[k]}</td>
              {(['estimated', 'committed', 'actual'] as const).map((c) => <td key={c} className={`${td} whitespace-nowrap text-right tabular-nums`}>{cell(k, d.columns[c][k])}</td>)}
            </tr>
          ))}</tbody>
        </table>
      </TableWrap>
      <p className="text-xs text-ink-muted">{p.committedNote}</p>
    </div>
  );
}

function Chip({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'warning' | 'success' | 'info' }) {
  const cls = { neutral: 'bg-line-soft text-ink-secondary', warning: 'bg-warning-bg text-warning-ink', success: 'bg-success-bg text-success-ink', info: 'bg-info-bg text-info-ink' }[tone];
  return <span className={clsx('inline-block rounded-md px-2 py-0.5 text-[11.5px] font-bold', cls)}>{children}</span>;
}

function LineList({ lines, orderId, canEdit, onEdit, onChanged }: { lines: CostLine[]; orderId: string; canEdit: boolean; onEdit: (l: CostLine) => void; onChanged: (d: OrderProfitT) => void }) {
  const toast = useToast();
  const [del, setDel] = useState<CostLine | null>(null);
  const remove = useMutation({ mutationFn: (l: CostLine) => api.del<OrderProfitT>(`/orders/${orderId}/profitability/lines/${l.id}`), onSuccess: (x) => { setDel(null); onChanged(x); }, onError: (e) => toast(errorMessage(e), 'error') });
  const upload = useMutation({ mutationFn: ({ l, f }: { l: CostLine; f: File }) => api.putFile<OrderProfitT>(`/orders/${orderId}/profitability/lines/${l.id}/files`, f), onSuccess: onChanged, onError: (e) => toast(errorMessage(e), 'error') });
  if (!lines.length) return <p className="text-sm text-ink-muted">{p.noLines}</p>;
  return (
    <>
      <ul className="divide-y divide-line-soft border-y border-line-soft">{lines.map((l) => (
        <li key={l.id} className="flex flex-wrap items-start justify-between gap-2 py-2.5">
          <div className="min-w-0 flex-1">
            <div className="break-words text-[14.5px] font-bold text-ink">{l.description}</div>
            <div className="mt-0.5 break-words text-[12.5px] text-ink-muted">{[l.category_name, l.vendor, p.responsibility[l.responsibility], p.treatmentShort[l.treatment], l.source?.label].filter(Boolean).join(' · ')}</div>
            <div className="mt-1 flex flex-wrap gap-1">
              <Chip tone={l.status === 'paid' || l.status === 'approved' ? 'success' : l.status === 'estimated' || l.status === 'committed' ? 'warning' : 'neutral'}>{p.status[l.status]}</Chip>
              {l.book_label && <Chip tone={l.book === 'not_in_books' ? 'warning' : 'info'}>{p.book[l.book] ?? l.book_label}</Chip>}
              {l.recoverable_from_buyer && <Chip>{p.recoverable} {moneyShort(l.recoverable_amount)}</Chip>}
            </div>
            {l.attachments.length > 0 && <div className="mt-1 flex flex-wrap gap-2">{l.attachments.map((a) => (
              <button key={a.id} type="button" className="tap text-xs font-semibold text-paprika hover:underline" onClick={() => void api.openFile(`/orders/${orderId}/profitability/lines/${l.id}/files/${a.id}`).catch((e) => toast(errorMessage(e), 'error'))}>{a.name}</button>
            ))}</div>}
          </div>
          <div className="shrink-0 text-right">
            <div className="text-[14.5px] font-bold tabular-nums text-ink">{moneyShort(l.seller_cost_inr)}</div>
            {l.seller_cost_inr !== l.amount_inr && <div className="text-xs tabular-nums text-ink-muted">{moneyShort(l.amount_inr)}</div>}
            {l.currency !== 'INR' && <div className="text-xs tabular-nums text-ink-muted">{moneyShort(l.amount, l.currency)}</div>}
            {canEdit && <div className="mt-1 flex flex-wrap justify-end gap-1">
              <Button variant="ghost" onClick={() => onEdit(l)}>{p.editLine}</Button>
              <label className="tap inline-flex cursor-pointer items-center justify-center rounded-lg px-2 text-paprika hover:bg-paprika-50" aria-label={p.attach}>
                <Paperclip className="h-4 w-4" aria-hidden />
                <input type="file" accept="application/pdf,image/jpeg,image/png" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload.mutate({ l, f }); e.target.value = ''; }} />
              </label>
              {l.origin === 'manual' && (l.status === 'estimated' || l.status === 'committed') && <Button variant="ghost" className="text-danger-ink" onClick={() => setDel(l)}>{p.delete}</Button>}
            </div>}
          </div>
        </li>
      ))}</ul>
      <ConfirmDialog open={!!del} title={p.deleteConfirm} message={del?.description} danger confirmLabel={p.delete} busy={remove.isPending} onClose={() => setDel(null)} onConfirm={() => del && remove.mutate(del)} />
    </>
  );
}

function Vouchers({ rows }: { rows: OrderProfitT['vouchers'] }) {
  if (rows.length === 0) return null;
  return (
    <section>
      <h3 className="text-sm font-bold text-ink">{p.vouchersTitle}</h3>
      <p className="text-xs text-ink-muted">{p.vouchersNote}</p>
      <ul className="divide-y divide-line-soft">{rows.map((v) => (
        <li key={v.id} className="flex justify-between gap-3 py-2 text-[13.5px]">
          <div className="min-w-0 break-words"><div className="text-ink">{v.no} · {v.account_name}</div><div className="text-xs text-ink-muted">{p.voucherStatus[v.status] ?? v.status}{v.recoverable !== '0.00' ? ` · ${p.voucherRecoverable(moneyShort(v.recoverable))}` : ''}{v.narration ? ` · ${v.narration}` : ''}</div></div>
          <div className="shrink-0 font-bold tabular-nums text-ink">{moneyShort(v.share)}</div>
        </li>
      ))}</ul>
    </section>
  );
}

function Books({ rows }: { rows: OrderProfitT['books'] }) {
  return (
    <section>
      <h3 className="text-sm font-bold text-ink">{p.fromBooks}</h3>
      {rows.length === 0 ? <p className="text-sm text-ink-muted">{p.noBooks}</p> : (
        <ul className="divide-y divide-line-soft">{rows.map((b, i) => (
          <li key={`${b.journal_id}-${i}`} className="flex justify-between gap-3 py-2 text-[13.5px]">
            <div className="min-w-0 break-words"><div className="text-ink">{b.account_code} {b.account_name}</div><div className="text-xs text-ink-muted">{date(b.date)} · {b.journal_no}{b.narration ? ` · ${b.narration}` : ''}</div></div>
            <div className="shrink-0 font-bold tabular-nums text-ink">{moneyShort(b.amount)}</div>
          </li>
        ))}</ul>
      )}
    </section>
  );
}

function Lots({ d }: { d: OrderProfitT }) {
  const c = p.lotCols;
  return (
    <section className="space-y-1">
      <h3 className="text-sm font-bold text-ink">{p.includedInCogs}{d.cogs_breakdown.total ? ` · ${moneyShort(d.cogs_breakdown.total)}` : ''}</h3>
      <p className="text-xs text-ink-muted">{p.lotsNote}</p>
      {d.cogs_breakdown.lots.length === 0 ? <p className="text-sm text-ink-muted">{p.noLots}</p> : (
        <TableWrap label={p.includedInCogs}><table className="w-full min-w-[560px] text-left">
          <thead><tr>{[c.lot, c.kg, c.rate, c.purchase, c.charges, c.loss, c.total].map((h, i) => <th key={h} className={clsx(th, i > 0 && 'text-right')}>{h}</th>)}</tr></thead>
          <tbody>{d.cogs_breakdown.lots.map((r) => (
            <tr key={`${r.lot_id}-${r.kg}`}><td className={td}><div className="font-bold text-ink">{r.lot_no}</div><div className="text-xs text-ink-muted">{r.product}</div></td>
              {[kgs(r.kg), r.cost_rate ? moneyShort(r.cost_rate) : '—', moneyShort(r.purchase), moneyShort(r.charges), moneyShort(r.cleaning_loss), moneyShort(r.total)].map((v, i) => <td key={i} className={`${td} whitespace-nowrap text-right tabular-nums`}>{v}</td>)}</tr>
          ))}</tbody>
        </table></TableWrap>
      )}
    </section>
  );
}

function Compare({ d }: { d: OrderProfitT }) {
  const c = p.compareCols;
  return (
    <div className="space-y-3">
      <TableWrap label={p.tabs.compare}><table className="w-full min-w-[560px] text-left">
        <thead><tr>{[c.category, c.estimated, c.committed, c.actual, c.variance, c.pct].map((h, i) => <th key={h} className={clsx(th, i > 0 && 'text-right')}>{h}</th>)}</tr></thead>
        <tbody>{d.comparison.rows.map((r) => (
          <tr key={r.key}><td className={td}><div className="text-ink">{r.name}</div><div className="text-xs text-ink-muted">{r.group}</div></td>
            {[moneyShort(r.estimated), moneyShort(r.committed), moneyShort(r.actual), moneyShort(r.variance), pct(r.variance_pct)].map((v, i) => <td key={i} className={`${td} whitespace-nowrap text-right tabular-nums`}>{v}</td>)}</tr>
        ))}</tbody>
      </table></TableWrap>
      <div><h3 className="text-sm font-bold text-ink">{p.reasons}</h3>{d.comparison.reasons.length ? <ul className="list-disc pl-5 text-sm text-ink-secondary">{d.comparison.reasons.map((r) => <li key={r}>{r}</li>)}</ul> : <p className="text-sm text-ink-muted">{p.noReasons}</p>}</div>
    </div>
  );
}

function Budget({ d, orderId, canEdit, onSaved }: { d: OrderProfitT; orderId: string; canEdit: boolean; onSaved: (x: OrderProfitT) => void }) {
  const toast = useToast();
  const [v, setV] = useState(d.sheet.budget ?? '');
  const save = useMutation({ mutationFn: () => api.put<OrderProfitT>(`/orders/${orderId}/profitability/budget`, { budget: v.trim() || null }), onSuccess: onSaved, onError: (e) => toast(errorMessage(e), 'error') });
  if (!canEdit) return d.sheet.budget ? <p className="text-sm text-ink-muted">{p.budget}: {moneyShort(d.sheet.budget)}</p> : null;
  return (
    <div className="flex flex-wrap items-end gap-2 border-t border-line-soft pt-3">
      <Input label={p.budget} hint={p.budgetHint} optional inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} wrapperClassName="min-w-0 flex-1" />
      <Button variant="secondary" loading={save.isPending} onClick={() => save.mutate()}>{p.saveBudget}</Button>
    </div>
  );
}

function TextSheet({ title, detail, label, busy, onClose, onSave }: { title: string; detail?: string; label: string; busy: boolean; onClose: () => void; onSave: (text: string) => void }) {
  const [text, setText] = useState('');
  return (
    <Sheet open onClose={onClose} title={title} footer={<Button className="w-full" loading={busy} disabled={!text.trim()} onClick={() => onSave(text.trim())}>{p.form.save}</Button>}>
      {detail && <p className="mb-3 break-words text-sm text-ink-secondary">{detail}</p>}
      <Textarea label={label} value={text} onChange={(e) => setText(e.target.value)} rows={3} />
    </Sheet>
  );
}

const useCategories = () => useQuery({ queryKey: ['profitability', 'categories'], queryFn: () => api.get<{ data: CostCategory[] }>('/profitability/categories').then((r) => r.data), staleTime: 60_000 });

type Form = {
  category_key: string; description: string; vendor: string; quantity: string; unit: string; unit_rate: string; amount: string; currency: 'INR' | 'USD' | 'EUR'; exchange_rate: string;
  responsibility: 'seller' | 'buyer' | 'shared'; seller_share_pct: string; seller_amount: string; treatment: string; status: string; recoverable_from_buyer: boolean;
  recoverable_amount: string; recovered_amount: string; tax_amount: string; itc_eligible: boolean; expense_date: string; due_date: string; paid_date: string; note: string;
};

const fromLine = (l: CostLine | null): Form => ({
  category_key: l?.category_key ?? '', description: l?.description ?? '', vendor: l?.vendor ?? '', quantity: l?.quantity ?? '', unit: l?.unit ?? '', unit_rate: l?.unit_rate ?? '',
  amount: l?.amount ?? '', currency: l?.currency ?? 'INR', exchange_rate: l && l.currency !== 'INR' ? l.exchange_rate : '', responsibility: l?.responsibility ?? 'seller',
  seller_share_pct: l?.seller_share_pct ?? '', seller_amount: l?.seller_amount ?? '', treatment: l?.treatment ?? '', status: l?.status ?? 'estimated',
  recoverable_from_buyer: l?.recoverable_from_buyer ?? false, recoverable_amount: l?.recoverable_from_buyer ? l.recoverable_amount : '', recovered_amount: l?.recoverable_from_buyer ? l.recovered_amount : '',
  tax_amount: l && l.tax_amount !== '0.00' ? l.tax_amount : '', itc_eligible: l?.itc_eligible ?? false, expense_date: l?.expense_date ?? '', due_date: l?.due_date ?? '', paid_date: l?.paid_date ?? '', note: l?.note ?? '',
});

const toBody = (f: Form, l: CostLine | null) => {
  const n = (v: string) => (v.trim() === '' ? null : v.trim());
  return {
    category_key: f.category_key, description: f.description.trim(), vendor: n(f.vendor), source: l?.source ?? null, quantity: n(f.quantity), unit: n(f.unit), unit_rate: n(f.unit_rate),
    amount: n(f.amount), currency: f.currency, exchange_rate: f.currency === 'INR' ? null : n(f.exchange_rate), responsibility: f.responsibility,
    seller_share_pct: f.responsibility === 'shared' ? n(f.seller_share_pct) : null, seller_amount: f.responsibility === 'shared' ? n(f.seller_amount) : null,
    treatment: f.treatment || null, status: f.status, recoverable_from_buyer: f.recoverable_from_buyer, recoverable_amount: f.recoverable_from_buyer ? n(f.recoverable_amount) : null,
    recovered_amount: f.recoverable_from_buyer ? n(f.recovered_amount) : null, tax_amount: n(f.tax_amount), itc_eligible: f.itc_eligible, expense_date: n(f.expense_date), due_date: n(f.due_date), paid_date: n(f.paid_date), note: n(f.note),
  };
};

function LineSheet({ orderId, line, onClose, onSaved }: { orderId: string; line: CostLine | null; onClose: () => void; onSaved: (d: OrderProfitT) => void }) {
  const toast = useToast();
  const cats = useCategories();
  const [f, setF] = useState<Form>(() => fromLine(line));
  const [fields, setFields] = useState<Record<string, string>>({});
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const body = toBody(f, line);
  const ready = !!f.category_key && !!f.description.trim() && (!!f.amount.trim() || (!!f.quantity.trim() && !!f.unit_rate.trim()));
  const debounced = useDebounced(JSON.stringify(body), 500);
  const preview = useQuery({
    queryKey: ['profitability', orderId, 'preview', line?.id ?? null, debounced], enabled: ready, retry: false,
    queryFn: () => api.post<ProfitPreview>(`/orders/${orderId}/profitability/preview${line ? `?line_id=${line.id}` : ''}`, JSON.parse(debounced)),
  });
  const save = useMutation({
    mutationFn: () => (line ? api.put<OrderProfitT>(`/orders/${orderId}/profitability/lines/${line.id}`, body) : api.post<OrderProfitT>(`/orders/${orderId}/profitability/lines`, body)),
    onSuccess: onSaved,
    onError: (e) => { if (e instanceof ApiError && e.fields) setFields(e.fields); toast(errorMessage(e), 'error'); },
  });
  const amountLocked = !!line && line.origin !== 'manual';
  const fm = p.form;
  return (
    <Sheet open wide onClose={onClose} title={line ? p.editLine : p.addLine} footer={<Button className="w-full" loading={save.isPending} disabled={!ready} onClick={() => { setFields({}); save.mutate(); }}>{fm.save}</Button>}>
      <div className="grid gap-3 md:grid-cols-2">
        <Select label={fm.category} value={f.category_key} error={fields.category_key} onChange={(e) => { const c = cats.data?.find((x) => x.key === e.target.value); setF((x) => ({ ...x, category_key: e.target.value, treatment: x.treatment || (c?.default_treatment ?? '') })); }}>
          <option value="">{fm.chooseCategory}</option>
          {Object.entries(p.groups).map(([g, label]) => <optgroup key={g} label={label}>{(cats.data ?? []).filter((c) => c.group === g && (c.active || c.key === f.category_key)).map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}</optgroup>)}
        </Select>
        <Input label={fm.description} value={f.description} error={fields.description} onChange={(e) => set('description', e.target.value)} />
        <Input label={fm.vendor} optional value={f.vendor} error={fields.vendor} onChange={(e) => set('vendor', e.target.value)} />
        <Select label={fm.status} value={f.status} error={fields.status} onChange={(e) => set('status', e.target.value)}>{Object.entries(p.status).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Input label={fm.quantity} optional inputMode="decimal" value={f.quantity} disabled={amountLocked} error={fields.quantity} onChange={(e) => set('quantity', e.target.value)} />
        <Input label={fm.unit} optional value={f.unit} error={fields.unit} onChange={(e) => set('unit', e.target.value)} />
        <Input label={fm.unitRate} optional inputMode="decimal" value={f.unit_rate} disabled={amountLocked} error={fields.unit_rate} onChange={(e) => set('unit_rate', e.target.value)} />
        <Input label={fm.amount} hint={fm.amountHint} inputMode="decimal" value={f.amount} disabled={amountLocked} error={fields.amount} onChange={(e) => set('amount', e.target.value)} />
        <CurrencySelect label={fm.currency} value={f.currency} disabled={amountLocked} error={fields.currency} onChange={(c) => set('currency', (c ?? 'INR') as Form['currency'])} />
        {f.currency !== 'INR' && <Input label={f.currency === 'EUR' ? fm.exchangeRateEur : fm.exchangeRate} inputMode="decimal" value={f.exchange_rate} error={fields.exchange_rate} onChange={(e) => set('exchange_rate', e.target.value)} />}
      </div>
      <fieldset className="mt-4">
        <legend className="mb-1 text-[12.5px] font-bold text-ink-muted">{fm.responsibility}</legend>
        <div className="flex flex-wrap gap-2">{(['seller', 'buyer', 'shared'] as const).map((r) => (
          <label key={r} className={clsx('tap inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-semibold', f.responsibility === r ? 'border-paprika-200 bg-paprika-50 text-paprika' : 'border-line text-ink-secondary')}>
            <input type="radio" name="responsibility" value={r} checked={f.responsibility === r} onChange={() => set('responsibility', r)} className="accent-paprika" />{p.responsibility[r]}
          </label>
        ))}</div>
        {fields.seller_share_pct && <p className="mt-1 text-sm font-bold text-danger-ink">{fields.seller_share_pct}</p>}
      </fieldset>
      {f.responsibility === 'shared' && <div className="mt-3 grid gap-3 md:grid-cols-2">
        <Input label={fm.sharePct} inputMode="decimal" value={f.seller_share_pct} onChange={(e) => set('seller_share_pct', e.target.value)} />
        <Input label={fm.shareAmount} inputMode="decimal" value={f.seller_amount} error={fields.seller_amount} onChange={(e) => set('seller_amount', e.target.value)} />
      </div>}
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <Select label={fm.treatment} value={f.treatment} error={fields.treatment} onChange={(e) => set('treatment', e.target.value)}><option value="">—</option>{Object.entries(p.treatment).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Input label={fm.tax} optional inputMode="decimal" value={f.tax_amount} error={fields.tax_amount} onChange={(e) => set('tax_amount', e.target.value)} />
      </div>
      <div className="mt-3 flex flex-col gap-2">
        <label className="tap inline-flex items-center gap-2 text-sm text-ink"><input type="checkbox" className="h-5 w-5 accent-paprika" checked={f.itc_eligible} onChange={(e) => set('itc_eligible', e.target.checked)} />{fm.itc}</label>
        <label className="tap inline-flex items-center gap-2 text-sm text-ink"><input type="checkbox" className="h-5 w-5 accent-paprika" checked={f.recoverable_from_buyer} onChange={(e) => set('recoverable_from_buyer', e.target.checked)} />{fm.recoverable}</label>
      </div>
      {f.recoverable_from_buyer && <div className="mt-3 grid gap-3 md:grid-cols-2">
        <Input label={fm.recoverableAmount} optional inputMode="decimal" value={f.recoverable_amount} error={fields.recoverable_amount} onChange={(e) => set('recoverable_amount', e.target.value)} />
        <Input label={fm.recoveredAmount} optional inputMode="decimal" value={f.recovered_amount} error={fields.recovered_amount} onChange={(e) => set('recovered_amount', e.target.value)} />
      </div>}
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        <Input label={fm.expenseDate} optional type="date" value={f.expense_date} onChange={(e) => set('expense_date', e.target.value)} />
        <Input label={fm.dueDate} optional type="date" value={f.due_date} onChange={(e) => set('due_date', e.target.value)} />
        <Input label={fm.paidDate} optional type="date" value={f.paid_date} onChange={(e) => set('paid_date', e.target.value)} />
      </div>
      <Textarea label={fm.note} optional wrapperClassName="mt-3" rows={2} value={f.note} onChange={(e) => set('note', e.target.value)} />
      <section className="mt-4 rounded-lg border border-line bg-surface-muted p-3" aria-live="polite">
        <h3 className="text-sm font-bold text-ink">{p.preview.title}</h3>
        {!ready ? <p className="text-sm text-ink-muted">{p.preview.none}</p> : preview.isFetching && !preview.data ? <p className="text-sm text-ink-muted">{p.preview.loading}</p> : preview.isError ? <p className="text-sm text-danger-ink">{errorMessage(preview.error)}</p> : preview.data && (
          <div className="mt-1 space-y-1 text-sm">
            <p className="text-ink-secondary">{moneyShort(preview.data.line.seller_cost_inr)} · {p.treatmentShort[f.treatment] ?? ''}{preview.data.line.book_label ? ` · ${preview.data.line.book_label}` : ''}</p>
            <dl className="grid grid-cols-3 gap-2">{(['estimated', 'committed', 'actual'] as const).map((c) => (
              <div key={c}><dt className="text-xs font-bold text-ink-muted">{p.columns[c]}</dt><dd className="tabular-nums text-ink">{moneyShort(preview.data.after[c].net_profit)}</dd><dd className="text-xs tabular-nums text-ink-muted">{preview.data.change[c].startsWith('-') ? '' : '+'}{moneyShort(preview.data.change[c])} · {pct(preview.data.after[c].margin_pct)}</dd></div>
            ))}</dl>
          </div>
        )}
      </section>
    </Sheet>
  );
}

function ImportSheet({ orderId, onClose, onSaved }: { orderId: string; onClose: () => void; onSaved: (d: OrderProfitT) => void }) {
  const toast = useToast();
  const cats = useCategories();
  const list = useQuery({ queryKey: ['profitability', orderId, 'import'], queryFn: () => api.get<{ data: ImportCandidate[] }>(`/orders/${orderId}/profitability/import-candidates`).then((r) => r.data) });
  const [pick, setPick] = useState<ImportCandidate | null>(null);
  const [amount, setAmount] = useState('');
  const [cat, setCat] = useState('other');
  useEffect(() => { if (pick) setAmount(pick.free); }, [pick]);
  const save = useMutation({ mutationFn: () => api.post<OrderProfitT>(`/orders/${orderId}/profitability/import`, { source: pick!.source, amount: amount.trim() || null, category_key: cat, description: pick!.narration }), onSuccess: onSaved, onError: (e) => toast(errorMessage(e), 'error') });
  return (
    <Sheet open wide onClose={onClose} title={p.importTitle} footer={pick ? <Button className="w-full" loading={save.isPending} onClick={() => save.mutate()}>{p.importBtnRow}</Button> : undefined}>
      {list.isPending ? <Spinner /> : list.isError ? <ErrorNote error={list.error} onRetry={() => void list.refetch()} /> : list.data.length === 0 ? <p className="text-sm text-ink-muted">{p.importNone}</p> : (
        <ul className="divide-y divide-line-soft">{list.data.map((c) => (
          <li key={`${c.source.type}:${c.source.id}`}>
            <button type="button" onClick={() => setPick(c)} className={clsx('tap w-full rounded-lg px-2 py-2 text-left', pick === c ? 'bg-paprika-50' : 'hover:bg-surface-hover')}>
              <div className="flex justify-between gap-2"><span className="min-w-0 break-words font-bold text-ink">{c.journal_no} · {c.narration}</span><span className="shrink-0 tabular-nums text-ink">{moneyShort(c.free)}</span></div>
              <div className="break-words text-xs text-ink-muted">{date(c.date)} · {c.account}{c.party ? ` · ${c.party}` : ''} · {p.importFree(moneyShort(c.free), moneyShort(c.total))}</div>
            </button>
          </li>
        ))}</ul>
      )}
      {pick && <div className="mt-3 grid gap-3 md:grid-cols-2">
        <Input label={p.importAmount} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <Select label={p.form.category} value={cat} onChange={(e) => setCat(e.target.value)}>{(cats.data ?? []).filter((c) => c.active).map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}</Select>
      </div>}
    </Sheet>
  );
}

function AllocateSheet({ orderId, orderNo, onClose, onSaved }: { orderId: string; orderNo: string; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const cats = useCategories();
  const [search, setSearch] = useState('');
  const q = useDebounced(search, 300);
  const orders = useQuery({ queryKey: ['profitability', 'alloc-orders', q], queryFn: () => api.get<{ data: AllocationOrder[] }>(`/profitability/allocation-orders${q ? `?q=${encodeURIComponent(q)}` : ''}`).then((r) => r.data) });
  const [parts, setParts] = useState<{ order_id: string; order_no: string; amount: string }[]>([{ order_id: orderId, order_no: orderNo, amount: '' }]);
  const [f, setF] = useState({ method: 'kg', total: '', category_key: 'domestic_transport', description: '', status: 'actual' });
  const [split, setSplit] = useState<{ order_id: string; order_no: string; basis: string | null; amount: string }[] | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const body = { ...f, total: f.total.trim(), parts: parts.map((x) => ({ order_id: x.order_id, amount: f.method === 'manual' ? x.amount.trim() || null : null })) };
  const fail = (e: unknown) => { if (e instanceof ApiError && e.fields) setFields(e.fields); toast(errorMessage(e), 'error'); };
  const prev = useMutation({ mutationFn: () => api.post<{ parts: NonNullable<typeof split> }>('/profitability/allocations/preview', body), onSuccess: (r) => setSplit(r.parts), onError: fail });
  const save = useMutation({ mutationFn: () => api.post('/profitability/allocations', body), onSuccess: onSaved, onError: fail });
  return (
    <Sheet open wide onClose={onClose} title={p.allocTitle} footer={<div className="flex flex-wrap justify-end gap-2"><Button variant="secondary" loading={prev.isPending} onClick={() => { setFields({}); prev.mutate(); }}>{p.allocPreview}</Button><Button loading={save.isPending} onClick={() => { setFields({}); save.mutate(); }}>{p.allocSave}</Button></div>}>
      <div className="grid gap-3 md:grid-cols-2">
        <Select label={p.form.category} value={f.category_key} error={fields.category_key} onChange={(e) => setF({ ...f, category_key: e.target.value })}>{(cats.data ?? []).filter((c) => c.active).map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}</Select>
        <Input label={p.form.description} value={f.description} error={fields.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        <Input label={p.allocTotal} inputMode="decimal" value={f.total} error={fields.total} onChange={(e) => setF({ ...f, total: e.target.value })} />
        <Select label={p.allocMethod} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>{Object.entries(p.allocMethods).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Select label={p.form.status} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{Object.entries(p.status).filter(([k]) => k !== 'cancelled').map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
      </div>
      <h3 className="mt-4 text-sm font-bold text-ink">{p.allocOrders}</h3>
      {fields.parts && <p className="text-sm font-bold text-danger-ink">{fields.parts}</p>}
      <ul className="divide-y divide-line-soft">{parts.map((x, i) => (
        <li key={x.order_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <span className="font-bold text-ink">{x.order_no}{split?.[i] ? ` · ${moneyShort(split[i]!.amount)}${split[i]!.basis ? ` (${split[i]!.basis})` : ''}` : ''}</span>
          <span className="flex items-center gap-2">
            {f.method === 'manual' && <Input label={p.form.amount} inputMode="decimal" value={x.amount} error={fields[`parts.${i}.amount`]} onChange={(e) => setParts(parts.map((y, k) => (k === i ? { ...y, amount: e.target.value } : y)))} wrapperClassName="w-36" />}
            {x.order_id !== orderId && <Button variant="ghost" aria-label={p.delete} onClick={() => { setParts(parts.filter((_, k) => k !== i)); setSplit(null); }}>×</Button>}
          </span>
          {fields[`parts.${i}.order_id`] && <span className="w-full text-sm font-bold text-danger-ink">{fields[`parts.${i}.order_id`]}</span>}
        </li>
      ))}</ul>
      <Input label={p.allocSearch} value={search} onChange={(e) => setSearch(e.target.value)} wrapperClassName="mt-3" />
      <ul className="mt-1 max-h-56 divide-y divide-line-soft overflow-y-auto">{(orders.data ?? []).filter((o) => !parts.some((x) => x.order_id === o.id)).map((o) => (
        <li key={o.id}><button type="button" className="tap w-full px-2 py-2 text-left text-sm hover:bg-surface-hover" onClick={() => { setParts([...parts, { order_id: o.id, order_no: o.order_no, amount: '' }]); setSplit(null); }}>
          <span className="font-bold text-ink">{o.order_no}</span> <span className="text-ink-muted">· {o.buyer_name}{o.kg ? ` · ${kgs(o.kg)} kg` : ''}{o.value_inr ? ` · ${moneyShort(o.value_inr)}` : ''}</span>
        </button></li>
      ))}</ul>
    </Sheet>
  );
}
