// Strings for switching a quote between INR and USD (components/quoteform/useCurrencySwitch.tsx): the figures are converted by the API at the saved dollar rate.
export const currencySwitch = {
  converted: (from: string, to: string, rate: string, day: string, today: boolean) =>
    `Rates, freight, insurance and discount converted from ${from} to ${to} at ₹${rate} per US$ (${today ? 'today\'s rate' : `rate of ${day}, not today: update it on the dashboard if it has moved`}). Check them before you issue.`,
  restored: (to: string) => `Back in ${to}: the figures are exactly as they were before the switch.`,
  noRate: 'No dollar rate is saved, so the figures cannot be converted. An administrator sets it on the dashboard.',
  failed: (why: string) => `The figures could not be converted: ${why}`,
  switchOnly: (to: string) => `Switch to ${to} without converting`,
};
