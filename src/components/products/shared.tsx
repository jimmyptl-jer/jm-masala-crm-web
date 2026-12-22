/**
 * Small pieces shared by the Products list (pages/Products.tsx) and the product page (pages/ProductDetail.tsx):
 * grouping product rows by name, the photo, a stat tile and a label/value line. Pure presentation, no API calls.
 */
import clsx from 'clsx';
import { Package } from 'lucide-react';
import type { ReactNode } from 'react';
import { money } from '@/lib/format';
import { StatTile } from '@/components/ui';
import { productPhoto } from '@/lib/productPhotos';
import type { Product } from '@/lib/types';
import { t } from '@/strings';

const s = t.products;

/** One product name with all of its grade rows. */
export interface Group { name: string; rows: Product[]; image: string | null; packing: string[]; updated: string; archived: boolean }

/** Groups the flat product rows by name (the API sorts by name, then grade). */
export function group(rows: Product[]): Group[] {
  const map = new Map<string, Product[]>();
  for (const p of rows) map.set(p.name, [...(map.get(p.name) ?? []), p]);
  return [...map.entries()].map(([name, list]) => ({
    name, rows: list,
    image: list.find((p) => p.image_url)?.image_url ?? productPhoto(name),
    packing: [...new Set(list.flatMap((p) => p.packing_options))],
    updated: list.map((p) => p.updated_at).filter(Boolean).sort().at(-1) ?? '',
    archived: list.every((p) => p.archived),
  }));
}

/** Product photo (the signed packaging image link, else the catalogue photo from lib/productPhotos.ts) or a placeholder icon. */
export function Thumb({ src, name, className }: { src: string | null; name: string; className?: string }) {
  return src
    ? <img src={src} alt={s.imageAlt(name)} loading="lazy" className={clsx('object-cover', className)} />
    : <div className={clsx('grid place-items-center bg-surface-muted text-ink-placeholder', className)} aria-hidden><Package className="h-8 w-8" /></div>;
}

/**
 * One of the four numbers at the top: the shared StatTile (components/ui.tsx), so the helper text wraps instead of being cut off
 * on a phone and a date value stays readable. `tint` is kept for the callers and no longer used.
 */
export function Stat({ icon, label, value, sub }: { icon: ReactNode; label: string; value: string | number; sub: string; tint?: string }) {
  return <StatTile icon={icon} label={label} value={value} sub={sub} />;
}

export const Fact = ({ label, value }: { label: string; value?: string | null }) => (
  <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 py-1.5 text-sm"><dt className="text-ink-muted">{label}</dt><dd className="min-w-0 break-words font-medium text-ink">{value || s.notProvided}</dd></div>
);

export const refLine = (p: Product) => [p.ref_rate_usd && `${s.refUsd} ${money(p.ref_rate_usd, 'USD')}`, p.ref_rate_inr && `${s.refInr} ${money(p.ref_rate_inr, 'INR')}`].filter(Boolean).join(' · ');
export const uniq = (list: (string | null)[]) => [...new Set(list.filter((x): x is string => !!x))];

