// Strings for the Documents page, route /documents (owner, 28 Dec 2026: every document PDF is kept in S3 and can be opened in the CRM),
// and for the in-app PDF viewer (components/PdfViewer.tsx) that shows a document's real PDF wherever a preview is shown.
import type { StoredPdfKind } from '@/lib/types';

export const documents = {
  title: 'Documents',
  subtitle: 'Every PDF the CRM has made for a document, kept as it was sent or printed. Open one to read or download it.',
  // filters
  kindFilter: 'Document type',
  allKinds: 'All',
  kind: {
    quote: 'Quotation', pi: 'Proforma Invoice', tax_invoice: 'Tax invoice', export_invoice: 'Export invoice', packing_list: 'Packing list',
    challan: 'Delivery challan', receipt: 'Payment receipt', credit_note: 'Credit / debit note',
  } as Record<StoredPdfKind, string>,
  searchLabel: 'Search documents',
  searchPlaceholder: 'Document number or buyer',
  showOlder: 'Show older versions',
  showOlderHint: 'Also list the files a later version replaced.',
  clearFilters: 'Clear filters',
  // the list
  colType: 'Type', colNumber: 'Number', colBuyer: 'Buyer', colMade: 'Made', colSize: 'Size', colActions: 'Actions',
  number: (n: string, revision: number | null) => (revision ? `${n} R${revision}` : n),
  version: (v: number) => `v${v}`,
  replaced: 'Replaced',
  replacedTitle: 'A later version of this document replaced this file.',
  size: (kb: string) => `${kb} KB`,
  view: 'View',
  download: 'Download',
  viewAria: (n: string) => `View ${n}`,
  downloadAria: (n: string) => `Download ${n}`,
  openRecord: (n: string) => `Open the record of ${n}`,
  // states
  emptyTitle: 'No documents yet',
  emptyHint: 'A PDF appears here once a document is issued, or opened as a PDF, in the CRM: quotations, Proforma Invoices, invoices, packing lists, challans, receipts and credit notes.',
  filteredEmpty: 'No documents match',
  filteredEmptyHint: 'Try another type or search.',
  showing: (from: number, to: number, total: number) => `${from}–${to} of ${total} document${total === 1 ? '' : 's'}`,
  prev: 'Previous',
  next: 'Next',
  pager: 'Pages',
  // the viewer
  loadingPdf: 'Loading the PDF…',
  pdfError: 'The PDF could not be shown',
  page: (n: number, of: number) => `Page ${n} of ${of}`,
};
