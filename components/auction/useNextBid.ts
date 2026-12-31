import { useState } from 'react';
import { computeStep, nextBid } from '@/convex/lib/increment';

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
  const valid = typed === null || (typed.trim() !== '' && Number.isFinite(amount) && amount >= floor);

  const base = valid ? amount : auto;
  const down = base - minIncrement;

  return {
    amount,
    valid,
    floor,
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
