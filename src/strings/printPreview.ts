// Strings for the print preview of the PI, the tax invoice, the delivery challan, the payment receipt and the statement of account
// (components/orders/LetterheadPrintSheet.tsx, PIPrint board).
export const printPreview = {
  open: 'Print / PDF',
  title: (doc: string) => `Print preview · ${doc}`,
  back: 'Back',
  paperLabel: 'Paper',
  paper: { colour: 'Colour letterhead', bw: 'Black and white', letterhead: 'Pre-printed paper' } as Record<string, string>,
  copyLabel: 'Copy',
  copy: { original: 'Original', duplicate: 'Duplicate', triplicate: 'Triplicate' } as Record<string, string>,
  pages: (n: number) => `A4 · ${n} page${n === 1 ? '' : 's'}`,
  download: 'Download PDF',
  email: 'Email to buyer',
  print: 'Print',
  printHint: 'Print opens the PDF; print it from there at "Actual size" (100%).',
  same: 'The PDF and the printout are exactly this page.',
};
