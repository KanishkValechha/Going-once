import { clamp } from '@/components/landing/kit';

/* What plays when, as the page scrolls. Kept apart from the scene so the page can use it before three.js has loaded. */

/** Where the page has scrolled to: `u` through stop `at`, then `leg` of the way to the next one. */
export type Spot = { at: number; u: number; leg: number };

export const STOPS = 5;
/** The order the sports are played in. The last stop is whatever the visitor types. */
export const GAMES = ['cricket', 'football', 'basketball', 'custom'] as const;
export type Game = (typeof GAMES)[number];
export const OWN = GAMES.length - 1;
/** Each sport's share of the scroll: the court is drawn, the ball is played, then it rests on the result. */
export const DRAWN = 0.26;
const PLAYED = 0.7;
export const played = (f: number) => clamp((f - DRAWN) / (PLAYED - DRAWN));
/** Which sport is on at `u`, and how far through it we are. */
export function gameAt(u: number) {
  const index = Math.min(GAMES.length - 1, Math.floor(u * GAMES.length));
  return { index, f: u * GAMES.length - index };
}
/** What goes on the court until the visitor types their own: a new one with each bounce. */
export const EXAMPLES = [
  { name: 'Pickleball', rule: 'Sets to 11' },
  { name: 'Box cricket', rule: 'Six overs a side' },
  { name: 'Table tennis', rule: 'Best of five sets' },
];
/** For people who ask for less motion: the same stops as a handful of still pictures. */
export function pose({ at, u, leg }: Spot): Spot {
  const stop = leg < 0.5 ? at : at + 1;
  const now = leg > 0 ? (leg < 0.5 ? 1 : 0) : u;
  if (stop === 2) return { at: 2, u: (gameAt(now).index + 0.8) / GAMES.length, leg: 0 };
  return { at: stop, u: stop === 0 ? 0 : 1, leg: 0 };
}
/** Where a sport comes to rest if the page stops while its court is still being drawn, or is already leaving. */
export function restingU(u: number) {
  const { index, f } = gameAt(u);
  const last = index === GAMES.length - 1;
  return (index + clamp(f, index > 0 ? DRAWN : 0, last ? 1 : 0.86)) / GAMES.length;
}
/** How much of the play is done when the ball scores. */
export const SCORES: Record<Game, number> = {
  cricket: 0.82,
  football: 0.9,
  basketball: 0.76,
  custom: 2,
};
export const hasScored = (u: number) => {
  const { index, f } = gameAt(u);
  return played(f) >= SCORES[GAMES[index]];
};
export const BIDS = [
  { team: 1, bid: 400 },
  { team: 2, bid: 700 },
  { team: 0, bid: 1250 },
];
export const LAST_BID = BIDS.length - 1;
/** When each bid lands, then "once", "twice" and "sold", as a share of the auction's scroll. */
export const BEATS = [0, 0.22, 0.44, 0.58, 0.71, 0.84];
export const SOLD = BEATS.length - 1;
export const beatAt = (u: number) => BEATS.findLastIndex((b) => u >= b);
/** When the ball lands on the 4, and on the 6 that wins it. */
export const FINAL_BEATS = [0, 0.32, 0.64];
/** How long the hop to the next bid takes, and the bounce for each call after the last one. */
export const HOP = 0.14;
export const BOUNCE = 0.1;
/** The hop to the next key, and the six that ends on top of the big screen. */
export const TAP = 0.18;
export const SIX = 0.24;
/** Where the page goes to play each step of the auction and the final, with the ball at rest. */
export const BID_STEPS = BEATS.map((b, i) => b + (i > LAST_BID ? BOUNCE + 0.01 : 0.03));
export const FINAL_STEPS = [0.03, 0.36, 0.92];
/** Out of a hop to `next`: back to where it began, or just past where it lands, whichever is nearer. */
const outOf = (u: number, next: number, hop: number) => {
  if (u <= next - hop) return u;
  // Just past it, so rounding can't leave the words a step behind the ball.
  return u < next - hop / 2 ? next - hop : next + 0.005;
};
/** Where the auction comes to rest if the page stops while the ball is in the air. */
export function restingBid(u: number) {
  const beat = beatAt(u);
  if (beat > LAST_BID) return Math.max(u, BEATS[beat] + BOUNCE);
  return beat === LAST_BID ? u : outOf(u, BEATS[beat + 1], HOP);
}
/** The same for the final. Once the six is hit it always comes down. */
export function restingFinal(u: number) {
  const beat = FINAL_BEATS.findLastIndex((b) => u >= b);
  const to = beat === 2 ? u : outOf(u, FINAL_BEATS[beat + 1], TAP);
  return to < FINAL_BEATS[2] ? to : Math.max(to, FINAL_BEATS[2] + SIX);
}
