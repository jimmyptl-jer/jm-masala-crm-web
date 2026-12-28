// Strings for deleting a record for good (owner, 28 Dec 2026, while testing: "I want the feature to delete ... need to delete many stuff").
// Administrators only. What each delete removes and what blocks it is in the API's services/purge.service.ts.
export type PurgeKind = 'quote' | 'order' | 'inquiry' | 'sample' | 'buyer';

export const purge = {
  button: 'Delete permanently',
  confirm: 'Delete permanently',
  title: (label: string) => `Delete ${label} permanently?`,
  done: (label: string) => `${label} deleted.`,
  cannotUndo: 'This cannot be undone.',
  number: 'If this held the latest number, the next new record takes that number again.',
  what: {
    quote: 'The quotation, all its versions, activities, files and stored PDFs are removed. E-mails already sent stay in the buyer’s e-mail log. If no other quotation is left on its inquiry, the inquiry goes back to Reviewing. Not possible once an order was made from it.',
    order: 'The order and its PI, edits, payments and receipts, dispatch, invoices, credit notes, commission, lot allocations, costing, files and stored PDFs are removed. The quotation stays Won. Not possible once the books have entries for it.',
    inquiry: 'The inquiry is removed. Not possible while a quotation from it exists: delete the quotations first.',
    sample: 'The sample and its history are removed.',
    buyer: 'The buyer, its activities and its e-mail log are removed. Not possible while it has inquiries, quotations, orders or samples: delete those first.',
  } satisfies Record<PurgeKind, string>,
};
