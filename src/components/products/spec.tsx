/**
 * The product specification in the web (owner, 23 Dec 2026): the Verified / Pending chip, the status line ("Verified on <date> by <name>" /
 * "Pending") and the grade's specification list (parameter, value, show on quote line) as text. Specifications come only from the Product
 * Master; a quote or PI line never carries its own. Only a Verified grade's specification prints on a quotation or PI (the API decides).
 * No API calls here.
 */
import { StatusChip } from '@/components/ui';
import { date as dateText } from '@/lib/format';
import type { ProductSpec, SpecStatus } from '@/lib/types';
import { spec as s } from '@/strings/spec';

/** Verified (green) or Pending (yellow), always with its word. Missing = Pending. */
export function SpecStatusChip({ status, className }: { status: SpecStatus | undefined; className?: string }) {
  return status === 'verified' ? <StatusChip tone="done" className={className}>{s.verified}</StatusChip> : <StatusChip tone="waiting" className={className}>{s.pending}</StatusChip>;
}

/** "Verified on 23.12.2026 by Jimmy", or "Pending" (with the last verified date when there was one). */
export function specStatusText(p: { spec_status?: SpecStatus; spec_verified_on?: string | null; spec_verified_by_name?: string | null }): string {
  const on = p.spec_verified_on ? dateText(p.spec_verified_on) : null;
  if (p.spec_status === 'verified') return on ? s.verifiedOn(on, p.spec_verified_by_name) : s.verified;
  return on ? `${s.pending} · ${s.lastVerified(on, p.spec_verified_by_name)}` : s.pendingPrints;
}

/** The rows in print order (by `sort`, then as given). Missing = []. */
export const sortedSpecs = (specs: ProductSpec[] | null | undefined): ProductSpec[] => [...(specs ?? [])].sort((a, b) => a.sort - b.sort);

/** The key specification printed under the product name on the quotation: the first 4 "show on quote line" rows, "Purity: 99% min · …". */
export const keySpecText = (specs: ProductSpec[] | null | undefined, max = 4): string =>
  sortedSpecs(specs).filter((r) => r.on_quote_line).slice(0, max).map((r) => `${r.parameter}: ${r.value}`).join(' · ');

/** A specification list as one line of text ("Purity: 99% min · Moisture: 9% max"); used by the edit history. */
export const specsText = (specs: unknown): string => {
  if (!Array.isArray(specs)) return '';
  return (specs as Partial<ProductSpec>[])
    .filter((r) => r && typeof r === 'object')
    .map((r) => `${r.parameter ?? ''}: ${r.value ?? ''}${r.on_quote_line ? ` ${s.onQuoteMark}` : ''}`)
    .join(' · ');
};

/**
 * The grade's specification list as a two-column list: parameter, value, and a small "On quote line" marker on the rows printed under the
 * product name. Empty list -> the "none yet" line.
 */
export function SpecList({ specs, className }: { specs: ProductSpec[] | null | undefined; className?: string }) {
  const rows = sortedSpecs(specs);
  if (!rows.length) return <p className={`text-sm text-ink-muted ${className ?? ''}`}>{s.noSpecs}</p>;
  return (
    <dl className={`grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-4 gap-y-1 text-sm ${className ?? ''}`}>
      {rows.map((r, i) => (
        <div key={`${r.sort}-${i}`} className="contents">
          <dt className="text-ink-muted">{r.parameter}</dt>
          <dd className="break-words text-ink">
            {r.value}
            {r.on_quote_line && <span className="ml-2 rounded bg-paprika-50 px-1.5 py-0.5 text-[11px] font-bold text-paprika-700">{s.onQuoteLine}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
