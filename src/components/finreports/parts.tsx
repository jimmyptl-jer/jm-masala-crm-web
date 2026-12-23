/**
 * Shared pieces of the accounting report screens (part E): the CSV / Excel / Print buttons of a report, the period inputs, the warning or
 * OK banner, and the figures table (a card list on phones through the `rt` class, DESIGN_SYSTEM.md). Presentation only: every amount is the
 * API's text, shown with `inr` (lib/accounting.ts); a negative figure is shown in brackets.
 */
import clsx from 'clsx';
import { Download, Printer } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { FilterBar } from '@/components/accounting/foundation';
import { Button, Card, ErrorNote, Input, Spinner, errorMessage, useToast } from '@/components/ui';
import { inr } from '@/lib/accounting';
import { downloadReport, printReport, type Q } from '@/lib/finreports';
import { fin } from '@/strings/finreports';

/** '₹1,200.00', '(₹1,200.00)' for a negative amount, '' for nothing. */
export const amt = (v: string | null | undefined): string => (v === null || v === undefined || v === '' ? '' : v.startsWith('-') ? `(${inr(v.slice(1))})` : inr(v));

/** CSV, Excel and Print for one report route with its query. */
export function ReportActions({ path, q, filename, letterhead = true }: { path: string; q: Q; filename: string; letterhead?: boolean }) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<void>, fail: string) => {
    setBusy(key);
    try { await fn(); } catch (e) { toast(`${fail} ${errorMessage(e)}`, 'error'); } finally { setBusy(null); }
  };
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button variant="secondary" loading={busy === 'csv'} disabled={!!busy} onClick={() => void run('csv', () => downloadReport(path, q, 'csv', filename), fin.downloadFailed)}><Download className="h-4 w-4" aria-hidden />{fin.csv}</Button>
      <Button variant="secondary" loading={busy === 'xlsx'} disabled={!!busy} onClick={() => void run('xlsx', () => downloadReport(path, q, 'xlsx', filename), fin.downloadFailed)}><Download className="h-4 w-4" aria-hidden />{fin.excel}</Button>
      {letterhead && <Button variant="ghost" loading={busy === 'lh'} disabled={!!busy} onClick={() => void run('lh', () => printReport(path, q, 'colour'), fin.printFailed)}>{fin.printLetterhead}</Button>}
      <Button loading={busy === 'print'} disabled={!!busy} onClick={() => void run('print', () => printReport(path, q, 'plain'), fin.printFailed)}><Printer className="h-4 w-4" aria-hidden />{fin.print}</Button>
    </div>
  );
}

/** From / to date inputs (India dates) and any extra filters, in the books' filter bar. */
export function PeriodFilter({ from, to, onFrom, onTo, children }: { from: string; to: string; onFrom: (v: string) => void; onTo: (v: string) => void; children?: ReactNode }) {
  return (
    <FilterBar>
      <Input label={fin.from} type="date" value={from} onChange={(e) => e.target.value && onFrom(e.target.value)} />
      <Input label={fin.to} type="date" value={to} onChange={(e) => e.target.value && onTo(e.target.value)} />
      {children}
    </FilterBar>
  );
}

/** A green "it balances" or a red warning line. */
export function CheckBanner({ ok, okText, badText }: { ok: boolean; okText: string; badText: string }) {
  return (
    <div role={ok ? 'note' : 'alert'} className={clsx('rounded-xl border p-3 text-sm font-semibold', ok ? 'border-success-bg bg-success-bg text-success-ink' : 'border-danger-bg bg-danger-bg text-danger-ink')}>
      {ok ? okText : badText}
    </div>
  );
}

/** Spinner, error with retry, or the content once the answer is in. */
export function Loaded<T>({ q, children }: { q: { isPending: boolean; isError: boolean; error: unknown; data?: T; refetch: () => unknown }; children: (d: T) => ReactNode }) {
  if (q.isPending) return <Spinner />;
  if (q.isError || q.data === undefined) return <ErrorNote error={q.error} onRetry={() => void q.refetch()} />;
  return <>{children(q.data)}</>;
}

export interface FigRow { key: string; label: ReactNode; values: (string | null)[]; strong?: boolean; heading?: boolean; sub?: ReactNode }

/** A statement table: a label column and one or more amount columns; bold subtotal rows; heading rows across the table. */
export function FigureTable({ title, head, rows, className }: { title?: string; head: string[]; rows: FigRow[]; className?: string }) {
  return (
    <Card className={clsx('overflow-hidden', className)}>
      {title && <h2 className="px-4 pt-4 text-[16px] font-bold text-ink md:px-5 md:text-[17px]">{title}</h2>}
      <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px]">
        <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-bold text-ink-muted">
          {head.map((h, i) => <th key={i} className={clsx('px-3 py-2.5', i === 0 ? 'md:pl-5' : 'text-right', i === head.length - 1 && 'md:pr-5')}>{h}</th>)}
        </tr></thead>
        <tbody className="divide-y divide-line-soft">
          {rows.map((r) => r.heading ? (
            <tr key={r.key} className="bg-surface-muted"><td colSpan={head.length} className="px-3 py-2 text-xs font-bold uppercase tracking-wide text-ink-muted md:pl-5">{r.label}</td></tr>
          ) : (
            <tr key={r.key} className={clsx('hover:bg-surface-hover', r.strong && 'bg-surface-muted font-bold')}>
              <td className="px-3 py-2.5 md:pl-5"><span className="break-words text-ink">{r.label}</span>{r.sub && <span className="block text-xs font-normal text-ink-muted">{r.sub}</span>}</td>
              {r.values.map((v, i) => <td key={i} className={clsx('px-3 py-2.5 text-right tabular-nums', v?.startsWith('-') ? 'text-danger-ink' : 'text-ink', i === r.values.length - 1 && 'md:pr-5')}>{amt(v)}</td>)}
            </tr>
          ))}
        </tbody>
      </table></div>
    </Card>
  );
}
