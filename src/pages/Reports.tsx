/**
 * Reports (route `/reports`), the design's Reports screen (Reports.dc.html): sales from issued Proforma Invoices (tiles, month bars, and a
 * table by month, product or buyer), inquiry and quote conversion, the most-asked products, money owed on issued PIs, commission due
 * (administrators and accounts), lead cost per order by channel and days to pay. Every figure is worked out by the API; this screen only shows it.
 * Period: from / to (India dates, both included), the financial year so far by default.
 * API: GET /reports/sales, /reports/conversion, /reports/payment-speed, /reports/lead-cost, /reports/pipeline, /payments/outstanding,
 * and for administrators and accounts GET /commissions?owed=true. Open to admin, sales and accounts (router); amounts with moneyShort (no decimals).
 */
import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { MonthBars, Section, Tile, monthLabel } from '@/components/reports/parts';
import { AnalyticsSection } from '@/components/analytics/AnalyticsSection';
import type { ConversionReport, LeadCostReport, PaymentSpeedReport, Period, Pipeline, SalesGroup, SalesReport } from '@/components/reports/types';
import { EmptyState, ErrorNote, Input, PageHeader, Segmented, Spinner } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { hasRoute } from '@/lib/config';
import { moneyShort, qty, todayIST } from '@/lib/format';
import type { CommissionTotal } from '@/lib/partners';
import type { Outstanding } from '@/lib/types';
import { reports as s } from '@/strings/reports';

const BUCKETS = ['0-15', '16-30', '31-60', '60+', 'all'] as const;

/** 1 April of the current financial year to today (India). */
function fyPeriod(): Period {
  const today = todayIST();
  const y = Number(today.slice(0, 4));
  return { from: `${Number(today.slice(5, 7)) >= 4 ? y : y - 1}-04-01`, to: today };
}

const pctText = (v: string | null) => (v === null ? '—' : `${v}%`);
const th = 'px-3 py-2';
const thR = 'px-3 py-2 text-right';
const td = 'px-3 py-3 text-ink-secondary';
const tdR = 'px-3 py-3 text-right tabular-nums';

/** Loading, error or the content of one section. */
function Load<T>({ q, children }: { q: { isPending: boolean; isError: boolean; error: unknown; data?: T; refetch: () => unknown }; children: (d: T) => ReactNode }) {
  if (q.isPending) return <Spinner />;
  if (q.isError || q.data === undefined) return <div className="px-5 pb-4"><ErrorNote error={q.error} onRetry={() => void q.refetch()} /></div>;
  return <>{children(q.data)}</>;
}

