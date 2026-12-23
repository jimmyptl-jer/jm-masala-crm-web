/**
 * GST (route `/accounting/gst`; admin, accounts, auditor), five views:
 *   Sales / Purchases   the registers, invoice-wise, for a period: party, GSTIN, place of supply, taxable, CGST, SGST, IGST, total; filter by
 *                       party (the parties of the period) and, for sales, domestic / export.  GET /accounting/reports/gst/sales-register,
 *                       /purchase-register
 *   GSTR-1              the month's sections (B2B, B2CL, B2CS, EXP, CDNR, CDNUR, HSN) with a CSV per section.  GET .../gst/gstr1?month
 *   GSTR-3B             outward supplies, eligible ITC, the set-off in the legal order and the cash to pay; "for the CA to verify"; admin
 *                       and accounts record the payment (POST /accounting/gst-payments).  GET .../gst/gstr3b?month
 *   Payments            the GST payments recorded.  GET /accounting/gst-payments
 * Every figure, total and the set-off are the API's; the payment sends back the cash figure shown so the API refuses if it changed.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { FilterBar } from '@/components/accounting/foundation';
import { FigureTable, Loaded, PeriodFilter, ReportActions, amt } from '@/components/finreports/parts';
import { Button, Card, EmptyState, Input, PageHeader, Segmented, Select, Sheet, StatusChip, errorMessage, useToast } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { periodOf } from '@/lib/analytics';
import { hasRoute } from '@/lib/config';
import { date, todayIST } from '@/lib/format';
import { downloadReport, partiesOf, type GstDoc, type GstPayments, type Gstr1, type Gstr3b, type Head, type Register } from '@/lib/finreports';
import { fin } from '@/strings/finreports';

const S = fin.gst;
type Tab = 'sales' | 'purchase' | 'gstr1' | 'gstr3b' | 'payments';
const HEADS: Head[] = ['igst', 'cgst', 'sgst'];
const th = 'px-3 py-2.5';
const num = 'px-3 py-2.5 text-right tabular-nums';
const headRow = 'border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted';

const lastMonth = () => { const t = todayIST(); const y = Number(t.slice(0, 4)), m = Number(t.slice(5, 7)); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };

function Table({ head, right, children }: { head: string[]; right: number; children: ReactNode }) {
  return (
    <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px]">
      <thead><tr className={headRow}>{head.map((h, i) => <th key={i} className={i >= head.length - right ? num : th}>{h}</th>)}</tr></thead>
      <tbody className="divide-y divide-line-soft">{children}</tbody>
    </table></div>
  );
}

function RegisterView({ side }: { side: 'outward' | 'inward' }) {
  const sales = side === 'outward';
  const path = `/accounting/reports/gst/${sales ? 'sales' : 'purchase'}-register`;
  const [period, setPeriod] = useState(() => periodOf('month'));
  const [party, setParty] = useState('');
  const [market, setMarket] = useState('');
  const base = { from: period.from, to: period.to };
  const query = { ...base, [sales ? 'buyer_id' : 'supplier_id']: party || undefined, market: sales ? market || undefined : undefined };
  const all = useQuery({ queryKey: ['accounting', 'gst', side, base.from, base.to, '', ''], queryFn: () => api.get<Register>(`${path}${qs(base)}`) });
  const q = useQuery({ queryKey: ['accounting', 'gst', side, base.from, base.to, party, market], queryFn: () => api.get<Register>(`${path}${qs(query)}`) });
  const parties = partiesOf(all.data?.rows ?? []);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[16px] font-bold text-ink md:text-[17px]">{sales ? S.salesTitle : S.purchaseTitle}</h2>
        <ReportActions path={path} q={query} filename={`gst-${sales ? 'sales' : 'purchase'}-register-${period.from}-to-${period.to}`} />
      </div>
      <PeriodFilter from={period.from} to={period.to} onFrom={(from) => setPeriod((p) => ({ ...p, from }))} onTo={(to) => setPeriod((p) => ({ ...p, to }))}>
        <Select label={sales ? fin.buyer : fin.supplier} value={party} onChange={(e) => setParty(e.target.value)}>
          <option value="">{fin.allParties}</option>
          {parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
        {sales && <Select label={fin.market} value={market} onChange={(e) => setMarket(e.target.value)}><option value="">{fin.allMarkets}</option><option value="domestic">{fin.domestic}</option><option value="export">{fin.export}</option></Select>}
      </PeriodFilter>
      <Loaded q={q}>{(r) => r.rows.length === 0 ? <EmptyState title={fin.empty} /> : (
        <Card className="overflow-hidden">
          <p className="px-4 pt-3 text-xs text-ink-muted md:px-5">{S.count(r.totals.count)}</p>
          <Table right={5} head={[S.date, S.number, S.party, S.gstin, S.pos, S.taxable, S.cgst, S.sgst, S.igst, S.value]}>
            {r.rows.map((x) => (
              <tr key={`${x.journal_id}-${x.side}`} className="hover:bg-surface-hover">
                <td className={th}>{date(x.date)}</td>
                <td className={th}><Link to={`/accounting/journals/${x.journal_id}`} className="break-words font-bold text-paprika hover:underline">{x.number}</Link><span className="block text-xs text-ink-muted">{S.docs[x.doc]}{sales ? ` · ${x.market === 'export' ? fin.export : fin.domestic}` : ''}</span></td>
                <td className={`${th} break-words`}>{x.party_name || '—'}</td>
                <td className={`${th} break-all`}>{x.gstin ?? S.unregistered}</td>
                <td className={th}>{x.place_of_supply || '—'}</td>
                <td className={num}>{amt(x.taxable)}</td><td className={num}>{amt(x.cgst)}</td><td className={num}>{amt(x.sgst)}</td><td className={num}>{amt(x.igst)}</td><td className={`${num} font-bold`}>{amt(x.total)}</td>
              </tr>
            ))}
            <tr className="bg-surface-muted font-bold">
              <td className={th} colSpan={5}>{fin.total}</td>
              <td className={num}>{amt(r.totals.taxable)}</td><td className={num}>{amt(r.totals.cgst)}</td><td className={num}>{amt(r.totals.sgst)}</td><td className={num}>{amt(r.totals.igst)}</td><td className={num}>{amt(r.totals.total)}</td>
            </tr>
          </Table>
        </Card>
      )}</Loaded>
    </div>
  );
}

function SectionCard({ name, month, count, children }: { name: string; month: string; count: number; children: ReactNode }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const csv = async () => { setBusy(true); try { await downloadReport('/accounting/reports/gst/gstr1', { month }, 'csv', `gstr1-${month}-${name}`, name); } catch (e) { toast(`${fin.downloadFailed} ${errorMessage(e)}`, 'error'); } finally { setBusy(false); } };
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 md:px-5">
        <h3 className="text-[15px] font-bold text-ink">{S.sections[name]} <span className="text-xs font-normal text-ink-muted">({count})</span></h3>
        <Button variant="ghost" loading={busy} disabled={busy || count === 0} onClick={() => void csv()}><Download className="h-4 w-4" aria-hidden />{S.sectionCsv}</Button>
      </div>
      {count === 0 ? <p className="px-4 pb-4 pt-1 text-sm text-ink-muted md:px-5">{S.nothing}</p> : <div className="mt-2">{children}</div>}
    </Card>
  );
}

const docRows = (rows: GstDoc[], withGstin: boolean) => rows.flatMap((x) => x.rates.map((b) => (
  <tr key={`${x.journal_id}-${b.rate}`} className="hover:bg-surface-hover">
    {withGstin && <td className={`${th} break-all`}>{x.gstin}</td>}
    <td className={th}><span className="break-words font-semibold text-ink">{x.number}</span><span className="block text-xs text-ink-muted">{date(x.date)} · {x.party_name || '—'}</span></td>
    <td className={th}>{x.export ? `${x.export.type}${x.export.shipping_bill_no ? ` · ${S.shippingBill} ${x.export.shipping_bill_no}` : ''}` : x.place_of_supply}</td>
    <td className={num}>{amt(x.total)}</td><td className={num}>{b.rate}</td><td className={num}>{amt(b.taxable)}</td><td className={num}>{amt(b.igst)}</td><td className={num}>{amt(b.cgst)}</td><td className={num}>{amt(b.sgst)}</td>
  </tr>
)));

function Gstr1View() {
  const [month, setMonth] = useState(lastMonth);
  const path = '/accounting/reports/gst/gstr1';
  const q = useQuery({ queryKey: ['accounting', 'gstr1', month], queryFn: () => api.get<Gstr1>(`${path}${qs({ month })}`) });
  const docHead = (g: boolean) => [...(g ? [S.gstin] : []), S.number, S.pos, S.value, S.rate, S.taxable, S.igst, S.cgst, S.sgst];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[16px] font-bold text-ink md:text-[17px]">GSTR-1</h2>
        <ReportActions path={path} q={{ month }} filename={`gstr1-${month}`} />
      </div>
      <FilterBar><Input label={fin.month} type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} /></FilterBar>
      <Loaded q={q}>{(r) => (
        <>
          {r.notes.length > 0 && <ul role="note" className="list-disc space-y-1 rounded-xl border border-warning-bg bg-warning-bg p-3 pl-7 text-sm text-warning-ink">{r.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
          {(['b2b', 'b2cl', 'exp', 'cdnr', 'cdnur'] as const).map((k) => (
            <SectionCard key={k} name={k} month={month} count={r[k].length}>
              <Table right={6} head={docHead(k === 'b2b' || k === 'cdnr')}>{docRows(r[k], k === 'b2b' || k === 'cdnr')}</Table>
            </SectionCard>
          ))}
          <SectionCard name="b2cs" month={month} count={r.b2cs.length}>
            <Table right={5} head={[S.pos, S.rate, S.taxable, S.igst, S.cgst, S.sgst]}>
              {r.b2cs.map((x) => <tr key={`${x.place_of_supply}-${x.rate}`}><td className={th}>{x.place_of_supply || '—'}</td><td className={num}>{x.rate}</td><td className={num}>{amt(x.taxable)}</td><td className={num}>{amt(x.igst)}</td><td className={num}>{amt(x.cgst)}</td><td className={num}>{amt(x.sgst)}</td></tr>)}
            </Table>
          </SectionCard>
          <SectionCard name="hsn" month={month} count={r.hsn.length}>
            <Table right={6} head={[S.hsn, S.uqc, S.qty, S.value, S.taxable, S.igst, S.cgst, S.sgst]}>
              {r.hsn.map((h) => <tr key={`${h.hsn}-${h.uqc}`}><td className={th}><span className="font-semibold">{h.hsn || '—'}</span><span className="block text-xs text-ink-muted">{h.description}</span></td><td className={th}>{h.uqc}</td><td className={num}>{h.quantity}</td><td className={num}>{amt(h.value)}</td><td className={num}>{amt(h.taxable)}</td><td className={num}>{amt(h.igst)}</td><td className={num}>{amt(h.cgst)}</td><td className={num}>{amt(h.sgst)}</td></tr>)}
            </Table>
          </SectionCard>
        </>
      )}</Loaded>
    </div>
  );
}

function PayGst({ r, onClose }: { r: Gstr3b; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const banks = useQuery({ queryKey: ['accounting', 'gst-payments'], queryFn: () => api.get<GstPayments>('/accounting/gst-payments') });
  const [form, setForm] = useState({ date: todayIST(), bank_account_id: '', reference: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const m = useMutation({
    mutationFn: () => api.post<{ journal_no: string }>('/accounting/gst-payments', { month: r.month, date: form.date, bank_account_id: form.bank_account_id, reference: form.reference || null, expected_cash: r.set_off.cash_total }),
    onSuccess: (j) => { toast(`${S.recorded} ${j.journal_no}`); void qc.invalidateQueries({ queryKey: ['accounting'] }); onClose(); },
    onError: (e: unknown) => { setErrors((e as { fields?: Record<string, string> }).fields ?? {}); toast(errorMessage(e), 'error'); },
  });
  const list = banks.data?.bank_accounts ?? [];
  return (
    <Sheet open onClose={m.isPending ? () => undefined : onClose} title={S.recordTitle(r.month)}
      footer={<div className="flex flex-wrap justify-end gap-2"><Button variant="secondary" disabled={m.isPending} onClick={onClose}>{fin.cancel}</Button><Button loading={m.isPending} disabled={!form.bank_account_id || !form.date} onClick={() => m.mutate()}>{S.record}</Button></div>}>
      <div className="space-y-3">
        <p className="text-sm text-ink-secondary">{S.recordNote}</p>
        <p className="text-sm font-bold text-ink">{S.cashTotal}: {amt(r.set_off.cash_total)}</p>
        <Input label={S.payDate} type="date" value={form.date} error={errors.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
        {banks.isSuccess && list.length === 0 ? <p className="text-sm text-danger-ink">{S.noBank}</p> : (
          <Select label={S.bank} value={form.bank_account_id} error={errors.bank_account_id} onChange={(e) => setForm((f) => ({ ...f, bank_account_id: e.target.value }))}>
            <option value="">{S.chooseBank}</option>
            {list.map((b) => <option key={b.id} value={b.id}>{b.code} {b.name}</option>)}
          </Select>
        )}
        <Input label={S.challan} value={form.reference} maxLength={60} error={errors.reference} onChange={(e) => setForm((f) => ({ ...f, reference: e.target.value }))} />
      </div>
    </Sheet>
  );
}

function Gstr3bView() {
  const [month, setMonth] = useState(lastMonth);
  const [paying, setPaying] = useState(false);
  const path = '/accounting/reports/gst/gstr3b';
  const canPay = hasRoute('POST', '/accounting/gst-payments');
  const q = useQuery({ queryKey: ['accounting', 'gstr3b', month], queryFn: () => api.get<Gstr3b>(`${path}${qs({ month })}`) });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[16px] font-bold text-ink md:text-[17px]">GSTR-3B</h2>
        <ReportActions path={path} q={{ month }} filename={`gstr3b-${month}`} />
      </div>
      <FilterBar><Input label={fin.month} type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} /></FilterBar>
      <Loaded q={q}>{(r) => {
        const s = r.set_off;
        return (
          <>
            <p role="note" className="rounded-xl border border-warning-bg bg-warning-bg p-3 text-sm font-semibold text-warning-ink">{r.verify_note}</p>
            <FigureTable title={S.outward} head={[fin.particulars, S.taxable, S.igst, S.cgst, S.sgst]} rows={[
              { key: 'a', label: S.outwardA, values: [r.outward_taxable.taxable, r.outward_taxable.igst, r.outward_taxable.cgst, r.outward_taxable.sgst] },
              { key: 'b', label: S.outwardB, values: [r.zero_rated.taxable, r.zero_rated.igst, '0.00', '0.00'] },
              { key: 'c', label: S.outwardC, values: [r.nil_exempt.taxable, '0.00', '0.00', '0.00'] },
            ]} />
            <FigureTable title={S.itc} head={[fin.particulars, S.igst, S.cgst, S.sgst]} rows={[{ key: 'itc', label: '(A)(5)', values: [r.itc.igst, r.itc.cgst, r.itc.sgst], strong: true }]} />
            <FigureTable title={S.setOff} head={[S.head, S.liability, S.byIgst, S.byCgst, S.bySgst, S.cash, S.carry]} rows={[
              ...HEADS.map((h) => ({ key: h, label: h.toUpperCase(), values: [s.liability[h], s.used.igst[h], s.used.cgst[h], s.used.sgst[h], s.cash[h], s.carry_forward[h]] })),
            ]} />
            <p className="text-xs text-ink-muted">{S.balancesNote}</p>
            <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="text-sm text-ink-muted">{S.cashTotal}</p>
                <p className="text-2xl font-bold tabular-nums text-ink">{amt(s.cash_total)}</p>
                {r.payment && <p className="text-sm text-success-ink">{S.paid(r.payment.journal_no, date(r.payment.date), amt(r.payment.cash))}</p>}
              </div>
              {canPay && !r.payment && <Button onClick={() => setPaying(true)}>{S.record}</Button>}
            </Card>
            {paying && <PayGst r={r} onClose={() => setPaying(false)} />}
          </>
        );
      }}</Loaded>
    </div>
  );
}

function PaymentsView() {
  const q = useQuery({ queryKey: ['accounting', 'gst-payments'], queryFn: () => api.get<GstPayments>('/accounting/gst-payments') });
  return (
    <div className="space-y-4">
      <h2 className="text-[16px] font-bold text-ink md:text-[17px]">{S.paymentsTitle}</h2>
      <Loaded q={q}>{(r) => r.rows.length === 0 ? <EmptyState title={S.noPayments} /> : (
        <Card className="overflow-hidden">
          <Table right={1} head={[S.forMonth, S.date, S.journal, S.challan, fin.amount]}>
            {r.rows.map((x) => (
              <tr key={x.journal_id} className="hover:bg-surface-hover">
                <td className={th}>{x.month ?? '—'}</td><td className={th}>{date(x.date)}</td>
                <td className={th}><Link to={`/accounting/journals/${x.journal_id}`} className="font-bold text-paprika hover:underline">{x.journal_no}</Link>{x.reversed && <StatusChip tone="neutral" className="ml-2">{S.reversed}</StatusChip>}</td>
                <td className={th}>{x.reference ?? '—'}</td><td className={num}>{amt(x.total)}</td>
              </tr>
            ))}
          </Table>
        </Card>
      )}</Loaded>
    </div>
  );
}

export default function Gst() {
  const [tab, setTab] = useState<Tab>('sales');
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={S.title} subtitle={S.subtitle} />
      <Segmented<Tab> label={S.tabsLabel} value={tab} onChange={setTab} options={(Object.keys(S.tabs) as Tab[]).map((k) => ({ value: k, label: S.tabs[k] }))} />
      {tab === 'sales' && <RegisterView side="outward" />}
      {tab === 'purchase' && <RegisterView side="inward" />}
      {tab === 'gstr1' && <Gstr1View />}
      {tab === 'gstr3b' && <Gstr3bView />}
      {tab === 'payments' && <PaymentsView />}
      <p className="text-xs text-ink-muted">{fin.forCa} {fin.fromJournals}</p>
    </div>
  );
}
