/**
 * The results table of the Search page: Type / Number / Buyer / Opens, as in the design (Search.dc.html). Under 768 px the `rt` table is a
 * stack of cards (lib/responsiveTables.ts). Every row's link goes to the page the API named (`path`). Calls no API.
 */
import clsx from 'clsx';
import { Link } from 'react-router-dom';
import { search as s } from '@/strings/search';
import type { SearchResult, SearchType } from './types';

const TONE: Record<SearchType, string> = {
  buyer: 'bg-info-bg text-info-ink',
  inquiry: 'bg-surface-muted text-ink-secondary',
  quote: 'bg-warning-bg text-warning-ink',
  pi: 'bg-pi-bg text-pi-ink',
  order: 'bg-surface-muted text-ink',
  invoice: 'bg-success-bg text-success-ink',
  payment: 'bg-success-bg text-success-ink',
  dispatch: 'bg-info-bg text-info-ink',
  lot: 'bg-surface-muted text-ink-secondary',
};

export function TypeBadge({ type }: { type: SearchType }) {
  return <span className={clsx('inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-[11.5px] font-bold tracking-wide', TONE[type])}>{s.type[type] ?? type}</span>;
}

export function SearchResults({ rows }: { rows: SearchResult[] }) {
  return (
    <div className="md:overflow-x-auto">
      <table className="rt w-full text-left text-[13.5px]">
        <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-semibold text-ink-muted">
          <th scope="col" className="w-[14%] px-5 py-2">{s.colType}</th>
          <th scope="col" className="w-[30%] px-3 py-2">{s.colNumber}</th>
          <th scope="col" className="w-[30%] px-3 py-2">{s.colBuyer}</th>
          <th scope="col" className="w-[26%] px-5 py-2">{s.colOpens}</th>
        </tr></thead>
        <tbody className="divide-y divide-line-soft">{rows.map((r, i) => (
          <tr key={`${r.type}-${r.id}-${r.number}-${i}`} className="align-top hover:bg-surface-hover">
            <td className="px-5 py-3"><TypeBadge type={r.type} /></td>
            <td className="min-w-0 px-3 py-3">
              <div className="break-words font-bold text-ink">{r.number}</div>
              {r.detail && <div className="break-words text-xs text-ink-muted">{r.detail}</div>}
            </td>
            <td className="min-w-0 break-words px-3 py-3 text-ink-secondary">
              {r.buyer_id && r.buyer_name ? <Link to={`/buyers/${r.buyer_id}`} className="hover:underline">{r.buyer_name}</Link> : (r.buyer_name ?? '—')}
            </td>
            <td className="px-5 py-3"><Link to={r.path} className="font-semibold text-paprika hover:underline">{s.opens[r.type] ?? s.colOpens}</Link></td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}
