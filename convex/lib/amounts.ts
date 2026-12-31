import { ConvexError } from 'convex/values';

/** What a person calls each amount, and the least it can be. A captain can go to a team for free, or open at 0. */
const AMOUNTS = {
  purse: { name: 'The purse per team', least: 1 },
  squad: { name: 'The squad size', least: 1 },
  minBid: { name: 'The minimum bid', least: 1 },
  step: { name: 'The bid step', least: 1 },
  budget: { name: 'The amount left to spend', least: 0 },
  openingBid: { name: 'The opening bid', least: 0 },
  price: { name: 'The price', least: 0 },
  bid: { name: 'The bid', least: 0 },
} as const;
type AmountField = keyof typeof AMOUNTS;

/** Far more than any purse needs, and small enough that sums stay exact. */
const MOST = 1_000_000_000_000;

/**
 * What is wrong with an amount, if anything. The one already saved is never wrong, because older tournaments can hold
 * odd amounts and have to keep working until somebody changes them.
 */
export function amountProblem(field: AmountField, amount: number, saved?: number): string | null {
  const { name, least } = AMOUNTS[field];
  if (amount === saved) return null;
  if (amount > MOST) return `${name} can’t be more than ${MOST.toLocaleString('en-US')}`;
  if (Number.isInteger(amount) && amount >= least) return null;
  return `${name} must be a whole number${least === 0 ? ', zero or more' : ' above zero'}`;
}

/** Refuse an amount that makes no sense. One that wasn't sent is fine. */
export function checkAmount(field: AmountField, amount: number | null | undefined, saved?: number) {
  const problem = typeof amount === 'number' && amountProblem(field, amount, saved);
  if (problem) throw new ConvexError(problem);
}
