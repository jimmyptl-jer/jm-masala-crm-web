/**
 * Colour values for anything outside Tailwind: charts, the pipeline stage dots. The same values are CSS variables in
 * src/index.css and colour names in tailwind.config.js; keep the three identical (DESIGN_SYSTEM.md, v3 Trade Desk).
 */
export const colors = {
  forest: '#203D2D', forestHover: '#2C4A38', forestBg: '#EEF3EC', harvest: '#C9A84C', desk: '#1A2E1A',
  bg: '#F4F1EA', surface: '#FDFBF7', surfaceMuted: '#EFEBE0',
  border: '#E4DDCC', ink: '#292B27', inkSecondary: '#3A3B36', inkMuted: '#5E6658',
  success: '#2D5226', warning: '#7E6026', danger: '#7A2E1E', info: '#1F4B6E',
} as const;

/** Chart series colours, in this order. */
export const chartPalette = ['#203D2D', '#C9A84C', '#1F4B6E', '#7A3E00', '#4B2E74', '#8FAE6B', '#7A2E1E', '#A39E8F'];

/** Pipeline stage colours (dot in the column header, funnel segments). */
export const stageColors = {
  enquiry: '#5E6658', sample_sent: '#1F4B6E', quotation: '#4B2E74', negotiation: '#7E6026',
  pi_issued: '#7A3E00', advance_received: '#4A6741', shipped: '#1F4B6E', fully_paid: '#2D5226', lost: '#7A2E1E',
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
