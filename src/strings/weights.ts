// Strings for bags and weights on quote / PI lines, and for comparing the prices of two revisions (owner, 23 Dec 2026).
export const weights = {
  // a line of the quote form
  bagsOf: (bags: number, bagKg: string) => `${bags.toLocaleString('en-IN')} bag${bags === 1 ? '' : 's'} of ${bagKg} kg`,
  net: (kg: string) => `Net ${kg}`,
  gross: (kg: string) => `Gross ${kg}`,
  noBagSize: 'Bags: set the bag size of this packing in Products',
  noTare: 'Gross: no empty bag weight set for this packing',
  perKg: (v: string) => `${v} / kg`,
  perMt: (v: string) => `${v} / MT`,
  lineAria: 'Bags and weight of this line',
  // a PI line on the order page (every role, warehouse included: no money in it)
  piLine: (bags: number | null | undefined, bagKg: string | null | undefined, net: string | null, gross: string | null) =>
    [bags !== null && bags !== undefined && bagKg ? `${bags.toLocaleString('en-IN')} bag${bags === 1 ? '' : 's'} of ${bagKg} kg` : null, net ? `Net ${net}` : null, gross ? `Gross ${gross}` : null].filter(Boolean).join(' · '),
  // the summary panel
  totalBags: 'Total bags',
  totalNet: 'Net weight',
  totalGross: 'Gross weight',
  // product form
  bagKg: 'Kg per bag',
  bagKgHint: 'Net weight in one bag. Read from the packing text when empty.',
  tareKg: 'Empty bag kg',
  tareKgHint: 'Leave empty if not known: gross weight is then not shown.',
  weightsFor: (packing: string) => `Bag weight · ${packing}`,
  // revision comparison
  compareTitle: 'Compare versions',
  compareShow: 'Compare prices',
  compareHide: 'Hide',
  compareFrom: 'From',
  compareTo: 'To',
  // i = place in the edit history (0 = the original); an edit keeps the number since 23 Dec 2026
  revLabel: (i: number, number: string | null, draft: boolean) => `${i === 0 ? 'Original' : `Edit ${i}`}${number ? ` · ${number}` : ''}${draft ? ' (not saved yet)' : ''}`,
  colProduct: 'Product',
  colQty: 'Qty',
  colRate: 'Rate',
  colAmount: 'Amount',
  colChange: 'Change',
  added: 'Added',
  removed: 'Removed',
  same: 'No change',
  totalsTitle: 'Totals',
  subtotal: 'Products',
  discount: 'Discount',
  freight: 'Freight',
  insurance: 'Insurance',
  gst: 'GST',
  grand: 'Grand total',
  marginRow: 'Margin (internal)',
  currencyChanged: (a: string, b: string) => `The currency changed from ${a} to ${b}, so no change is worked out.`,
  nothing: 'There is only one version: nothing to compare yet.',
  loadFailed: 'The comparison could not be loaded.',
  up: 'up',
  down: 'down',
};
