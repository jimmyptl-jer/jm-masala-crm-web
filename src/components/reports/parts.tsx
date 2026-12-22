/**
 * Small display pieces of the Reports page: a figure tile, a section card with a heading, and the month bars. All figures are text from
 * the API; the bars only compare the API's numbers for their height (no money is added up here). Calls no API.
 */
import type { ReactNode } from 'react';
import { Card } from '@/components/ui';
import { moneyShort } from '@/lib/format';
import { reports as s } from '@/strings/reports';
import type { SalesRow } from './types';

export function Tile({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <Card className="min-w-0 px-[18px] py-4">
      <p className="text-[12.5px] font-semibold text-ink-muted">{label}</p>
      <div className="mt-1 break-words text-2xl font-bold tabular-nums text-ink">{value}</div>
      {note && <p className="text-[12.5px] text-ink-muted">{note}</p>}
    </Card>
  );
}

export function Section({ title, note, actions, children }: { title: string; note?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <Card className="min-w-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        {actions}
      </div>
      {note && <p className="px-5 pt-1 text-xs text-ink-muted">{note}</p>}
      <div className="mt-2">{children}</div>
    </Card>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 'Jul 26' from '2026-07'. */
export const monthLabel = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1] ?? ym} ${ym.slice(2, 4)}`;

/** Simple bars of value excl. GST per month for one currency (the design's "Sales by month"). Scrolls inside its card when there are many months. */
export function MonthBars({ rows, currency }: { rows: SalesRow[]; currency: string }) {
  const list = rows.filter((r) => r.currency === currency);
  const max = Math.max(...list.map((r) => Number(r.value_ex_gst)), 0);
  if (!list.length) return null;
  return (
    <figure className="px-5 pb-4">
      <figcaption className="mb-2 text-xs font-semibold text-ink-muted">{s.barsTitle(currency)}</figcaption>
      <div className="overflow-x-auto">
        <div className="flex h-44 min-w-full items-end gap-2 border-b border-line-strong pt-2" style={{ width: `max(100%, ${list.length * 44}px)` }}>
          {list.map((r) => {
            const h = max > 0 ? Math.max(2, Math.round((Number(r.value_ex_gst) / max) * 140)) : 2;
            return (
              <div key={r.key} className="flex min-w-[36px] flex-1 flex-col items-center justify-end">
                <div className="w-full rounded-t bg-paprika-700" style={{ height: `${h}px` }} title={`${monthLabel(r.key)}: ${moneyShort(r.value_ex_gst, r.currency)}`} aria-hidden />
              </div>
            );
          })}
        </div>
        <div className="flex min-w-full gap-2" style={{ width: `max(100%, ${list.length * 44}px)` }}>
          {list.map((r) => <div key={r.key} className="min-w-[36px] flex-1 pt-1.5 text-center text-[11.5px] text-ink-muted">{monthLabel(r.key)}</div>)}
        </div>
      </div>
    </figure>
  );
}
