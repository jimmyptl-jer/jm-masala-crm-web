/**
 * Accounting dashboard (route `/accounting`; admin, accounts and the CA's auditor). Part E's finance dashboard, in place of part A's
 * placeholder: whether automatic posting is on (Settings `accounting.auto_post`), six tiles (cash and bank, receivables, payables, inventory
 * value, GST payable, net profit of the financial year so far), revenue and expenses by month (bars), the top debtors and one card per
 * accounting page from the one menu list (lib/accountingNav.ts).
 * API: GET /accounting/reports/dashboard (every figure, from posted journals); GET /settings (the auto-post flag) for the roles that may read it.
 * The bars only compare the API's figures for their height; nothing is added up here. Colours are Tailwind tokens.
 */
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { amt, Loaded } from '@/components/finreports/parts';
import { monthLabel } from '@/components/reports/parts';
import { Card, PageHeader, StatGrid, StatTile } from '@/components/ui';
import { api } from '@/lib/api';
import { ACCOUNTING_NAV } from '@/lib/accountingNav';
import { hasRoute } from '@/lib/config';
import { date } from '@/lib/format';
import { isNeg, type FinanceDashboard } from '@/lib/finreports';
import { useSettings } from '@/lib/hooks';
import { G } from '@/lib/roles';
import { fin } from '@/strings/finreports';

const S = fin.dashboard;

function MonthBars({ months }: { months: FinanceDashboard['months'] }) {
  if (!months.length) return <p className="px-4 pb-4 text-sm text-ink-muted md:px-5">{S.noMonths}</p>;
  const max = Math.max(...months.flatMap((m) => [Math.abs(Number(m.revenue)), Math.abs(Number(m.expenses))]), 0);
  const h = (v: string) => (max > 0 ? Math.max(2, Math.round((Math.abs(Number(v)) / max) * 140)) : 2);
  return (
    <figure className="px-4 pb-4 md:px-5">
      <div className="mb-2 flex flex-wrap gap-4 text-xs font-semibold text-ink-muted">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-paprika-700" aria-hidden />{S.revenue}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-harvest-400" aria-hidden />{S.expenses}</span>
      </div>
      <div className="overflow-x-auto">
        <div className="flex h-44 min-w-full items-end gap-3 border-b border-line-strong pt-2" style={{ width: `max(100%, ${months.length * 56}px)` }}>
          {months.map((m) => (
            <div key={m.month} className="flex min-w-[44px] flex-1 items-end justify-center gap-1" title={`${monthLabel(m.month)}: ${S.revenue} ${amt(m.revenue)}, ${S.expenses} ${amt(m.expenses)}, ${S.profit} ${amt(m.profit)}`}>
              <div className="w-1/2 max-w-[22px] rounded-t bg-paprika-700" style={{ height: `${h(m.revenue)}px` }} aria-hidden />
              <div className="w-1/2 max-w-[22px] rounded-t bg-harvest-400" style={{ height: `${h(m.expenses)}px` }} aria-hidden />
            </div>
          ))}
        </div>
        <div className="flex min-w-full gap-3" style={{ width: `max(100%, ${months.length * 56}px)` }}>
          {months.map((m) => <div key={m.month} className="min-w-[44px] flex-1 pt-1.5 text-center text-[11.5px] text-ink-muted">{monthLabel(m.month)}</div>)}
        </div>
      </div>
      {/* the same figures as text, for screen readers and exact amounts */}
      <table className="sr-only"><caption>{S.chartTitle}</caption><tbody>{months.map((m) => <tr key={m.month}><th>{monthLabel(m.month)}</th><td>{amt(m.revenue)}</td><td>{amt(m.expenses)}</td><td>{amt(m.profit)}</td></tr>)}</tbody></table>
    </figure>
  );
}

