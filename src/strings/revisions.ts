// Strings for editing issued quotations and Proforma Invoices (owner, 23 Dec 2026, replacing that morning's "revisions only": "add the
// edit option on all, and just capture the edit history"). An edit keeps the number, nothing on the PDF marks it, and every earlier
// version is kept in the edit history with what changed. Also the PI's own status controls on the deal page.
export const revisions = {
  // quotes
  edit: 'Edit',
  // the PI on the deal page
  editPi: 'Edit PI',
  editPiTitle: 'Edit this Proforma Invoice?',
  editPiText: (no: string) => `An editable copy of ${no} is opened. ${no} stays in force until you save the changes; it keeps its number and the version before the edit is kept in the edit history. Payments stay on the order.`,
  editPiYes: 'Yes, edit it',
  editing: 'Edit started. Make the changes, then save them.',
  piLockedInvoiced: (inv: string) => `${/^JM(EX\/|\/EXP\/)/.test(inv) ? 'The export invoice' : 'The tax invoice'} ${inv} was made from this PI, so it can no longer be edited.`,
  draftTitle: (no: string) => `Editing ${no}`,
  draftNote: (no: string) => `${no} stays in force until you save the changes. It keeps its number.`,
  editDraft: 'Change the PI',
  saveChanges: 'Save changes',
  saveChangesTitle: 'Save the changes?',
  saveChangesText: (no: string) => `${no} is updated and frozen with the same number. The version before the edit stays in the edit history; payments stay on the order and the balance follows the new total.`,
  saved: (no: string) => `${no} saved`,
  cancelEdit: 'Cancel edit',
  cancelEditTitle: 'Cancel this edit?',
  cancelEditText: (no: string) => `The changes are thrown away. ${no} stays as it was.`,
  cancelled: 'Edit cancelled',
  previewDraft: 'Preview the changes',
  // the edit history (quotes and PIs)
  historyTitle: 'Edit history',
  historyOriginal: (when: string, by: string | null) => `Original — issued ${when}${by ? ` by ${by}` : ''}`,
  historyEdit: (n: number, when: string, by: string | null) => `Edit ${n} — ${when}${by ? ` by ${by}` : ''}`,
  openEdit: (n: number) => `Edit ${n} (not saved yet)`,
  noChanges: 'No changes recorded.',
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
