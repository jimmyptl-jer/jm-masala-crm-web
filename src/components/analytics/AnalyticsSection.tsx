/**
 * The "Analytics" section of the Reports page (owner, 23 Dec 2026): quotation and Proforma Invoice breakdowns for a period, and the CSV
 * exports. Period: this month, last month, this financial year (default) or custom dates (India dates, both included). Quotations can be
 * narrowed to one salesperson (the names come from the API).
 *   Quotations (GET /reports/quotations; admin and sales): issued, value per currency and in rupees, pending response, accepted, converted
 *   to PI, rejected, expired, conversion rate (and of decided only), average value, accepted value; tables by product (quotations, MT,
 *   value), by buyer (top 10 by value) and by salesperson.
 *   Proforma Invoices (GET /reports/pis; admin, sales, accounts): counts by status, PI value, received, outstanding, overdue (with the
 *   rule), top outstanding buyers.
 *   Export CSV (GET /exports/quotations.csv, pis.csv, payments.csv, buyers.csv): each button only for a role that may call it.
 * Every figure is the API's (decimal text shown with moneyShort); nothing is added up in the browser. Tables use `rt` (cards on phones).
 * Mounted by pages/Reports.tsx with the id "analytics" (the list pages' tiles link to /reports#analytics).
 */
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Section } from '@/components/reports/parts';
import { Button, EmptyState, ErrorNote, Input, Segmented, Select, Spinner, errorMessage, useToast } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { CSV_PATH, downloadCsv, periodOf, validPeriod, type CsvKind, type MoneyJson, type PeriodKind, type PisReport, type QuotationsReport } from '@/lib/analytics';
import { hasRoute } from '@/lib/config';
import { moneyShort, qty } from '@/lib/format';
import { analytics as s } from '@/strings/analytics';
import { pctText, perCurrency } from './DashboardTiles';

const KINDS: PeriodKind[] = ['month', 'last_month', 'fy', 'custom'];
const CSV_KINDS: CsvKind[] = ['quotations', 'pis', 'payments', 'buyers'];
const thR = 'px-3 py-2 text-right';
const tdR = 'px-3 py-3 text-right tabular-nums';
const head = 'border-b-[1.5px] border-line-strong text-xs font-semibold text-ink-muted';

/** Per currency, and the rupee total under it when there are several currencies. */
function Money({ m }: { m: MoneyJson }) {
  return (
    <span className="block break-words">
      {perCurrency(m)}
      {m.by_currency.length > 1 && <span className="block text-xs font-normal text-ink-muted">{s.combined(moneyShort(m.combined_inr, 'INR'))}</span>}
    </span>
  );
}

function Figure({ label, children }: { label: string; children: ReactNode }) {
  return <div className="min-w-0"><dt className="text-xs font-medium text-ink-muted">{label}</dt><dd className="break-words text-lg font-bold tabular-nums text-ink">{children}</dd></div>;
}

