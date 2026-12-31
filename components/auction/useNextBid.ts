import { useState } from 'react';
import { amountProblem } from '@/convex/lib/amounts';
import { computeStep, nextBid } from '@/convex/lib/increment';
import { formatAmount } from '@/helpers/format';

/**
 * The amount the next tap on a team will bid. Starts at the automatic next bid
 * and goes back to it whenever `resetKey` changes (new bid, undo or new lot).
 */
export function useNextBid({
  currentBid,
  minBid,
  minIncrement,
  resetKey,
}: {
  currentBid: number | null;
  minBid: number;
  minIncrement: number;
  resetKey: string;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const [key, setKey] = useState(resetKey);
  if (key !== resetKey) {
    setKey(resetKey);
    setTyped(null);
  }

  const auto = nextBid(currentBid ?? undefined, minBid, minIncrement);
  // The lowest whole amount the backend will take: the opening bid, or above the current one.
  // Only an older tournament, with a fraction in its settings, needs the rounding here and below.
  const floor = currentBid === null ? Math.ceil(minBid) : Math.floor(currentBid) + 1;
  const amount = typed === null ? auto : Number(typed);
  const problem = whyNot();
  function whyNot() {
    if (typed === null) return null;
    if (typed !== '' && amount === auto) return null;
    if (typed === '' || amount < floor) return `At least ${formatAmount(floor)}`;
    if (!amountProblem('bid', amount)) return null;
    // Shorter than its own words, so it fits beside the box on a phone.
    return Number.isInteger(amount) ? 'Too high' : 'No fractions';
  }

  const base = problem ? auto : amount;
  const down = base - minIncrement;

  return {
    amount,
    /** What is wrong with the typed amount, if anything. */
    problem,
    isAuto: typed === null || amount === auto,
    text: typed ?? String(auto),
    setText: setTyped,
    raise: () => setTyped(String(Math.ceil(base + computeStep(base, minIncrement)))),
    lower: () => setTyped(String(Math.floor(down))),
    canLower: down >= floor,
    reset: () => setTyped(null),
  };
}

export type NextBid = ReturnType<typeof useNextBid>;
