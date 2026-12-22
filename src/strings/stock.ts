// Strings for stock and lots: the Stock page, the Lot page and the Lots card on the order (Deal) page.
export const stock = {
  pageTitle: 'Stock and lots',
  pageSubtitle: 'Every lot from mandi purchase to the bag that leaves · kg, wastage and free stock are worked out by the CRM',
  unavailable: 'Stock is not switched on in this version of the CRM yet.',
  purchase: '+ Mandi purchase', clean: '+ Record cleaning run',
  tiles: { stock: 'In stock', reserved: 'Reserved for orders', lab: 'Lab report missing', loss: 'Cleaning loss, this month' },
  lotsCount: (n: number) => `${n} ${n === 1 ? 'lot' : 'lots'}`, ordersCount: (n: number) => `${n} ${n === 1 ? 'order' : 'orders'}`,
  labNeeded: 'needed before quoting', lossNote: 'sortex and grading',
  showAll: 'Show empty lots too', search: 'Search lot, product, farmer, village',
  colLot: 'Lot', colProduct: 'Product and grade', colBought: 'Bought', colFrom: 'Farmer / village', colStock: 'Stock', colFree: 'Free', colLab: 'Lab report',
  uploaded: 'Uploaded', missing: 'Missing', none: 'No lots yet. Record a mandi purchase to start.',
  // purchase form
  purchaseTitle: 'Mandi purchase · new lot', product: 'Product and grade', choose: 'Choose…', qty: 'Quantity (kg)', boughtOn: 'Date', seller: 'Seller / commission agent',
  farmer: 'Farmer', village: 'Village and district', note: 'Note', rate: 'Rate (₹/kg)', charges: 'Commission and charges (₹)',
  costNote: 'Rate and charges are seen by administrators only.', lotNumberNote: 'The lot number (UJ-…) is given when you save.',
  save: 'Save', created: (no: string) => `Lot ${no} recorded`, saved: 'Lot saved',
  // cleaning form
  cleanTitle: 'Cleaning run', lot: 'Lot', input: 'Input (kg)', output: 'Output (kg)', outputGrade: 'Output grade', date: 'Date',
  workedOut: 'Wastage and cost per kg after cleaning are worked out, not typed.', cleaned: 'Cleaning run recorded',
  // lot page
  back: '← All lots', bought: 'Bought', afterCleaning: 'After cleaning', reserved: 'Reserved', free: 'Free stock', readyToQuote: 'ready to quote',
  wastage: (kg: string, pct: string | null) => `wastage ${kg} kg${pct ? ` (${pct}%)` : ''}`,
  cameFrom: 'Where it came from', went: 'Where it went', runs: 'Cleaning runs', noRuns: 'Not cleaned yet.',
  mandi: 'Mandi', seller2: 'Seller', farmer2: 'Farmer', village2: 'Village', grade: 'Grade now', boughtAs: 'Bought as',
  labReport: 'Lab report', uploadLab: 'Upload lab report', replaceLab: 'Replace lab report', labSaved: 'Lab report attached', tooBig: 'The file is larger than 10 MB.',
  cost: 'Cost (administrators only)', costRate: 'Purchase rate', costCharges: 'Charges', costTotal: 'Total cost', costPerKg: 'Cost per kg after cleaning',
  noAllocations: 'Not allocated to any order yet.', release: 'Release', released: 'Released to free stock',
  state: { reserved: 'Reserved', dispatched: 'Left with truck', released: 'Released' } as Record<string, string>,
  edit: 'Correct details', editTitle: 'Correct the lot', inUse: 'Product, date and kg cannot change once the lot is cleaned or allocated.',
  run: (i: string, o: string, w: string, g: string) => `${i} kg in → ${o} kg out (${w} kg wastage) · ${g}`,
  // order page card
  cardTitle: 'Lots', cardNote: 'Set aside stock for this order. It leaves stock when the truck is marked dispatched.',
  allocate: 'Allocate', kg: 'Kg', chooseLot: 'Choose a lot', allocated: 'Stock allocated', noCandidates: 'No lot with free stock of these grades.',
  candidate: (no: string, p: string, free: string, lab: boolean) => `${no} · ${p} · ${free} kg free${lab ? '' : ' · no lab report'}`,
};
