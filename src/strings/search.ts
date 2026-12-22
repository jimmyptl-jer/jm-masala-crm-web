// Strings for the Search page (route /search?q=): one box that finds any number across the CRM.
export const search = {
  pageTitle: 'Search',
  pageTitleFor: (q: string) => `Search: ${q}`,
  pageSubtitle: 'Any number finds its deal: buyer, INQ, quote, PI, order, tax invoice, UTR, e-way bill, LR, truck or lot',
  label: 'Search',
  placeholder: 'Name, BUY-, INQ-, JM/Q, JM/PI, UTR, e-way bill, lot…',
  submit: 'Search',
  tooShort: 'Type at least 2 characters.',
  results: (n: number) => `${n} result${n === 1 ? '' : 's'}`,
  none: (q: string) => `Nothing found for “${q}”.`,
  noneHint: 'Check the number, or search part of it (for example 014 or 26-27).',
  colType: 'Type', colNumber: 'Number', colBuyer: 'Buyer', colOpens: 'Opens',
  type: { buyer: 'Buyer', inquiry: 'Inquiry', quote: 'Quote', pi: 'PI', order: 'Order', invoice: 'Tax invoice', payment: 'Payment', dispatch: 'Dispatch', lot: 'Lot' } as Record<string, string>,
  opens: { buyer: 'Buyer page', inquiry: 'Inquiry', quote: 'Quote', pi: 'Deal page', order: 'Deal page', invoice: 'Deal page', payment: 'Deal page', dispatch: 'Deal page', lot: 'Lot' } as Record<string, string>,
  perTypeNote: 'Up to 8 results of each type are shown. Type more of the number to narrow it down.',
  unavailable: 'Search is not switched on in this workspace yet.',
};
