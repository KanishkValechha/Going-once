import type { TournamentFormat, TournamentPhase } from '@/types';

export const FORMAT_LABEL: Record<TournamentFormat, string> = {
  single_elimination: 'Knockout',
  round_robin: 'League',
  double_round_robin: 'Double league',
  groups_knockout: 'Groups, then knockout',
};

export const FORMAT_DESC: Record<TournamentFormat, string> = {
  round_robin: 'Everyone plays everyone once. Top of the table wins.',
  double_round_robin: 'Everyone plays everyone twice. Top of the table wins.',
  single_elimination: 'Lose once and you’re out. Odd numbers get byes.',
  groups_knockout: 'Small leagues first, then the best go into a knockout.',
};

export const FORMAT_ORDER: TournamentFormat[] = [
  'round_robin',
  'double_round_robin',
  'single_elimination',
  'groups_knockout',
];

const pairs = (n: number) => (n * (n - 1)) / 2;

/** How many matches a format makes, not counting byes. */
export function countMatches(format: TournamentFormat, teams: number, groups: number, advance: number): number {
  if (format === 'round_robin') return pairs(teams);
  if (format === 'double_round_robin') return pairs(teams) * 2;
  if (format === 'single_elimination') return teams - 1;
  let total = groups * advance - 1;
  for (let g = 0; g < groups; g++) total += pairs(Math.floor(teams / groups) + (g < teams % groups ? 1 : 0));
  return total;
}

export type Progress = {
  teamCount: number;
  playerCount: number;
  soldCount: number;
  poolCount: number;
  unsoldCount: number;
  spent: number;
  matchCount: number;
  playableCount: number;
  finalsCount: number;
  liveMatchCount: number;
};

/** Where a tournament actually is, derived from its progress. */
export function derivePhase(p: Progress): TournamentPhase {
  if (p.playableCount > 0 && p.finalsCount === p.playableCount) return 'completed';
  if (p.matchCount > 0) return 'live';
  if (p.soldCount > 0 || (p.playerCount > 0 && p.poolCount === 0)) return 'auction';
  return 'setup';
}

/** Every result is in, or an organizer called it early. */
export const isFinished = (t: Progress & { status: string }) =>
  t.status === 'completed' || derivePhase(t) === 'completed';

export const PHASE_LABEL: Record<TournamentPhase, string> = {
  setup: 'Setting up',
  auction: 'Auction',
  live: 'Matches',
  completed: 'Finished',
};

/** Nobody left to sell, or no squad with room to buy them. */
export function isAuctionDone(p: Progress, rosterSize: number): boolean {
  if (p.playerCount === 0) return false;
  const squadsFull = p.teamCount >= 2 && p.soldCount >= p.teamCount * rosterSize;
  return squadsFull || p.poolCount + p.unsoldCount === 0;
}

type NextStep = { title: string; detail: string; cta: string; href: string };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The one thing the organizer should do next, and where to do it. */
export function nextStep(p: Progress, tournamentId: string, rosterSize: number): NextStep {
  const base = `/admin/${tournamentId}`;
  // Once matches are drawn they come first, even if the auction was skipped.
  if (p.matchCount > 0) {
    const left = p.playableCount - p.finalsCount;
    if (left > 0) {
      return {
        title: p.liveMatchCount > 0 ? 'Keep the score' : 'Play the matches',
        detail: `${plural(left, 'match', 'matches')} still to ${p.liveMatchCount > 0 ? 'finish' : 'play'}.`,
        cta: 'Open matches',
        href: `${base}/matches`,
      };
    }
    return {
      title: 'That’s a wrap',
      detail: 'Every match is in. The final table is ready to share.',
      cta: 'See the final table',
      href: `${base}/table`,
    };
  }
  if (p.teamCount < 2) {
    return {
      title: 'Add your teams',
      detail: p.teamCount === 0 ? 'You need at least two to get going.' : 'One more team and you can start.',
      cta: 'Add teams',
      href: `${base}/squads`,
    };
  }
  const needed = p.teamCount * rosterSize;
  if (p.soldCount === 0 && p.playerCount < needed) {
    return {
      title: 'Add your players',
      detail: `${p.playerCount} of ${needed} needed to fill ${plural(p.teamCount, 'squad')} of ${rosterSize}.`,
      cta: 'Add players',
      href: `${base}/squads?view=players`,
    };
  }
  if (!isAuctionDone(p, rosterSize)) {
    return {
      title: p.soldCount > 0 ? 'Carry on with the auction' : 'Start the auction',
      detail: `${plural(p.poolCount + p.unsoldCount, 'player')} still to go under the hammer.`,
      cta: 'Open the auction',
      href: `${base}/auction`,
    };
  }
  return {
    title: 'Draw the matches',
    detail: 'The auction is done. Pick a format and we’ll make the fixtures.',
    cta: 'Draw matches',
    href: `${base}/matches`,
  };
}
