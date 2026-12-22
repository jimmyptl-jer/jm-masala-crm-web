/** Text of printing the PI and the tax invoice on the pre-printed letterhead paper (Deal page and Settings). */
export const letterhead = {
  // the button and the preview sheet on the Deal page
  button: 'Print on letterhead',
  piTitle: 'Print the PI on letterhead',
  invoiceTitle: 'Print the tax invoice on letterhead',
  intro: 'Only the details are printed. The shaded areas are already printed on your letterhead paper, so they stay blank.',
  howTo: 'Load the letterhead paper in the printer, open the PDF and print at "Actual size" or "100%", never "Fit to page". Every page uses letterhead paper.',
  download: 'Download PDF for printing',
  wrongPlace: 'Details not in the right place? An administrator can change the margins in Settings › Letterhead printing.',
  close: 'Close',
  // Settings > Letterhead printing
  section: 'Letterhead printing',
  help: 'Measure the pre-printed parts of one letterhead sheet with a ruler: the printed header at the top, the footer at the bottom, and any border at the sides. The PI and tax invoice are printed inside the white area.',
  top: 'Top margin (mm)',
  bottom: 'Bottom margin (mm)',
  left: 'Left margin (mm)',
  right: 'Right margin (mm)',
  whole: (max: number) => `Enter whole millimetres from 0 to ${max}.`,
  tooTall: 'Top and bottom together leave less than 100 mm to write on.',
  tooWide: 'Left and right together leave less than 100 mm to write on.',
  sketch: 'A4 sheet (210 × 297 mm)',
  sketchHeader: 'Printed header',
  sketchFooter: 'Printed footer',
  sketchArea: (w: number, h: number) => `Details go here: ${w} × ${h} mm`,
  tip: 'Then open any issued PI, choose Print on letterhead and print one test page.',
  save: 'Save margins',
  saved: 'Letterhead margins saved',
};
