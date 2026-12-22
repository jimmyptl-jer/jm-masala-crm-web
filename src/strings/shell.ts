/**
 * Wording added with design system v4 "Paprika" for the app shell (components/Layout.tsx), the shared state components
 * (components/ui.tsx) and the sign-in screens (pages/Login.tsx). Imported directly by those files; it can be merged into `t` in
 * src/strings.ts as `t.shell` later.
 */
export const shell = {
  /** Phone bottom bar: the approvals queue (/approvals). */
  navInbox: 'Inbox',
  /** Under the sign-in card: what happens after "Create an account" (true: POST /signup makes a pending user an administrator approves). */
  approvalNote: 'New users wait for an administrator to approve them.',
  /** App-wide banner while the device is offline or a save failed for lack of a connection. */
  offlineTitle: 'Not saved, no connection.',
  offlineText: 'Check the internet connection. Anything you just tried to save did not reach the CRM; try again when you are back online.',
  offlineDismiss: 'Hide',
  /** The small marker on sample (made-up) data. */
  sample: 'Sample',
  /** ErrorState default heading. */
  errorTitle: 'Could not load this',
  /** ConfirmDialog default buttons. */
  confirm: 'Yes, go ahead',
};