function Sub({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <div className="mt-2 border-t border-line-soft pt-3">
      <h3 className="px-5 text-sm font-semibold text-ink">{title}{note && <span className="ml-2 text-xs font-normal text-ink-muted">{note}</span>}</h3>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function Load<T>({ q, children }: { q: { isPending: boolean; isError: boolean; error: unknown; data?: T; refetch: () => unknown }; children: (d: T) => ReactNode }) {
  if (q.isPending) return <Spinner />;
  if (q.isError || q.data === undefined) return <div className="px-5 pb-4"><ErrorNote error={q.error} onRetry={() => void q.refetch()} /></div>;
  return <>{children(q.data)}</>;
}

export function AnalyticsSection() {
  const toast = useToast();
  const [kind, setKind] = useState<PeriodKind>('fy');
  const [custom, setCustom] = useState(() => periodOf('fy'));
  const [owner, setOwner] = useState('');
  const [busy, setBusy] = useState<CsvKind | null>(null);
  const period = kind === 'custom' ? custom : periodOf(kind);
  const valid = validPeriod(period);
  const quotesOn = hasRoute('GET', '/reports/quotations');
  const pisOn = hasRoute('GET', '/reports/pis');
  const csvOn = CSV_KINDS.filter((k) => hasRoute('GET', CSV_PATH[k]));

  const pq = qs({ from: period.from, to: period.to });
  const quotes = useQuery({ queryKey: ['reports', 'quotations', period.from, period.to, owner], queryFn: () => api.get<QuotationsReport>(`/reports/quotations${qs({ from: period.from, to: period.to, owner })}`), enabled: quotesOn && valid });
  const pis = useQuery({ queryKey: ['reports', 'pis', period.from, period.to], queryFn: () => api.get<PisReport>(`/reports/pis${pq}`), enabled: pisOn && valid });

  // the page was opened from a list page's "Analytics" link: bring the section into view once its figures are in (the sections above
  // grow as their own figures arrive, so this runs again on each answer until the person scrolls themselves)
  const loaded = `${quotes.status}/${pis.status}`;
  const scrolled = useRef(false);
  useEffect(() => {
    if (window.location.hash !== '#analytics' || scrolled.current) return;
    const el = document.getElementById('analytics');
    el?.scrollIntoView({ block: 'start' });
    const stop = () => { scrolled.current = true; };
    window.addEventListener('wheel', stop, { once: true, passive: true });
    window.addEventListener('touchmove', stop, { once: true, passive: true });
    return () => { window.removeEventListener('wheel', stop); window.removeEventListener('touchmove', stop); };
  }, [loaded]);

  if (!quotesOn && !pisOn && !csvOn.length) return null;

  const exportCsv = async (k: CsvKind) => {
    setBusy(k);
    try {
      const query = k === 'quotations' ? qs({ from: period.from, to: period.to, owner }) : pq;
      await downloadCsv(k, query, `${k === 'pis' ? 'proforma-invoices' : k}-${period.from}-to-${period.to}.csv`);
    } catch (e) { toast(errorMessage(e) || s.exportFailed, 'error'); } finally { setBusy(null); }
  };

  return (
    <section id="analytics" aria-label={s.title} className="scroll-mt-20 space-y-5">
      <Section title={s.title} note={s.note}>
        <div className="space-y-3 px-5 pb-4">
          <div className="max-w-xl"><Segmented label={s.period} value={kind} onChange={setKind} options={KINDS.map((k) => ({ value: k, label: s.periods[k]! }))} /></div>
          <div className="flex flex-wrap items-end gap-3">
            {kind === 'custom' && (
              <>
                <Input type="date" label={s.from} value={custom.from} max={custom.to} onChange={(e) => setCustom((x) => ({ ...x, from: e.target.value }))} wrapperClassName="w-full min-[400px]:w-[11rem]" />
                <Input type="date" label={s.to} value={custom.to} min={custom.from} onChange={(e) => setCustom((x) => ({ ...x, to: e.target.value }))} wrapperClassName="w-full min-[400px]:w-[11rem]" />
              </>
            )}
            {quotesOn && (
              <Select label={s.owner} value={owner} onChange={(e) => setOwner(e.target.value)} wrapperClassName="w-full min-[400px]:w-[14rem]">
                <option value="">{s.everyone}</option>
                {(quotes.data?.owners ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
              </Select>
            )}
          </div>
          {csvOn.length > 0 && (
            <div>
              <p className="mb-1 text-[12.5px] font-bold text-ink-muted">{s.export}</p>
              <div className="flex flex-wrap gap-2">
                {csvOn.map((k) => (
                  <Button key={k} variant="secondary" onClick={() => void exportCsv(k)} loading={busy === k} disabled={!valid || busy !== null}>
                    {busy !== k && <Download className="h-4 w-4" aria-hidden />}{s.exports[k]}
                  </Button>
                ))}
              </div>
              <p className="mt-1 text-xs text-ink-muted">{s.exportNote}</p>
            </div>
          )}
        </div>
      </Section>

      {quotesOn && (
        <Section title={s.quotesTitle}>
          <Load q={quotes}>{(r) => r.totals.issued === 0 ? <EmptyState title={s.none} /> : (
            <div className="pb-2">
              <dl className="grid grid-cols-2 gap-3 px-5 pb-3 text-sm sm:grid-cols-4">
                <Figure label={s.qIssued}>{r.totals.issued}</Figure>
                <Figure label={s.qPending}>{r.totals.pending}</Figure>
                <Figure label={s.qAccepted}>{r.totals.accepted}</Figure>
                <Figure label={s.qConverted}>{r.totals.converted}</Figure>
                <Figure label={s.qRejected}>{r.totals.rejected}</Figure>
                <Figure label={s.qExpired}>{r.totals.expired}</Figure>
                <Figure label={s.qConversion}>{pctText(r.totals.conversion_rate)}</Figure>
                <Figure label={s.qDecided}>{pctText(r.totals.decided_conversion_rate)}</Figure>
              </dl>
              <dl className="grid grid-cols-1 gap-3 px-5 pb-3 text-sm sm:grid-cols-3">
                <Figure label={s.qValue}><Money m={r.totals.value} /></Figure>
                <Figure label={s.qWonValue}><Money m={r.totals.won_value} /></Figure>
                <Figure label={s.qAverage}>
                  <span className="block break-words">{r.totals.average.by_currency.map((a) => moneyShort(a.average, a.currency)).join(' · ') || '—'}</span>
                  {r.totals.average.by_currency.length > 1 && r.totals.average.combined_inr && <span className="block text-xs font-normal text-ink-muted">{s.combined(moneyShort(r.totals.average.combined_inr, 'INR'))}</span>}
                </Figure>
              </dl>
              {r.totals.value.unconverted > 0 && r.totals.value.by_currency.length > 1 && <p className="px-5 pb-2 text-xs text-ink-muted">{s.unconverted(r.totals.value.unconverted)}</p>}

              <Sub title={s.byProduct}>
                <div className="md:overflow-x-auto"><table className="rt w-full text-left text-[13.5px]">
                  <thead><tr className={head}><th className="px-5 py-2">{s.colProduct}</th><th className={thR}>{s.colQuotes}</th><th className={thR}>{s.colMt}</th><th className="px-5 py-2 text-right">{s.colValue}</th></tr></thead>
                  <tbody className="divide-y divide-line-soft">{r.products.map((x) => (
                    <tr key={x.product}>
                      <td className="break-words px-5 py-3 font-semibold text-ink">{x.product}</td>
                      <td className={tdR}>{x.quotes}</td>
                      <td className={tdR}>{[x.quantity_mt ? qty(x.quantity_mt) : '', ...x.other_quantity.map((o) => `${qty(o.quantity)} ${o.unit}`)].filter(Boolean).join(' + ') || '—'}</td>
                      <td className="px-5 py-3 text-right tabular-nums"><Money m={x.value} /></td>
                    </tr>
                  ))}</tbody>
                </table></div>
              </Sub>

              <Sub title={s.byBuyer} note={r.buyers.length > 10 ? s.buyersTop : undefined}>
                <div className="md:overflow-x-auto"><table className="rt w-full text-left text-[13.5px]">
                  <thead><tr className={head}><th className="px-5 py-2">{s.colBuyer}</th><th className={thR}>{s.colIssued}</th><th className={thR}>{s.colAccepted}</th><th className={thR}>{s.colRate}</th><th className="px-5 py-2 text-right">{s.colValue}</th></tr></thead>
                  <tbody className="divide-y divide-line-soft">{r.buyers.slice(0, 10).map((x) => (
                    <tr key={x.buyer_id}>
                      <td className="break-words px-5 py-3 font-semibold text-ink"><Link to={`/buyers/${x.buyer_id}`} className="hover:underline">{x.buyer_name || '—'}</Link></td>
                      <td className={tdR}>{x.issued}</td><td className={tdR}>{x.won}</td><td className={tdR}>{pctText(x.conversion_rate)}</td>
                      <td className="px-5 py-3 text-right tabular-nums"><Money m={x.value} /></td>
                    </tr>
                  ))}</tbody>
                </table></div>
              </Sub>

              <Sub title={s.bySalesperson}>
                <div className="md:overflow-x-auto"><table className="rt w-full text-left text-[13.5px]">
                  <thead><tr className={head}><th className="px-5 py-2">{s.colName}</th><th className={thR}>{s.colIssued}</th><th className={thR}>{s.colPending}</th><th className={thR}>{s.colAccepted}</th><th className={thR}>{s.colConverted}</th><th className={thR}>{s.colRejected}</th><th className={thR}>{s.colRate}</th><th className="px-5 py-2 text-right">{s.colValue}</th></tr></thead>
                  <tbody className="divide-y divide-line-soft">{r.salespeople.map((x) => (
                    <tr key={x.name || '-'}>
                      <td className="break-words px-5 py-3 font-semibold text-ink">{x.name || s.noOwner}</td>
                      <td className={tdR}>{x.issued}</td><td className={tdR}>{x.pending}</td><td className={tdR}>{x.won}</td><td className={tdR}>{x.converted}</td><td className={tdR}>{x.rejected}</td><td className={tdR}>{pctText(x.conversion_rate)}</td>
                      <td className="px-5 py-3 text-right tabular-nums"><Money m={x.value} /></td>
                    </tr>
                  ))}</tbody>
                </table></div>
              </Sub>
            </div>
          )}</Load>
        </Section>
      )}

      {pisOn && (
        <Section title={s.pisTitle}>
          <Load q={pis}>{(r) => r.counts.total === 0 ? <EmptyState title={s.none} /> : (
            <div className="pb-2">
              <dl className="grid grid-cols-2 gap-3 px-5 pb-3 text-sm sm:grid-cols-4">
                <Figure label={s.pTotal}>{r.counts.total}</Figure>
                <Figure label={s.pAwaiting}>{r.counts.awaiting_advance}</Figure>
                <Figure label={s.pPartial}>{r.counts.partially_paid}</Figure>
                <Figure label={s.pAdvance}>{r.counts.advance_received}</Figure>
                <Figure label={s.pProcessing}>{r.counts.processing}</Figure>
                <Figure label={s.pDispatched}>{r.counts.dispatched}</Figure>
                <Figure label={s.pCompleted}>{r.counts.completed}</Figure>
                <Figure label={s.pCancelled}>{r.counts.cancelled}</Figure>
              </dl>
              <dl className="grid grid-cols-1 gap-3 px-5 pb-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <Figure label={s.pValue}><Money m={r.value} /></Figure>
                <Figure label={s.pReceived}><Money m={r.received} /></Figure>
                <Figure label={s.pOutstanding}><Money m={r.outstanding} /></Figure>
                <Figure label={s.pOverdue}>
                  {r.overdue.count}
                  <span className="block text-xs font-normal text-ink-muted">{s.tOverdueSub(r.overdue.advance.count, r.overdue.balance.count, r.overdue_days)}</span>
                </Figure>
              </dl>
              <p className="px-5 pb-2 text-xs text-ink-muted">{s.pOverdueNote(r.overdue_days)}</p>

              {r.top_outstanding.length > 0 && (
                <Sub title={s.topOutstanding}>
                  <div className="md:overflow-x-auto"><table className="rt w-full text-left text-[13.5px]">
                    <thead><tr className={head}><th className="px-5 py-2">{s.colBuyer}</th><th className={thR}>{s.colPis}</th><th className="px-5 py-2 text-right">{s.colOutstanding}</th></tr></thead>
                    <tbody className="divide-y divide-line-soft">{r.top_outstanding.map((x) => (
                      <tr key={x.buyer_id}>
                        <td className="break-words px-5 py-3 font-semibold text-ink"><Link to={`/buyers/${x.buyer_id}`} className="hover:underline">{x.buyer_name || '—'}</Link></td>
                        <td className={tdR}>{x.pis}</td>
                        <td className="px-5 py-3 text-right font-semibold tabular-nums text-ink"><Money m={x.outstanding} /></td>
                      </tr>
                    ))}</tbody>
                  </table></div>
                </Sub>
              )}
            </div>
          )}</Load>
        </Section>
      )}
    </section>
  );
}
