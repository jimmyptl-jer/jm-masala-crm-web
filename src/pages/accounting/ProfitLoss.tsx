/**
 * Profit & loss (route `/accounting/pnl`; admin, accounts, auditor). For a period (default the financial year so far) against the previous
 * period, the same dates last year or nothing: revenue (domestic and export), less cost of goods sold = gross profit, then other income,
 * direct, selling, indirect, finance, depreciation, FX and stock loss = net profit; below it every account by section.
 * API: GET /accounting/reports/pnl?from&to&compare (CSV, Excel and the print page from the same route). Every figure is the API's.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FigureTable, Loaded, PeriodFilter, ReportActions, amt, type FigRow } from '@/components/finreports/parts';
import { PageHeader, Select } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { periodOf } from '@/lib/analytics';
import { date } from '@/lib/format';
import type { PnlReport } from '@/lib/finreports';
import { fin } from '@/strings/finreports';

const P = fin.pnl;
const PATH = '/accounting/reports/pnl';

export default function ProfitLoss() {
  const [period, setPeriod] = useState(() => periodOf('fy'));
  const [compare, setCompare] = useState<'previous' | 'last_year' | 'none'>('previous');
  const query = { from: period.from, to: period.to, compare };
  const q = useQuery({ queryKey: ['accounting', 'pnl', period.from, period.to, compare], queryFn: () => api.get<PnlReport>(`${PATH}${qs(query)}`) });
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={P.title} subtitle={P.subtitle} action={<ReportActions path={PATH} q={query} filename={`profit-and-loss-${period.from}-to-${period.to}`} />} />
      <PeriodFilter from={period.from} to={period.to} onFrom={(from) => setPeriod((p) => ({ ...p, from }))} onTo={(to) => setPeriod((p) => ({ ...p, to }))}>
        <Select label={P.compare} value={compare} onChange={(e) => setCompare(e.target.value as typeof compare)}>
          <option value="previous">{P.previous}</option><option value="last_year">{P.lastYear}</option><option value="none">{P.none}</option>
        </Select>
      </PeriodFilter>
      <Loaded q={q}>{(r) => {
        const cmp = !!r.compare;
        const head = [fin.particulars, `${date(r.from)} – ${date(r.to)}`, ...(cmp ? [`${date(r.compare!.from)} – ${date(r.compare!.to)}`] : [])];
        const vals = (a: string, p: string | null) => [a, ...(cmp ? [p] : [])];
        const summary: FigRow[] = r.summary.map((l) => ({ key: l.key, label: l.label, values: vals(l.amount, l.previous), strong: l.strong, sub: l.key === 'revenue' ? P.revenueSplit(amt(r.revenue.domestic), amt(r.revenue.export)) : undefined }));
        const detail: FigRow[] = r.sections.filter((s) => s.rows.length).flatMap((s) => [
          { key: `h-${s.key}`, label: s.label, values: [], heading: true },
          ...s.rows.map((row) => ({ key: row.account_id, label: <Link to={`/accounting/ledger/${row.account_id}`} className="font-semibold text-paprika hover:underline">{row.code} {row.name}</Link>, sub: row.market ? (row.market === 'export' ? P.export : P.domestic) : undefined, values: vals(row.amount, row.previous) })),
          { key: `t-${s.key}`, label: `${fin.total} ${s.label.toLowerCase()}`, values: vals(s.total, s.previous), strong: true },
        ]);
        return (
          <>
            <FigureTable head={head} rows={summary} />
            {detail.length > 0 && <FigureTable title={P.details} head={head} rows={detail} />}
            <p className="text-xs text-ink-muted">{fin.fromJournals}</p>
          </>
        );
      }}</Loaded>
    </div>
  );
}
