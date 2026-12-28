// Strings for deleting a record for good (owner, 28 Dec 2026, while testing: "I want the feature to delete ... need to delete many stuff").
// Administrators only. What each delete removes and what blocks it is in the API's services/purge.service.ts.
export type PurgeKind = 'quote' | 'order' | 'inquiry' | 'sample' | 'buyer' | 'partner' | 'supplier';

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
    buyer: 'The buyer, its activities and its e-mail log are removed. Not possible while it has inquiries, quotations, orders or samples (delete those first) or entries in the books.',
    partner: 'The partner, its contacts, services and activity are removed. Buyers it introduced stay, without the link. Not possible while an order has commission for it or the books have entries for it.',
    supplier: 'The supplier is removed. Not possible while it has purchase bills, debit notes, payments, lots, expenses or fixed assets: delete the drafts first; posted records stay in the books.',
  } satisfies Record<PurgeKind, string>,
};

/** Delete several at once from a list (administrators): the same rules record by record; refused ones are listed with the reason. */
export const purgeMany = {
  button: 'Delete several',
  title: 'Delete permanently',
  hint: 'Tick the records to delete for good. Each one follows the same rules as Delete permanently on its page; any that cannot go yet are listed with the reason and the rest are deleted.',
  selectAll: 'Select all',
  selectNone: 'Clear',
  shown: (n: number) => `${n} shown`,
  empty: 'Nothing to delete in this list.',
  deleteN: (n: number) => (n ? `Delete ${n} permanently` : 'Delete permanently'),
  confirmTitle: (n: number) => `Delete ${n} record${n === 1 ? '' : 's'} permanently?`,
  confirm: 'Yes, delete them',
  back: 'Back',
  working: (done: number, n: number) => `Deleting ${done} of ${n}…`,
  result: (ok: number, refused: number) => `${ok} deleted${refused ? `, ${refused} could not be deleted` : ''}.`,
  deleted: 'Deleted',
  close: 'Close',
};