export default function Reports() {
  const [period, setPeriod] = useState<Period>(fyPeriod);
  const [group, setGroup] = useState<SalesGroup>('month');
  const on = hasRoute('GET', '/reports/sales');
  const p = qs({ from: period.from, to: period.to });
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(period.from) && /^\d{4}-\d{2}-\d{2}$/.test(period.to) && period.from <= period.to;
  const enabled = on && valid;

  const months = useQuery({ queryKey: ['reports', 'sales', 'month', period], queryFn: () => api.get<SalesReport>(`/reports/sales${p}&group=month`), enabled });
  const grouped = useQuery({ queryKey: ['reports', 'sales', group, period], queryFn: () => api.get<SalesReport>(`/reports/sales${p}&group=${group}`), enabled: enabled && group !== 'month' });
  const conversion = useQuery({ queryKey: ['reports', 'conversion', period], queryFn: () => api.get<ConversionReport>(`/reports/conversion${p}`), enabled });
  const speed = useQuery({ queryKey: ['reports', 'payment-speed', period], queryFn: () => api.get<PaymentSpeedReport>(`/reports/payment-speed${p}`), enabled });
  const leads = useQuery({ queryKey: ['reports', 'lead-cost', period], queryFn: () => api.get<LeadCostReport>(`/reports/lead-cost${p}`), enabled });
  const stages = useQuery({ queryKey: ['reports', 'pipeline'], queryFn: () => api.get<Pipeline>('/reports/pipeline'), enabled: on && hasRoute('GET', '/reports/pipeline') });
  const owedOn = hasRoute('GET', '/payments/outstanding');
  const owed = useQuery({ queryKey: ['payments', 'outstanding'], queryFn: () => api.get<Outstanding>('/payments/outstanding'), enabled: on && owedOn });
  // commission owed: admin and accounts (hasRoute checks the role)
  const commissionOn = hasRoute('GET', '/commissions');
  const commission = useQuery({ queryKey: ['commissions', true], queryFn: () => api.get<{ data: unknown[]; totals: CommissionTotal[] }>('/commissions?owed=true'), enabled: on && commissionOn });

  if (!on) return <div className="space-y-4"><PageHeader title={s.pageTitle} subtitle={s.pageSubtitle} /><p className="rounded-lg border border-line bg-surface-muted px-4 py-3 text-sm text-ink-muted">{s.unavailable}</p></div>;

  const sales = group === 'month' ? months : grouped;
  const domestic = speed.data?.by_type.find((x) => x.type === 'domestic');

  return (
    <div className="space-y-5">
      <PageHeader title={s.pageTitle} subtitle={s.pageSubtitle} />

      <div className="flex flex-wrap items-end gap-3">
        <Input type="date" label={s.from} value={period.from} max={period.to} onChange={(e) => setPeriod((x) => ({ ...x, from: e.target.value }))} wrapperClassName="w-[11rem]" />
        <Input type="date" label={s.to} value={period.to} min={period.from} onChange={(e) => setPeriod((x) => ({ ...x, to: e.target.value }))} wrapperClassName="w-[11rem]" />
        <button type="button" onClick={() => setPeriod(fyPeriod())} className="tap min-h-[44px] text-sm font-semibold text-paprika hover:underline">{s.thisFy}</button>
      </div>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Tile label={s.tileSales} value={months.data ? (months.data.totals.length ? months.data.totals.map((t) => <div key={t.currency}>{moneyShort(t.value_ex_gst, t.currency)}</div>) : '—') : '…'} note={s.tileSalesNote} />
        <Tile label={s.tileInquiryOrder} value={conversion.data ? pctText(conversion.data.inquiries.inquiry_to_order_rate) : '…'} note={conversion.data ? s.tileInquiryOrderNote(conversion.data.inquiries.received) : undefined} />
        <Tile label={s.tileWonRate} value={stages.data ? pctText(stages.data.won_rate.rate) : '…'} note={stages.data ? `${s.tileWonRateNote(stages.data.won_rate.won, stages.data.won_rate.lost)} · ${stages.data.won_rate.days} d` : undefined} />
        <Tile label={s.tileLeadCost} value={leads.data ? moneyShort(leads.data.totals.cost_per_order, 'INR') : '…'} note={s.tileLeadCostNote} />
        <Tile label={s.tileDaysToPay} value={domestic ? (domestic.avg_days ?? '—') : '…'} note={domestic ? s.tileDaysToPayNote(domestic.pis) : undefined} />
      </section>

      <Section title={s.salesTitle} note={s.salesNote} actions={<div className="w-full sm:w-auto"><Segmented value={group} onChange={setGroup} options={(['month', 'product', 'buyer'] as const).map((g) => ({ value: g, label: s.groups[g] }))} /></div>}>
        {group === 'month' && months.data && months.data.totals.map((t) => <MonthBars key={t.currency} rows={months.data!.rows} currency={t.currency} />)}
        <Load q={sales}>{(r) => r.rows.length === 0 ? <EmptyState title={s.none} /> : (
          <div className="md:overflow-x-auto"><table className="rt w-full text-left text-[13.5px]">
            <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-semibold text-ink-muted">
              <th className="px-5 py-2">{group === 'month' ? s.colMonth : group === 'product' ? s.colProduct : s.colBuyer}</th>
              <th className={thR}>{s.colPis}</th>
              {group === 'product' && <th className={thR}>{s.colQty}</th>}
              <th className={thR}>{s.colExGst}</th>
              {group !== 'product' && <th className={thR}>{s.colGst}</th>}
              {group !== 'product' && <th className="px-5 py-2 text-right">{s.colTotal}</th>}
            </tr></thead>
            <tbody className="divide-y divide-line-soft">
              {r.rows.map((x) => (
                <tr key={`${x.key}-${x.currency}`}>
                  <td className="break-words px-5 py-3 font-semibold text-ink">
                    {group === 'buyer' ? <Link to={`/buyers/${x.key}`} className="hover:underline">{x.label || '—'}</Link> : group === 'month' ? monthLabel(x.key) : x.label}
                  </td>
                  <td className={tdR}>{x.pis}</td>
                  {group === 'product' && <td className={tdR}>{(x.quantity ?? []).map((q) => `${qty(q.quantity)} ${q.unit}`).join(', ')}</td>}
                  <td className={tdR}>{moneyShort(x.value_ex_gst, x.currency)}</td>
                  {group !== 'product' && <td className={tdR}>{moneyShort(x.gst, x.currency)}</td>}
                  {group !== 'product' && <td className="px-5 py-3 text-right font-semibold tabular-nums text-ink">{moneyShort(x.total, x.currency)}</td>}
                </tr>
              ))}
              {group !== 'product' && r.totals.map((t) => (
                <tr key={`total-${t.currency}`} className="bg-surface-muted">
                  <td className="px-5 py-3 font-bold text-ink">{s.totalRow}{r.totals.length > 1 ? ` · ${t.currency}` : ''}</td>
                  <td className={tdR}>{t.pis}</td>
                  <td className={tdR}>{moneyShort(t.value_ex_gst, t.currency)}</td>
                  <td className={tdR}>{moneyShort(t.gst, t.currency)}</td>
                  <td className="px-5 py-3 text-right font-bold tabular-nums text-ink">{moneyShort(t.total, t.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}</Load>
      </Section>

      <div className="grid gap-5 xl:grid-cols-2">
        <Section title={s.conversionTitle}>
          <Load q={conversion}>{(c) => (
            <div className="space-y-4 px-5 pb-4">
              <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                {([[s.inqReceived, c.inquiries.received], [s.inqQuoted, c.inquiries.quoted], [s.inqWon, c.inquiries.won], [s.inqOrdered, c.inquiries.ordered]] as const).map(([l, v]) => (
                  <div key={l} className="min-w-0"><dt className="text-xs font-medium text-ink-muted">{l}</dt><dd className="text-lg font-bold tabular-nums text-ink">{v}</dd></div>
                ))}
              </dl>
              <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                {([[s.qIssued, c.quotes.issued], [s.qOpen, c.quotes.open], [s.qExpired, c.quotes.expired], [s.qWon, c.quotes.won], [s.qLost, c.quotes.lost]] as const).map(([l, v]) => (
                  <div key={l} className="min-w-0"><dt className="text-xs font-medium text-ink-muted">{l}</dt><dd className="text-lg font-bold tabular-nums text-ink">{v}</dd></div>
                ))}
                <div className="min-w-0"><dt className="text-xs font-medium text-ink-muted">{s.qWonRate}</dt><dd className="text-lg font-bold tabular-nums text-ink">{pctText(c.quotes.won_rate)}</dd></div>
                <div className="min-w-0"><dt className="text-xs font-medium text-ink-muted">{s.qConversion}</dt><dd className="text-lg font-bold tabular-nums text-ink">{pctText(c.quotes.conversion_rate)}</dd></div>
              </dl>
              {c.quotes.by_currency.length > 0 && (
                <ul className="space-y-1 text-sm text-ink-secondary">
                  {c.quotes.by_currency.map((m) => <li key={m.currency} className="break-words">{s.quoted} {moneyShort(m.quoted, m.currency)} · {s.wonValue} {moneyShort(m.won, m.currency)}</li>)}
                </ul>
              )}
            </div>
          )}</Load>
        </Section>

        <Section title={s.productsTitle}>
          <Load q={conversion}>{(c) => c.products.length === 0 ? <EmptyState title={s.none} /> : (
            <div className="md:overflow-x-auto"><table className="rt w-full text-left text-[13.5px]">
              <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-semibold text-ink-muted">
                <th className="px-5 py-2">{s.colProduct}</th><th className={thR}>{s.colInquiries}</th><th className={thR}>{s.colWon}</th><th className="px-5 py-2 text-right">{s.colWinRate}</th>
              </tr></thead>
              <tbody className="divide-y divide-line-soft">{c.products.map((x) => (
                <tr key={x.product}><td className="break-words px-5 py-3 font-semibold text-ink">{x.product}</td><td className={tdR}>{x.inquiries}</td><td className={tdR}>{x.won}</td><td className="px-5 py-3 text-right tabular-nums">{pctText(x.win_rate)}</td></tr>
              ))}</tbody>
            </table></div>
          )}</Load>
        </Section>
      </div>

      {(owedOn || commissionOn) && (
        <div className="grid gap-5 xl:grid-cols-2">
          {owedOn && (
            <Section title={s.receivablesTitle} actions={<Link to="/payments" className="inline-flex min-h-tap items-center text-sm font-semibold text-paprika hover:underline">{s.receivablesOpen}</Link>}>
              <Load q={owed}>{(o) => Object.keys(o.totals).length === 0 ? <EmptyState title={s.noneOwed} /> : (
                <div className="md:overflow-x-auto"><table className="rt w-full text-left text-[13.5px]">
                  <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-semibold text-ink-muted">
                    <th className="px-5 py-2">{s.colCurrency}</th>{BUCKETS.map((b) => <th key={b} className={b === 'all' ? 'px-5 py-2 text-right' : thR}>{s.bucket[b]}</th>)}
                  </tr></thead>
                  <tbody className="divide-y divide-line-soft">{Object.entries(o.totals).map(([cur, tot]) => (
                    <tr key={cur}><td className="px-5 py-3 font-semibold text-ink">{cur}</td>{BUCKETS.map((b) => <td key={b} className={b === 'all' ? 'px-5 py-3 text-right font-bold tabular-nums text-ink' : tdR}>{moneyShort(tot[b], cur)}</td>)}</tr>
                  ))}</tbody>
                </table></div>
              )}</Load>
            </Section>
          )}
          {commissionOn && (
            <Section title={s.commissionTitle} actions={<Link to="/commissions" className="inline-flex min-h-tap items-center text-sm font-semibold text-paprika hover:underline">{s.commissionOpen}</Link>}>
              <Load q={commission}>{(c) => c.totals.length === 0 ? <EmptyState title={s.noCommission} /> : (
                <div className="md:overflow-x-auto"><table className="rt w-full text-left text-[13.5px]">
                  <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-semibold text-ink-muted">
                    <th className="px-5 py-2">{s.colCurrency}</th><th className={thR}>{s.earned}</th><th className={thR}>{s.paid}</th><th className="px-5 py-2 text-right">{s.owed}</th>
                  </tr></thead>
                  <tbody className="divide-y divide-line-soft">{c.totals.map((x) => (
                    <tr key={x.currency}><td className="px-5 py-3 font-semibold text-ink">{x.currency}</td><td className={tdR}>{moneyShort(x.earned, x.currency)}</td><td className={tdR}>{moneyShort(x.paid, x.currency)}</td><td className="px-5 py-3 text-right font-bold tabular-nums text-ink">{moneyShort(x.owed, x.currency)}</td></tr>
                  ))}</tbody>
                </table></div>
              )}</Load>
            </Section>
          )}
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        <Section title={s.leadCostTitle}>
          <Load q={leads}>{(l) => l.channels.length === 0 ? <EmptyState title={s.none} /> : (
            <div className="md:overflow-x-auto"><table className="rt w-full text-left text-[13.5px]">
              <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-semibold text-ink-muted">
                <th className="px-5 py-2">{s.colChannel}</th><th className={thR}>{s.colLeads}</th><th className={thR}>{s.colLeadCost}</th><th className={thR}>{s.colOrders}</th><th className="px-5 py-2 text-right">{s.colPerOrder}</th>
              </tr></thead>
              <tbody className="divide-y divide-line-soft">
                {l.channels.map((x) => (
                  <tr key={x.channel}><td className="break-words px-5 py-3 font-semibold text-ink">{x.channel === 'unassigned' ? s.unassigned : x.channel}</td><td className={tdR}>{x.leads}</td><td className={tdR}>{moneyShort(x.lead_cost, 'INR')}</td><td className={tdR}>{x.orders}</td><td className="px-5 py-3 text-right tabular-nums">{moneyShort(x.cost_per_order, 'INR')}</td></tr>
                ))}
                <tr className="bg-surface-muted"><td className="px-5 py-3 font-bold text-ink">{s.totalRow}</td><td className={tdR}>{l.totals.leads}</td><td className={tdR}>{moneyShort(l.totals.lead_cost, 'INR')}</td><td className={tdR}>{l.totals.orders}</td><td className="px-5 py-3 text-right font-bold tabular-nums">{moneyShort(l.totals.cost_per_order, 'INR')}</td></tr>
              </tbody>
            </table></div>
          )}</Load>
        </Section>

        <Section title={s.speedTitle} note={s.speedNote}>
          <Load q={speed}>{(sp) => (
            <div className="md:overflow-x-auto"><table className="rt w-full text-left text-[13.5px]">
              <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-semibold text-ink-muted">
                <th className="px-5 py-2">{s.colBuyer}</th><th className={th}>{s.colType}</th><th className={thR}>{s.colPis}</th><th className="px-5 py-2 text-right">{s.colAvgDays}</th>
              </tr></thead>
              <tbody className="divide-y divide-line-soft">
                {sp.by_type.map((x) => (
                  <tr key={x.type} className="bg-surface-muted"><td className="px-5 py-3 font-bold text-ink">{s.totalRow}</td><td className={td}>{s[x.type]}</td><td className={tdR}>{x.pis}</td><td className="px-5 py-3 text-right font-bold tabular-nums">{x.avg_days === null ? '—' : s.days(x.avg_days)}</td></tr>
                ))}
                {sp.buyers.map((x) => (
                  <tr key={x.buyer_id}><td className="break-words px-5 py-3 font-semibold text-ink"><Link to={`/buyers/${x.buyer_id}`} className="hover:underline">{x.buyer_name || '—'}</Link></td><td className={td} /><td className={tdR}>{x.pis}</td><td className="px-5 py-3 text-right tabular-nums">{x.avg_days === null ? '—' : s.days(x.avg_days)}</td></tr>
                ))}
              </tbody>
            </table></div>
          )}</Load>
        </Section>
      </div>

      {/* quotation and PI breakdowns for a period, and the CSV exports (owner, 23 Dec 2026) */}
      <AnalyticsSection />
    </div>
  );
}