export default function AccountingDashboard() {
  const { role } = useAuth();
  const settings = useSettings();
  const showFlag = hasRoute('GET', '/settings');
  const auto = (settings.data as { accounting?: { auto_post?: boolean } } | undefined)?.accounting?.auto_post === true;
  const on = hasRoute('GET', '/accounting/reports/dashboard');
  const q = useQuery({ queryKey: ['accounting', 'dashboard'], queryFn: () => api.get<FinanceDashboard>('/accounting/reports/dashboard'), enabled: on, staleTime: 30_000 });
  const pages = ACCOUNTING_NAV.filter((i) => i.to !== '/accounting' && role && (i.roles ?? G.books).includes(role));
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={S.title} subtitle={S.subtitle} />
      {showFlag && settings.data && (
        <div role="note" className={auto ? 'rounded-xl border border-success-bg bg-success-bg p-3 text-sm text-success-ink' : 'rounded-xl border border-warning-bg bg-warning-bg p-3 text-sm text-warning-ink'}>
          {auto ? S.autoOn : S.autoOff}
        </div>
      )}
      {on && (
        <Loaded q={q}>{(d) => (
          <>
            {!d.has_journals && <p role="note" className="rounded-xl border border-line bg-surface p-3 text-sm text-ink-secondary">{S.noJournals}</p>}
            <StatGrid long label={S.title} className="lg:grid-cols-3">
              <StatTile label={S.cashBank} value={amt(d.tiles.cash_bank)} sub={S.asOf(date(d.as_of))} to="/accounting/balance-sheet" />
              <StatTile label={S.receivables} value={amt(d.tiles.receivables)} sub={S.asOf(date(d.as_of))} to="/accounting/receivables" />
              <StatTile label={S.payables} value={amt(d.tiles.payables)} sub={S.asOf(date(d.as_of))} to="/accounting/balance-sheet" />
              <StatTile label={S.inventory} value={amt(d.tiles.inventory)} sub={S.asOf(date(d.as_of))} to="/accounting/balance-sheet" />
              <StatTile label={S.gstPayable} value={amt(d.tiles.gst_payable)} sub={isNeg(d.tiles.gst_payable) ? S.gstCredit : S.asOf(date(d.as_of))} to="/accounting/gst" />
              <StatTile label={S.netProfit} value={amt(d.tiles.net_profit_fy)} tone={isNeg(d.tiles.net_profit_fy) ? 'danger' : 'paprika'} sub={S.fy(d.fy)} to="/accounting/pnl" />
            </StatGrid>
            <div className="grid gap-4 lg:grid-cols-5">
              <Card className="min-w-0 overflow-hidden lg:col-span-3">
                <h2 className="px-4 pb-2 pt-4 text-[16px] font-bold text-ink md:px-5 md:text-[17px]">{S.chartTitle}</h2>
                <MonthBars months={d.months} />
              </Card>
              <Card className="min-w-0 overflow-hidden lg:col-span-2">
                <h2 className="px-4 pt-4 text-[16px] font-bold text-ink md:px-5 md:text-[17px]">{S.debtors}</h2>
                <p className="px-4 pt-1 text-xs text-ink-muted md:px-5">{S.debtorsNote}</p>
                {d.debtors.length === 0 ? <p className="p-4 text-sm text-ink-muted md:px-5">{S.noDebtors}</p> : (
                  <ul className="mt-2 divide-y divide-line-soft">
                    {d.debtors.map((x) => (
                      <li key={x.party_id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-4 py-2.5 md:px-5">
                        <Link to={`/accounting/customers/${x.party_id}`} className="min-w-0 break-words text-[14.5px] font-bold text-paprika hover:underline">{x.party_name}</Link>
                        <span className="tabular-nums font-bold text-ink">{amt(x.receivable)}</span>
                        {x.advance !== '0.00' && <span className="w-full text-xs text-ink-muted">{S.advance} {amt(x.advance)} · {S.net} {amt(x.net)}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </>
        )}</Loaded>
      )}
      <h2 className="pt-1 text-[16px] font-bold text-ink md:text-[17px]">{S.reports}</h2>
      <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 lg:grid-cols-4">
        {pages.map((p) => (
          <Link key={p.to} to={p.to} className="block h-full">
            <Card className="flex h-full items-center gap-3 p-4 transition-colors hover:bg-surface-hover">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-paprika-50 text-paprika" aria-hidden><p.icon className="h-5 w-5" strokeWidth={1.75} /></span>
              <span className="min-w-0 flex-1 break-words text-[14.5px] font-bold text-ink">{p.label}</span>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
