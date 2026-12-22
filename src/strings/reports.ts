// Strings for the Reports page (route /reports): sales, conversion, receivables, commission, lead cost and days to pay.
export const reports = {
  pageTitle: 'Reports',
  pageSubtitle: 'Sales from issued Proforma Invoices, conversion, money owed and lead cost · every figure is worked out by the CRM',
  from: 'From', to: 'To', thisFy: 'This financial year', apply: 'Show',
  periodNote: (from: string, to: string) => `${from} to ${to}`,
  unavailable: 'Reports are not switched on in this workspace yet.',
  none: 'Nothing in this period.',
  // tiles
  tileSales: 'Sales', tileSalesNote: 'excl. GST · issued PIs',
  tileInquiryOrder: 'Inquiry → order', tileInquiryOrderNote: (n: number) => `${n} inquir${n === 1 ? 'y' : 'ies'} in the period`,
  tileLeadCost: 'Lead cost per order', tileLeadCostNote: 'leads that arrived in the period',
  tileDaysToPay: 'Average days to pay', tileDaysToPayNote: (n: number) => `domestic · ${n} PI${n === 1 ? '' : 's'} fully paid`,
  tileWonRate: 'Quote won rate', tileWonRateNote: (won: number, lost: number) => `${won} won · ${lost} lost`,
  days: (d: string) => `${d} d`,
  // sales
  salesTitle: 'Sales', salesNote: 'From issued Proforma Invoices of orders that are not cancelled, by the day the PI was issued. By product: line amounts before GST, discount and freight.',
  groups: { month: 'By month', product: 'By product', buyer: 'By buyer' } as Record<string, string>,
  colMonth: 'Month', colProduct: 'Product', colBuyer: 'Buyer', colPis: 'PIs', colExGst: 'Value excl. GST', colGst: 'GST', colTotal: 'Total', colQty: 'Quantity',
  barsTitle: (cur: string) => `Sales by month · ${cur}`,
  totalRow: 'Total',
  // conversion
  conversionTitle: 'Conversion',
  inqReceived: 'Inquiries received', inqQuoted: 'Got an issued quote', inqWon: 'Got a Won quote', inqOrdered: 'Became an order',
  qIssued: 'Quotes issued', qOpen: 'Still open', qExpired: 'Expired', qWon: 'Won', qLost: 'Lost', qWonRate: 'Won rate (won ÷ won + lost)', qConversion: 'Conversion (won ÷ issued)',
  quoted: 'Quoted', wonValue: 'Won',
  productsTitle: 'Most-asked products', colInquiries: 'Inquiries', colWon: 'Won', colWinRate: 'Win rate',
  // money owed
  colCurrency: 'Currency',
  receivablesTitle: 'Money owed on issued PIs', receivablesOpen: 'Open the Payments page',
  bucket: { '0-15': '0–15 days', '16-30': '16–30 days', '31-60': '31–60 days', '60+': 'Over 60 days', all: 'Total' } as Record<string, string>,
  noneOwed: 'Nobody owes anything on an issued PI.',
  commissionTitle: 'Commission due to agents', commissionOpen: 'Open Commissions', earned: 'Earned', paid: 'Paid', owed: 'Owed', noCommission: 'No commission owed.',
  // lead cost
  leadCostTitle: 'Lead cost per order, by channel', colChannel: 'Channel', colLeads: 'Leads', colLeadCost: 'Lead cost', colOrders: 'Orders', colPerOrder: 'Per order',
  unassigned: 'Not set',
  // payment speed
  speedTitle: 'Days to pay', speedNote: 'From PI issue to the received payment that cleared it, for PIs fully paid in the period.',
  colType: 'Type', colAvgDays: 'Average days', domestic: 'Domestic', export: 'Export',
};
