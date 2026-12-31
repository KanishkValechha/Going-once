import { Doc } from '../_generated/dataModel';

// Fallback for tournaments created before the tournament-wide minimum bid
// existed (the field is optional in the schema).
const DEFAULT_MIN_BID = 100;

/** Only what the sums need, so the app can do them for a tournament that doesn't exist yet. */
type Purse = Pick<Doc<'teams'>, 'playersWon' | 'remainingBudget'>;
type SquadRules = Pick<Doc<'tournaments'>, 'rosterSize' | 'minBid'>;

/** The tournament-wide minimum/opening bid for a regular (non-captain) player. */
function baseMinBid(tournament: Pick<Doc<'tournaments'>, 'minBid'>): number {
  return tournament.minBid ?? DEFAULT_MIN_BID;
}

/**
 * The opening/minimum bid for a specific player: a captain uses its own
 * `captainMinBid` (falling back to the tournament floor if unset), everyone else
 * uses the tournament-wide `minBid`. There is no per-player base price.
 *
 * An older tournament can hold one below zero, which would pay the team that buys.
 */
export function playerMinBid(tournament: Doc<'tournaments'>, player: Doc<'players'>): number {
  const own = player.isCaptain ? player.captainMinBid : undefined;
  return Math.max(0, own ?? baseMinBid(tournament));
}

/** Whether a team has every player its squad can hold. */
export function isSquadFull(team: Doc<'teams'>, tournament: Doc<'tournaments'>): boolean {
  return team.playersWon >= tournament.rosterSize;
}

/**
 * Maximum a team may commit to the lot currently being bid on, while still
 * leaving enough budget to fill its remaining required roster slots at the
 * tournament's minimum bid (the cheapest possible buy).
 *
 * remainingRequiredSlots = rosterSize - playersWon  (includes the current lot)
 * The current lot consumes one slot, so the reserve covers (slots - 1) more.
 */
export function maxAffordableBid(team: Purse, tournament: SquadRules): number {
  const remainingSlots = tournament.rosterSize - team.playersWon;
  if (remainingSlots <= 0) return 0; // roster already full
  const reserveForOtherSlots = (remainingSlots - 1) * baseMinBid(tournament);
  return team.remainingBudget - reserveForOtherSlots;
}

/**
 * Whether `amount` is a bid this team can honor given its budget and the slots
 * it still must fill. A full squad can't honor any bid, not even 0. Bids and
 * Sold are refused without it.
 */
export function canTeamAfford(team: Doc<'teams'>, tournament: Doc<'tournaments'>, amount: number): boolean {
  return !isSquadFull(team, tournament) && amount <= maxAffordableBid(team, tournament);
}

/**
 * Graduated balance flag for a team during the auction:
 *   'out' — can't bid any further (roster full or no headroom left)
 *   'low' — closing in on its limit (room for only a couple more min-bids)
 *   'ok'  — comfortable headroom.
 */
export function budgetStatus(team: Doc<'teams'>, tournament: Doc<'tournaments'>): 'ok' | 'low' | 'out' {
  if (isSquadFull(team, tournament)) return 'out';
  const max = maxAffordableBid(team, tournament);
  if (max <= 0) return 'out';
  if (max < baseMinBid(tournament) * 3) return 'low';
  return 'ok';
}

/** The biggest squad this team can still pay for, with everybody it doesn't have yet at the minimum bid. */
export function largestSquad(team: Purse, tournament: Pick<Doc<'tournaments'>, 'minBid'>): number {
  return team.playersWon + Math.floor(team.remainingBudget / Math.max(1, baseMinBid(tournament)));
}

/**
 * The squad size that gets the most players into a team with every squad full, or null when the size already set does
 * that. Also null when it would be less than half that size, because then most players are still to come.
 */
export function squadSizeThatFits(
  size: number,
  { teamCount, playerCount, largestSquad }: { teamCount: number; playerCount: number; largestSquad: number },
): number | null {
  const fits = Math.min(Math.floor(playerCount / teamCount), largestSquad);
  return fits === size || fits * 2 < size ? null : fits;
}
