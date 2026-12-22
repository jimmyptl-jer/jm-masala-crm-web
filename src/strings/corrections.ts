// Strings for correcting an issued quotation or PI in place, keeping its number (owner, 22 Dec 2026). Administrators only.
export const corrections = {
  // buttons on the quote and deal pages
  correct: 'Correct (same number)',
  correctPi: 'Correct PI (same number)',
  revise: (n: number) => `Revise (new R${n})`,
  piLockedInvoiced: (inv: string) => `The tax invoice ${inv} was made from this PI, so the PI can no longer be corrected.`,
  // the form
  quoteTitle: (n: string) => `Correct ${n}`,
  piTitle: (n: string) => `Correct PI ${n}`,
  subtitle: 'Change what is wrong. The document keeps its number and date; the old version is kept in the history.',
  back: 'Back without saving',
  numberFixed: 'Number (does not change)',
  buyerFixed: 'Buyer (does not change)',
  issuedOnRecorded: 'Date on the document',
  reason: 'Reason for the correction',
  reasonHint: 'For example: wrong rate on line 2. Shown in the history. 3 to 300 characters.',
  reasonRequired: 'Say why the document is corrected (3 to 300 characters).',
  save: 'Save correction',
  confirmTitle: 'Save the correction?',
  confirmText: (n: string) => `The document keeps number ${n}; the old version is kept in the history.`,
  confirmYes: 'Yes, save it',
  cancel: 'Cancel',
  saved: (n: string) => `${n} corrected`,
  // the history list
  historyTitle: 'Corrections',
  historyRow: (by: string, when: string) => `${when} · ${by}`,
  totalChange: (before: string, after: string) => `Total ${before} → ${after}`,
};
