/**
 * Small layout pieces shared by the sales screens (Today, Buyers, Buyer page, Inquiries, Quotes, Follow-ups, Approvals) in the trade desk look
 * (white cards, 1px border, 12px radius, paprika accent):
 *  - Tiles / Tile: a row of figure tiles. Two per row on a phone, four from xl up; every tile in a row is the same height, and the figure
 *    and the line under it wrap instead of being cut off.
 *  - Chips: a wrapping row of filter chips (each at least 44 px tall, the tap-target rule), the selected one filled with paprika.
 * Pure presentation: no API calls and no money maths (figures arrive as text, already formatted).
 */
import clsx from 'clsx';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

/** The grid that holds the tiles; `cols` is how many sit in a row from xl up (two on a phone). */
export function Tiles({ label, children, cols = 4 }: { label: string; children: ReactNode; cols?: 3 | 4 }) {
  return <section aria-label={label} className={clsx('grid auto-rows-fr grid-cols-2 gap-2.5 sm:gap-3.5', cols === 4 ? 'xl:grid-cols-4' : 'lg:grid-cols-3')}>{children}</section>;
}

/**
 * One figure tile. A link when `to` is given, a button when `onClick` is given, else plain.
 * @param props.label — what the figure is. @param props.value — the figure (text, wraps). @param props.sub — the small line under it.
 * @param props.accent — the figure in paprika (the tile that asks for action). @param props.subTone — 'warn' or 'danger' for the small line.
 * @param props.pressed — for a tile that filters a list: shown selected.
 */
export function Tile({ label, value, sub, to, onClick, accent, subTone, pressed }: {
  label: string; value: ReactNode; sub?: ReactNode; to?: string; onClick?: () => void; accent?: boolean; subTone?: 'warn' | 'danger'; pressed?: boolean;
}) {
  const cls = clsx('flex h-full min-w-0 flex-col rounded-xl border bg-surface px-3.5 py-3 text-left shadow-card transition-colors sm:px-[18px] sm:py-4',
    pressed ? 'border-paprika ring-1 ring-paprika' : 'border-line', (to || onClick) && 'hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-paprika/40');
  const body = (
    <>
      <span className="block text-xs font-bold text-ink-muted sm:text-[12.5px]">{label}</span>
      <span className={clsx('mt-1 block break-words text-[22px] font-black leading-7 tabular-nums sm:text-[26px] sm:leading-8', accent ? 'text-paprika' : 'text-ink')}>{value}</span>
      {sub !== undefined && sub !== null && sub !== '' && <span className={clsx('mt-0.5 block break-words text-[11.5px] leading-4 sm:text-[12.5px]', subTone === 'warn' ? 'text-warning-ink' : subTone === 'danger' ? 'text-danger-ink' : 'text-ink-muted')}>{sub}</span>}
    </>
  );
  if (to) return <Link to={to} className={cls}>{body}</Link>;
  if (onClick) return <button type="button" onClick={onClick} aria-pressed={pressed} className={cls}>{body}</button>;
  return <div className={cls}>{body}</div>;
}

/** One chip of a Chips row. `count` is shown after the label when given; `className` is added to the chip (e.g. 'hidden sm:inline-flex'). */
export interface ChipItem<T extends string> { value: T; label: string; count?: number | string; className?: string }

/**
 * A wrapping row of filter chips (a group of toggle buttons, aria-pressed).
 * @param props.label — the group's name for screen readers. @param props.value — the selected chip. @param props.onChange — called with a chip's value.
 */
export function Chips<T extends string>({ label, items, value, onChange, className }: { label: string; items: ChipItem<T>[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div role="group" aria-label={label} className={clsx('flex flex-wrap gap-1.5', className)}>
      {items.map((c) => (
        <button key={c.value} type="button" aria-pressed={value === c.value} onClick={() => onChange(c.value)}
          className={clsx('inline-flex min-h-tap items-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold transition-colors',
            value === c.value ? 'bg-paprika text-white' : 'bg-surface-muted text-ink-secondary hover:bg-surface-hover hover:text-ink', c.className)}>
          {c.label}{c.count !== undefined && <span className={clsx('tabular-nums', value === c.value ? 'text-white/85' : 'text-ink-muted')}>{c.count}</span>}
        </button>
      ))}
    </div>
  );
}
