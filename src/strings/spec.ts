// Strings for the Product Quality Specification library (owner, 23 Dec 2026): the grade's parameters, Verified / Pending, the edit history
// and the buyer's own specification on a quote or PI line.
import type { SpecParam } from '@/lib/types';

export const spec = {
  params: {
    purity: 'Purity', cleaning: 'Cleaning', moisture: 'Moisture', foreign_matter: 'Foreign matter', broken_seeds: 'Broken seeds', colour: 'Colour',
    volatile_oil: 'Volatile oil', mesh_size: 'Mesh / size', asta_shu: 'ASTA / SHU', microbiology: 'Microbiology',
  } satisfies Record<SpecParam, string>,
  note: 'Note',
  sourceStandard: 'Source standard',
  sourceStandardHint: 'Internal reference only, never printed (e.g. FSSAI / AGMARK / Codex CXS 327-2017).',
  // product form
  sectionTitle: (grade: string) => `Quality specification · ${grade}`,
  sectionHint: 'Commercial grade values. They print on quotations and PIs only once the specification is verified; the COA of the lot prevails for the goods supplied.',
  verifiedLabel: 'Specification verified',
  verifiedHint: 'Tick only after checking every value against a reliable source. Until then quotations and PIs print "As per agreed specification".',
  changedNeedsVerify: 'The specification changed: tick again to confirm it is verified.',
  // status
  verified: 'Verified',
  pending: 'Pending',
  verifiedOn: (date: string, by: string | null | undefined) => `Verified on ${date}${by ? ` by ${by}` : ''}`,
  lastVerified: (date: string, by: string | null | undefined) => `Last verified on ${date}${by ? ` by ${by}` : ''}`,
  pendingPrints: 'Pending: quotations and PIs print "As per agreed specification".',
  // product page
  specTitle: 'Quality specification',
  noValue: '—',
  historyTitle: 'Edit history',
  historyEmpty: 'No edits recorded yet. Edits are recorded from 23 Dec 2026.',
  historyAction: { created: 'Created', updated: 'Edited', archived: 'Archived' } as const,
  historyBy: (when: string, by: string) => `${when} · ${by}`,
  historyEmptyValue: 'empty',
  yes: 'Yes',
  no: 'No',
  tabQuality: 'Quality specification',
  tabHistory: 'Edit history',
  qualitySub: 'Commercial grade values. Only a Verified grade prints them on quotations and PIs; the COA of the shipped lot prevails for the goods supplied.',
  historySub: 'Every saved change to each grade: who, when, and the value before and after.',
  historyMore: (n: number) => `Show ${n} more`,
  fieldNames: {
    name: 'Product', grade: 'Grade', specification: 'Specification', status: 'Status', product_code: 'Product code', hs_code: 'HS code', hsn_code: 'HSN code',
    gst_rate: 'GST %', unit: 'Unit', packing_options: 'Packing options', packing_weights: 'Bag weights', ref_rate_usd: 'USD / kg', ref_rate_inr: 'INR / kg',
    archived: 'Archived', source_standard: 'Source standard', spec_status: 'Specification status', spec_verified_on: 'Verified on', spec_verified_by_name: 'Verified by',
  } as Record<string, string>,
  // products list
  filterLabel: 'Specification',
  filterAll: 'All specifications',
  filterVerified: 'Verified only',
  filterPending: 'Pending only',
  // buyer specification on a quote / PI line
  buyerTitle: 'Buyer specification',
  buyerHint: 'Only what this buyer asked for. A value here prints on this document instead of the product value, even while the product is Pending.',
  buyerCount: (n: number) => (n === 0 ? 'none' : `${n} set`),
  productVerified: 'Product specification verified',
  productPending: 'Product specification pending: its values do not print',
  placeholderFrom: (v: string | null | undefined, verified: boolean) => (v ? `${v}${verified ? '' : ' (pending)'}` : 'As per agreed specification'),
  notePlaceholder: 'e.g. As per buyer sample ref. 12',
};
