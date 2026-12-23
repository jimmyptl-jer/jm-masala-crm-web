/**
 * TDS (route `/accounting/tds`; admin, accounts, auditor) for a period: by section and by party, payable (deducted by us from suppliers)
 * and receivable (deducted by buyers from us), and the TDS accounts' balances at the period end.
 * API: GET /accounting/reports/tds?from&to (CSV, Excel, print page). Figures are the API's.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { FigureTable, Loaded, PeriodFilter, ReportActions } from '@/components/finreports/parts';
import { EmptyState, PageHeader } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { periodOf } from '@/lib/analytics';
import { date } from '@/lib/format';
import type { TdsReport } from '@/lib/finreports';
import { fin } from '@/strings/finreports';

const T = fin.tds;
const PATH = '/accounting/reports/tds';
const sideLabel = (s: 'payable' | 'receivable') => (s === 'payable' ? T.payable : T.receivable);

export default function Tds() {
  const [period, setPeriod] = useState(() => periodOf('fy'));
  const query = { from: period.from, to: period.to };
  const q = useQuery({ queryKey: ['accounting', 'tds', period.from, period.to], queryFn: () => api.get<TdsReport>(`${PATH}${qs(query)}`) });
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={T.title} subtitle={T.subtitle} action={<ReportActions path={PATH} q={query} filename={`tds-${period.from}-to-${period.to}`} />} />
      <PeriodFilter from={period.from} to={period.to} onFrom={(from) => setPeriod((p) => ({ ...p, from }))} onTo={(to) => setPeriod((p) => ({ ...p, to }))} />
      <Loaded q={q}>{(r) => (
        <>
          {r.by_section.length === 0 ? <EmptyState title={fin.empty} /> : (
            <>
              <FigureTable title={T.bySection} head={[T.section, T.taxable, T.tds]} rows={r.by_section.map((s) => ({ key: `${s.side}-${s.section}`, label: s.section, sub: sideLabel(s.side), values: [s.taxable, s.tds] }))} />
              <FigureTable title={T.byParty} head={[T.party, T.taxable, T.tds]} rows={r.rows.map((x) => ({ key: `${x.side}-${x.section}-${x.party_id ?? ''}`, label: x.party_name || '—', sub: `${sideLabel(x.side)} · ${T.section} ${x.section} · ${T.entries} ${x.entries}`, values: [x.taxable, x.tds] }))} />
            </>
          )}
          {r.balances.length > 0 && <FigureTable title={T.balances} head={[fin.account, T.balanceOn(date(r.to))]} rows={r.balances.map((b) => ({ key: b.code, label: `${b.code} ${b.name}`, sub: sideLabel(b.side), values: [b.closing] }))} />}
          <p className="text-xs text-ink-muted">{fin.fromJournals}</p>
        </>
      )}</Loaded>
    </div>
  );
}
