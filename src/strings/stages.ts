// Strings for the deal stage strip on the order (Deal) page.
export const stages = {
  label: 'Where this deal is',
  quote: 'Quote', pi: 'PI issued', payment: 'Payment', shipped: 'Shipped', closed: 'Closed',
  done: 'done', now: 'now', next: 'to come',
  paymentChecking: 'Payment · checking', paymentPart: 'Payment · part paid',
  terms: 'Terms', basis: 'Price basis', paymentTerms: 'Payment', delivery: 'Shipment', validity: 'Valid for', validityDays: (n: number) => `${n} days`,
  buyerLine: (country: string | null, quote: string) => [country, `from quote ${quote}`].filter(Boolean).join(' · '),
  allDeals: '← All deals',
  // phone line under a PI line: "3,000 kg × 261.00"
  lineSub: (qty: string, unit: string, rate: string) => `${qty} ${unit} × ${rate}`,
  grandTotal: 'Grand total',
  noHistory: 'Nothing recorded yet.',
  call: 'Call', whatsapp: 'WhatsApp', callAria: (n: string) => `Call ${n}`, whatsappAria: (n: string) => `WhatsApp ${n}`,
};
