// Strings for the Proforma Invoices page, route /pis (owner, 23 Dec 2026: Quotations and Proforma Invoices are two separate modules).
export const piList = {
  title: 'Proforma Invoices',
  subtitle: 'Every issued or recorded Proforma Invoice, with its own status. Open one to print it, e-mail it, edit it or see its edit history.',
  searchLabel: 'Search Proforma Invoices',
  searchPlaceholder: 'PI number, buyer or order number',
  statusFilter: 'PI status',
  allStatuses: 'All',
  // the PI's own lifecycle (pi_status from the API)
  status: { draft: 'Draft', issued: 'Issued', sent: 'Sent', awaiting_advance: 'Awaiting Advance', partially_paid: 'Partially Paid', advance_received: 'Advance Received', processing: 'Processing', ready_for_dispatch: 'Ready for Dispatch', dispatched: 'Dispatched', completed: 'Completed', cancelled: 'Cancelled' } as Record<string, string>,
  statusNote: 'The status filter looks through the newest 200 Proforma Invoices.',
  colPi: 'PI number', colBuyer: 'Buyer', colDate: 'PI date', colValue: 'Grand total', colStatus: 'Status', colOrder: 'Order',
  recorded: 'Recorded',
  recordedTitle: 'Recorded from an existing document',
  emptyTitle: 'No Proforma Invoices yet',
  emptyHint: 'A PI appears here once an administrator issues it on the deal page, or records an existing one.',
  filteredEmpty: 'No Proforma Invoices match',
  filteredEmptyHint: 'Try another search or status.',
  clearFilters: 'Clear filters',
  showing: (n: number, total: number) => `Showing ${n} of ${total} Proforma Invoice${total === 1 ? '' : 's'}`,
  loadMore: 'Load more',
  rowAria: (pi: string, buyer: string) => `Open Proforma Invoice ${pi} for ${buyer}`,
  order: (no: string) => `Order ${no}`,
};
