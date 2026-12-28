// Strings for switching a quote or a draft PI between INR, USD and EUR (components/quoteform/useCurrencySwitch.tsx): the figures are converted
// by the API at the saved dollar and euro rates.

/** How the API's rate reads for one switch: rupees per dollar or euro, euros per dollar (USD -> EUR), dollars per euro (EUR -> USD). */
const rateText = (from: string, to: string, rate: string) => {
  const pair = new Set([from, to]);
  if (pair.has('INR')) return pair.has('EUR') ? `₹${rate} per €` : `₹${rate} per US$`;
  return from === 'USD' ? `€${rate} per US$` : `US$${rate} per €`;
};
/** Which saved rate a switch needs, in words. */
const rateName = (from: string, to: string) => {
  const pair = new Set([from, to]);
  if (pair.has('INR')) return pair.has('EUR') ? 'euro rate is' : 'dollar rate is';
  return 'dollar or euro rate is';
};

export const currencySwitch = {
  converted: (from: string, to: string, rate: string, day: string, today: boolean) =>
    `Rates, freight, insurance and discount converted from ${from} to ${to} at ${rateText(from, to, rate)} (${today ? 'today\'s rate' : `rate of ${day}, not today: update it on the dashboard if it has moved`}). Check them before you issue.`,
  restored: (to: string) => `Back in ${to}: the figures are exactly as they were before the switch.`,
  noRate: (from: string, to: string) => `No ${rateName(from, to)} saved, so the figures cannot be converted. An administrator sets it on the dashboard.`,
  failed: (why: string) => `The figures could not be converted: ${why}`,
  switchOnly: (to: string) => `Switch to ${to} without converting`,
};
