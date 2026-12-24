// Strings for sending a quote to the buyer: the Email / WhatsApp choice, the Issue sheet and the Share sheet's
// "send from the app" block.
export const send = {
  // the choice
  choiceLabel: 'Send to the buyer',
  email: 'Email',
  whatsapp: 'WhatsApp',
  none: "Don't send now",
  noneHint: 'Issue only. You can send it later from the quote.',
  // under each option
  sentFromApp: (to: string) => `Sent from the app to ${to}`,
  opensOwn: (what: string) => `Opens ${what} with the message ready. You press Send.`,
  ownMail: 'your mail program',
  ownWhatsapp: 'WhatsApp',
  noEmail: 'No email saved for this buyer. Add one on the buyer page.',
  noNumber: 'No WhatsApp or phone number saved for this buyer. Add one on the buyer page.',
  noteLabel: 'Add a short message (optional)',
  notePlaceholder: 'e.g. Rates are valid for May shipment.',

  // Issue sheet
  issueTitle: 'Issue this quote',
  issueWarning: 'Once issued, the quote is frozen. To change it later use Edit: it keeps its number and the earlier version stays in the edit history.',
  // the same sheet when saving an edit of an issued quote
  saveTitle: 'Save the changes',
  saveWarning: 'The quote keeps its number and the version before this edit stays in the edit history. Its validity starts again now.',
  saveOnly: 'Save changes',
  saveSendEmail: 'Save & write email',
  saveSendWhatsapp: 'Save & send on WhatsApp',
  saveOpenEmail: 'Save & open email',
  saveOpenWhatsapp: 'Save & open WhatsApp',
  issueOnly: 'Issue quote',
  issueSendEmail: 'Issue & write email',
  issueSendWhatsapp: 'Issue & send on WhatsApp',
  issueOpenEmail: 'Issue & open email',
  issueOpenWhatsapp: 'Issue & open WhatsApp',
  cancel: 'Cancel',

  // after issuing
  issuedAndSent: (to: string) => `Quote issued and sent to ${to}`,
  issuedSendFailed: (why: string) => `Quote issued, but it was not sent: ${why}`,
  issuedShareNext: 'Quote issued. Choose how to send it.',
  savedAndSent: (to: string) => `Changes saved and sent to ${to}`,
  savedSendFailed: (why: string) => `Changes saved, but the quote was not sent: ${why}`,
  savedShareNext: 'Changes saved. Choose how to send the quote.',
  // the e-mail composer closed without sending, after issuing
  issuedNotSent: 'Quote issued. The e-mail was not sent: send it from the quote when ready.',
  savedNotSent: 'Changes saved. The e-mail was not sent: send it from the quote when ready.',

  // Share sheet block
  sendTitle: 'Send from the app',
  sendButtonEmail: 'Write & send email',
  sendButtonWhatsapp: 'Send on WhatsApp now',
  sentOk: (to: string) => `Sent to ${to}`,
  sendOrManual: 'Or share it yourself',
} as const;
