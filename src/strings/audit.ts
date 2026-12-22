// Strings for the administrator's Audit log page and the backups box in Settings.
export const audit = {
  title: 'Audit log', subtitle: 'Who approved, sent or changed what · cannot be edited',
  colWhen: 'When', colWho: 'Who', colAction: 'Action', colRecord: 'Record',
  filterEvent: 'Action', allEvents: 'All actions', from: 'From', to: 'To',
  more: 'Load older', empty: 'Nothing recorded for this filter.', system: 'System',
  unavailable: 'The audit log is not switched on in this workspace yet.',
  backupsTitle: 'Daily backups', backupsOff: 'Backups are off: no S3 bucket is set up on the server.',
  backupLast: (when: string, docs: number | null) => `Last backup ${when}${docs != null ? ` · ${docs.toLocaleString('en-IN')} records` : ''}`,
  backupNever: 'No backup has run yet.', backupError: (e: string) => `Last attempt failed: ${e}`,
  backupNow: 'Back up now', backupDone: 'Backup finished', backupNote: 'Runs once a day; keeps 30 daily copies and the first of each month for a year. Restore with npm run restore on the API.',
  openAudit: 'Open the audit log',
};
