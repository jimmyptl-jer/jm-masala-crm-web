/**
 * The dashboard tiles on top of the Quotations list (`QuoteDashboardTiles`, GET /reports/quotations) and the Proforma Invoices list
 * (`PiDashboardTiles`, GET /reports/pis), for the financial year so far. Four stat tiles each (two per row on a phone, four from lg up),
 * and a link to the Analytics section of /reports. Each shows only when the role may call its route (hasRoute): quotations for admin and
 * sales, PIs for admin, sales and accounts; warehouse sees neither. Every figure is the API's; amounts are shown with `moneyShort` and
 * nothing is added up here. Also the small money helpers the Analytics section uses.
 */
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { StatGrid, StatTile } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { periodOf, type MoneyJson, type PisReport, type QuotationsReport } from '@/lib/analytics';
import { hasRoute } from '@/lib/config';
import { moneyShort } from '@/lib/format';
import { analytics as s } from '@/strings/analytics';

/** "$1,20,000 · ₹5,56,500": each currency as the API added it. */
export const perCurrency = (m: MoneyJson): string => (m.by_currency.length ? m.by_currency.map((c) => moneyShort(c.total, c.currency)).join(' · ') : '—');
/** The combined rupee figure, or the single currency when there is only one. */
export const headline = (m: MoneyJson): string => {
  if (!m.by_currency.length) return moneyShort('0', 'INR');
  const only = m.by_currency.length === 1 ? m.by_currency[0] : undefined;
  return only ? moneyShort(only.total, only.currency) : moneyShort(m.combined_inr, 'INR');
};
export const pctText = (v: string | null) => (v === null ? '—' : `${v}%`);

function Header({ label }: { label: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <p className="text-[12.5px] font-bold text-ink-muted">{label}</p>
      <Link to="/reports#analytics" className="inline-flex min-h-tap items-center text-sm font-semibold text-paprika hover:underline">{s.openAnalytics}</Link>
    </div>
  );
}

const fyQuery = () => { const p = periodOf('fy'); return { p, q: qs({ from: p.from, to: p.to }) }; };

/** Quotations: issued (value), pending response, accepted, conversion rate. */
export function QuoteDashboardTiles() {
  const on = hasRoute('GET', '/reports/quotations');
  const { p, q } = fyQuery();
  const r = useQuery({ queryKey: ['reports', 'quotations', p.from, p.to, ''], queryFn: () => api.get<QuotationsReport>(`/reports/quotations${q}`), enabled: on, staleTime: 60_000 });
  if (!on || r.isError) return null;
  const d = r.data?.totals;
  return (
    <div className="space-y-2">
      <Header label={s.quoteTilesLabel} />
      <StatGrid long label={s.quoteTilesLabel}>
        <StatTile label={s.tIssued} value={d ? String(d.issued) : '—'} sub={d ? perCurrency(d.value) : undefined} />
        <StatTile label={s.tPending} value={d ? String(d.pending) : '—'} sub={r.data ? s.tPendingSub(r.data.by_status.negotiating) : undefined} />
        <StatTile label={s.tWon} value={d ? String(d.won) : '—'} sub={d ? s.tWonSub(d.converted, d.rejected) : undefined} />
        <StatTile label={s.tConversion} value={d ? pctText(d.conversion_rate) : '—'} tone="paprika" sub={d ? s.tConversionSub(pctText(d.decided_conversion_rate)) : undefined} />
      </StatGrid>
    </div>
  );
}

/** Proforma Invoices: issued (value), awaiting advance, outstanding, overdue. */
export function PiDashboardTiles() {
  const on = hasRoute('GET', '/reports/pis');
  const { p, q } = fyQuery();
  const r = useQuery({ queryKey: ['reports', 'pis', p.from, p.to], queryFn: () => api.get<PisReport>(`/reports/pis${q}`), enabled: on, staleTime: 60_000 });
  if (!on || r.isError) return null;
  const d = r.data;
  return (
    <div className="space-y-2">
      <Header label={s.piTilesLabel} />
      <StatGrid long label={s.piTilesLabel}>
        <StatTile label={s.tPis} value={d ? String(d.counts.total) : '—'} sub={d ? perCurrency(d.value) : undefined} />
        <StatTile label={s.tAwaiting} value={d ? String(d.counts.awaiting_advance) : '—'} sub={d ? s.tAwaitingSub(d.counts.partially_paid) : undefined} />
        <StatTile label={s.tOutstanding} value={d ? headline(d.outstanding) : '—'} tone="paprika" sub={d ? perCurrency(d.outstanding) : undefined} />
        <StatTile label={s.tOverdue} value={d ? String(d.overdue.count) : '—'} tone={d && d.overdue.count > 0 ? 'danger' : 'default'}
          sub={d ? s.tOverdueSub(d.overdue.advance.count, d.overdue.balance.count, d.overdue_days) : undefined} />
      </StatGrid>
    </div>
  );
}
