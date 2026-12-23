/**
 * The Product Quality Specification library in the web (owner, 23 Dec 2026): the parameter list, the Verified / Pending chip, the status
 * line ("Verified on <date> by <name>" / "Pending") and the "Buyer specification" expander of a quote or PI line.
 * Only a Verified grade's specification prints on a quotation or PI (the API decides); a buyer value on the line prints even while Pending.
 * No API calls here: the parents send `spec_override` with the line.
 */
import { Input, StatusChip } from '@/components/ui';
import { date as dateText } from '@/lib/format';
import type { SpecOverride, SpecParam, SpecStatus } from '@/lib/types';
import { spec as s } from '@/strings/spec';

/** The parameters in print order (models/product.model.ts SPEC_PARAMS in the API). */
export const SPEC_PARAMS: SpecParam[] = ['purity', 'cleaning', 'moisture', 'foreign_matter', 'broken_seeds', 'colour', 'volatile_oil', 'mesh_size', 'asta_shu', 'microbiology'];
/** The parameters the product form shows in its quality section (purity, cleaning and moisture are in the grades table). */
export const MORE_SPEC_PARAMS = ['foreign_matter', 'broken_seeds', 'colour', 'volatile_oil', 'mesh_size', 'asta_shu', 'microbiology'] as const satisfies readonly SpecParam[];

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

/** How many values a buyer specification holds. */
export const overrideCount = (o: SpecOverride | null | undefined) => Object.values(o ?? {}).filter((v) => !!v && v.trim()).length;

/** A buyer specification with blank values dropped; null when nothing is left (what the API is sent). */
export function cleanOverride(o: SpecOverride | null | undefined): SpecOverride | null {
  const out: SpecOverride = {};
  for (const [k, v] of Object.entries(o ?? {})) if (v && v.trim()) out[k as keyof SpecOverride] = v.trim();
  return Object.keys(out).length ? out : null;
}

/**
 * The "Buyer specification" expander of one quote or PI line: a text box per parameter (placeholder: the product's value and whether it is
 * Verified) and a note. Closed by default; the summary says how many values are set.
 * @param props.value - the line's buyer specification. @param props.product - the grade's parameters and status (undefined: none chosen).
 * @param props.onChange - the whole new specification. @param props.errors - messages by key ('purity', 'note' ...).
 */
export function BuyerSpecEditor({ value, product, onChange, errors = {} }: {
  value: SpecOverride | null | undefined;
  product: (Partial<Record<SpecParam, string | null>> & { spec_status?: SpecStatus }) | undefined;
  onChange: (next: SpecOverride) => void;
  errors?: Record<string, string | undefined>;
}) {
  const v = value ?? {};
  const verified = product?.spec_status === 'verified';
  const n = overrideCount(value);
  const set = (k: keyof SpecOverride, text: string) => onChange({ ...v, [k]: text });
  return (
    <details className="group mt-3 rounded-lg border border-line bg-surface p-3" open={Object.keys(errors).some((k) => errors[k]) || undefined}>
      <summary className="cursor-pointer text-sm font-bold text-paprika hover:underline">{s.buyerTitle} <span className="font-normal text-ink-muted">({s.buyerCount(n)})</span></summary>
      <p className="mt-1.5 text-xs text-ink-muted">{s.buyerHint}</p>
      {product && <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-secondary"><SpecStatusChip status={product.spec_status} />{verified ? s.productVerified : s.productPending}</div>}
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {SPEC_PARAMS.map((k) => (
          <Input key={k} label={s.params[k]} optional value={v[k] ?? ''} maxLength={300} autoComplete="off" error={errors[k]}
            placeholder={s.placeholderFrom(product?.[k], verified)} onChange={(e) => set(k, e.target.value)} />
        ))}
        <Input wrapperClassName="sm:col-span-2" label={s.note} optional value={v.note ?? ''} maxLength={1000} autoComplete="off" error={errors.note}
          placeholder={s.notePlaceholder} onChange={(e) => set('note', e.target.value)} />
      </div>
    </details>
  );
}
