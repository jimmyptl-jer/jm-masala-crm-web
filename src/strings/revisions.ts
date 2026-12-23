// Strings for revisions of issued quotations and Proforma Invoices (owner, 23 Dec 2026: revisions only; an issued document is never
// changed, a change is a new revision and the earlier one is kept). Also the PI's own status controls on the deal page.
export const revisions = {
  // quotes
  revise: (n: number) => `Revise (new R${n})`,
  // the PI on the deal page
  revisePi: (n: number) => `Revise PI (new R${n})`,
  reviseTitle: 'Revise this Proforma Invoice?',
  reviseText: (no: string, n: number) => `A draft R${n} is made from ${no}. ${no} stays as it is and is kept in the history. Payments stay on the order.`,
  reviseYes: 'Yes, start the revision',
  revising: (n: number) => `Revision R${n} started. Change it, then issue it.`,
  piLockedInvoiced: (inv: string) => `${inv.startsWith('JM/EXP/') ? 'The export invoice' : 'The tax invoice'} ${inv} was made from this PI, so it can no longer be revised.`,
  draftTitle: (n: number) => `Revision R${n} (draft)`,
  draftNote: (no: string) => `Being prepared. ${no} stays in force until this revision is issued.`,
  draftNumber: (no: string) => `Will be numbered ${no}`,
  editDraft: 'Edit revision',
  issueDraft: (n: number) => `Issue R${n}`,
  issueDraftTitle: (n: number) => `Issue revision R${n}?`,
  issueDraftText: (no: string) => `It is numbered ${no} and frozen. The earlier PI stays in the history; payments stay on the order and the balance follows the new total.`,
  issued: (no: string) => `${no} issued`,
  discardDraft: 'Discard revision',
  discardTitle: (n: number) => `Discard revision R${n}?`,
  discardText: 'The draft is thrown away. The issued PI does not change.',
  discarded: 'Revision discarded',
  previewDraft: 'Preview revision',
  // history
  historyTitle: 'PI revisions',
  historyRow: (when: string, by: string) => `${when}${by ? ` · ${by}` : ''}`,
  current: 'Current',
  printRevision: 'Print / PDF',
  // the PI's own status
  piStatusLabel: 'PI status',
  markSent: 'Mark as sent',
  markSentTitle: 'Mark the PI as sent?',
  markSentText: (no: string) => `Use this when ${no} went to the buyer outside the CRM, for example on WhatsApp.`,
  markedSent: 'Marked as sent',
  sentOn: (when: string, by: string) => `Sent ${when}${by ? ` by ${by}` : ''}`,
  advanceDue: (pct: number, amount: string) => `Advance due: ${pct}% (${amount})`,
  stageLabel: 'Production step',
  stageNone: 'Not started',
  stage: { processing: 'Processing', ready_for_dispatch: 'Ready for Dispatch' } as Record<string, string>,
  stageSaved: 'PI status saved',
  stageNeedsAdvance: 'Processing and Ready for Dispatch can be set once the advance is received.',
  // read-only history of corrections made in place between 22 and 23 Dec 2026 (no longer made)
  correctionsTitle: 'Corrections (before 23 Dec 2026)',
  correctionRow: (by: string, when: string) => `${when} · ${by}`,
  totalChange: (before: string, after: string) => `Total ${before} → ${after}`,
};
