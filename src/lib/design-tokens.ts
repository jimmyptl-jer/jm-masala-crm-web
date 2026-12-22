/**
 * Colour values for anything outside Tailwind: charts, the pipeline stage dots. The same values are CSS variables in
 * src/index.css and colour names in tailwind.config.js; keep the three identical (DESIGN_SYSTEM.md, v4 Paprika).
 */
export const colors = {
  paprika: '#B5402A', paprikaHover: '#8E2F1D', paprikaBg: '#FBEDE8', harvest: '#C9A84C', desk: '#FFFFFF', wordmark: '#58391A',
  bg: '#FAF8F6', surface: '#FFFFFF', surfaceMuted: '#F4F0EC',
  border: '#ECE6E1', ink: '#2B2622', inkSecondary: '#4E4741', inkMuted: '#6B635C',
  success: '#2D5226', warning: '#7E6026', danger: '#7A2E1E', info: '#1F4B6E',
} as const;

/** Chart series colours, in this order (the canvas draws single-series bars in paprika hover, #8E2F1D). */
export const chartPalette = ['#B5402A', '#C9A84C', '#1F4B6E', '#7A3E00', '#4B2E74', '#2D5226', '#8E2F1D', '#B8B0A8'];

/** Pipeline stage colours (dot in the column header, funnel segments). */
export const stageColors = {
  enquiry: '#6B635C', sample_sent: '#1F4B6E', quotation: '#4B2E74', negotiation: '#7E6026',
  pi_issued: '#7A3E00', advance_received: '#B5402A', shipped: '#1F4B6E', fully_paid: '#2D5226', lost: '#7A2E1E',
} as const;
export type StageColorKey = keyof typeof stageColors;

/**
 * PDFs (Quotation, PI) keep the letterhead look and may differ from the app: brown + gold, Cormorant titles, Lato body.
 * goldInk is the darker gold for small text, strip the pale band behind the licence numbers, ink and muted the PDF text colours.
 */
export const pdfBrand = {
  brown: '#583310', gold: '#B8862B', goldInk: '#9A6E20', strip: '#FDF8EC', ink: '#2B2118', muted: '#7A6A58',
  display: 'Cormorant Garamond', body: 'Lato',
} as const;
