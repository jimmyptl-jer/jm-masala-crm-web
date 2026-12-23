/**
 * Balance sheet (route `/accounting/balance-sheet`; admin, accounts, auditor) as of a date (default today): assets and liabilities by group
 * with their accounts, equity (capital, drawings, retained earnings and the profit of the year to date), and whether it balances (a red
 * warning with the difference when it does not). API: GET /accounting/reports/balance-sheet?as_of (CSV, Excel, print page). Figures are the API's.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FilterBar } from '@/components/accounting/foundation';
import { CheckBanner, FigureTable, Loaded, ReportActions, amt, type FigRow } from '@/components/finreports/parts';
import { Input, PageHeader } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { todayIST } from '@/lib/format';
import type { BalanceSheet as Bs, BsGroup } from '@/lib/finreports';
import { fin } from '@/strings/finreports';

const B = fin.bs;
const PATH = '/accounting/reports/balance-sheet';

const groupRows = (groups: BsGroup[]): FigRow[] => groups.flatMap((g) => [
  { key: `h-${g.group}`, label: g.label, values: [], heading: true },
  ...g.rows.map((r) => ({ key: r.account_id, label: <Link to={`/accounting/ledger/${r.account_id}`} className="font-semibold text-paprika hover:underline">{r.code} {r.name}</Link>, values: [r.amount] })),
  ...(g.rows.length > 1 ? [{ key: `t-${g.group}`, label: `${fin.total} ${g.label.toLowerCase()}`, values: [g.total], strong: true }] : []),
]);

export default function BalanceSheet() {
  const [asOf, setAsOf] = useState(todayIST());
  const q = useQuery({ queryKey: ['accounting', 'balance-sheet', asOf], queryFn: () => api.get<Bs>(`${PATH}${qs({ as_of: asOf })}`) });
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={B.title} subtitle={B.subtitle} action={<ReportActions path={PATH} q={{ as_of: asOf }} filename={`balance-sheet-${asOf}`} />} />
      <FilterBar><Input label={fin.asOf} type="date" value={asOf} onChange={(e) => e.target.value && setAsOf(e.target.value)} /></FilterBar>
      <Loaded q={q}>{(r) => (
        <>
          <CheckBanner ok={r.balanced} okText={`${B.balanced}: ${B.totalAssets} ${amt(r.assets.total)} = ${B.le} ${amt(r.liabilities_and_equity)}`} badText={B.unbalanced(amt(r.difference))} />
          <div className="grid gap-4 xl:grid-cols-2">
            <FigureTable title={B.assets} head={[fin.account, fin.amount]} rows={[...groupRows(r.assets.groups), { key: 'ta', label: B.totalAssets, values: [r.assets.total], strong: true }]} />
            <div className="space-y-4">
              <FigureTable title={B.liabilities} head={[fin.account, fin.amount]} rows={[...groupRows(r.liabilities.groups), { key: 'tl', label: B.totalLiabilities, values: [r.liabilities.total], strong: true }]} />
              <FigureTable title={B.equity} head={[fin.particulars, fin.amount]} rows={[
                ...r.equity.rows.map((e) => ({ key: e.key, label: e.label, values: [e.amount] })),
                { key: 'te', label: B.totalEquity, values: [r.equity.total], strong: true },
                { key: 'le', label: B.le, values: [r.liabilities_and_equity], strong: true },
              ]} />
            </div>
          </div>
          <p className="text-xs text-ink-muted">{fin.fromJournals}</p>
        </>
      )}</Loaded>
    </div>
  );
}
