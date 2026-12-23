/**
 * Cash flow (route `/accounting/cash-flow`; admin, accounts, auditor), indirect method, for a period (default the financial year so far):
 * net profit, non-cash items and working-capital changes (receivables, inventory, payables, advances, GST), investing (fixed assets),
 * financing (loans, capital, drawings), the net change, and the check against the cash and bank balances.
 * API: GET /accounting/reports/cash-flow?from&to (CSV, Excel, print page). Figures are the API's.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { CheckBanner, FigureTable, Loaded, PeriodFilter, ReportActions, amt, type FigRow } from '@/components/finreports/parts';
import { PageHeader } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { periodOf } from '@/lib/analytics';
import type { CashFlow as Cf, CfRow } from '@/lib/finreports';
import { fin } from '@/strings/finreports';

const C = fin.cf;
const PATH = '/accounting/reports/cash-flow';
const lines = (p: string, rows: CfRow[]): FigRow[] => rows.map((x) => ({ key: `${p}-${x.key}`, label: x.label, values: [x.amount] }));

export default function CashFlow() {
  const [period, setPeriod] = useState(() => periodOf('fy'));
  const query = { from: period.from, to: period.to };
  const q = useQuery({ queryKey: ['accounting', 'cash-flow', period.from, period.to], queryFn: () => api.get<Cf>(`${PATH}${qs(query)}`) });
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={C.title} subtitle={C.subtitle} action={<ReportActions path={PATH} q={query} filename={`cash-flow-${period.from}-to-${period.to}`} />} />
      <PeriodFilter from={period.from} to={period.to} onFrom={(from) => setPeriod((p) => ({ ...p, from }))} onTo={(to) => setPeriod((p) => ({ ...p, to }))} />
      <Loaded q={q}>{(r) => {
        const rows: FigRow[] = [
          { key: 'h-op', label: C.operating, values: [], heading: true },
          { key: 'np', label: C.netProfit, values: [r.net_profit] },
          ...lines('adj', r.operating.adjustments), ...lines('wc', r.operating.working_capital),
          { key: 't-op', label: C.netOperating, values: [r.operating.total], strong: true },
          { key: 'h-inv', label: C.investing, values: [], heading: true },
          ...lines('inv', r.investing.rows),
          { key: 't-inv', label: C.netInvesting, values: [r.investing.total], strong: true },
          { key: 'h-fin', label: C.financing, values: [], heading: true },
          ...lines('fin', r.financing.rows),
          { key: 't-fin', label: C.netFinancing, values: [r.financing.total], strong: true },
          ...(r.other.rows.length ? [{ key: 'h-oth', label: C.other, values: [], heading: true }, ...lines('oth', r.other.rows), { key: 't-oth', label: `${fin.total} ${C.other.toLowerCase()}`, values: [r.other.total], strong: true }] : []),
          { key: 'net', label: C.netChange, values: [r.net_change], strong: true },
          { key: 'open', label: C.opening, values: [r.opening_cash] },
          { key: 'close', label: C.closing, values: [r.closing_cash] },
          { key: 'chg', label: C.change, values: [r.cash_change], strong: true },
        ];
        return (
          <>
            <CheckBanner ok={r.reconciled} okText={`${C.reconciled}: ${amt(r.cash_change)}`} badText={C.unreconciled(amt(r.difference))} />
            <FigureTable head={[fin.particulars, fin.amount]} rows={rows} />
            <p className="text-xs text-ink-muted">{fin.fromJournals}</p>
          </>
        );
      }}</Loaded>
    </div>
  );
}
