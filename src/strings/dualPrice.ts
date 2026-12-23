// Strings for the two prices of a grade, INR and USD (owner, 23 Dec 2026: "prices of the product should be INR and USD both"):
// the Daily rates screen shows a price that is not saved as the one worked out from the other at today's dollar rate (components/products/DailyRates.tsx).
export const dualPrice = {
  autoPlaceholder: (v: string) => `≈ ${v}`,
  autoTitle: 'Worked out from the other price at today\'s dollar rate. Quotes use it until you type a price here.',
  note: (rate: string, day: string, today: boolean) =>
    `An empty box shows the price worked out from the other one at ₹${rate} per US$ (${today ? 'today\'s rate' : `rate of ${day}, not today`}). Quotes use a price you type; otherwise the worked-out one.`,
  noRate: 'No dollar rate is saved, so an empty USD or INR price cannot be worked out. Set today\'s rate on the dashboard.',
  fill: (n: number) => `Fill ${n} empty price${n === 1 ? '' : 's'} at today's rate`,
  filled: (n: number) => `${n} price${n === 1 ? '' : 's'} filled in. Check them, then save.`,
  readAuto: (v: string) => `≈ ${v}`,
};
