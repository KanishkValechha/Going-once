import { squadSizeThatFits } from '@/convex/lib/budget';
import type { Tournament, TournamentFormat, TournamentPhase } from '@/types';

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
  /** Waiting for an organizer to approve them. They aren't players yet. */
  pendingSignups: number;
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

/** What a button on Home does: open another page, show the sign-up QR code, or set the squad size. */
export type Action = { cta: string; href: string } | 'signups' | { squadSize: number };

type NextStep = { title: string; detail: string; action: Action; second?: Action };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Still bringing people together: nobody has been sold and no matches are drawn. */
export function isSettingUp(p: Progress): boolean {
  return p.matchCount === 0 && (p.teamCount < 2 || p.soldCount === 0);
}

/** The one thing the organizer should do next, and where to do it. */
export function nextStep(p: Progress, tournament: Tournament): NextStep {
  if (isSettingUp(p)) return setupStep(p, tournament);
  const base = `/admin/${tournament._id}`;
  // Once matches are drawn they come first, even if the auction was skipped.
  if (p.matchCount > 0) {
    const left = p.playableCount - p.finalsCount;
    if (left > 0) {
      return {
        title: p.liveMatchCount > 0 ? 'Keep the score' : 'Play the matches',
        detail: `${plural(left, 'match', 'matches')} still to ${p.liveMatchCount > 0 ? 'finish' : 'play'}.`,
        action: { cta: 'Open matches', href: `${base}/matches` },
      };
    }
    return {
      title: 'That’s a wrap',
      detail: 'Every match is in. The final table is ready to share.',
      action: { cta: 'See the final table', href: `${base}/table` },
    };
  }
  if (!isAuctionDone(p, tournament.rosterSize)) {
    return {
      title: 'Carry on with the auction',
      detail: `${plural(p.poolCount + p.unsoldCount, 'player')} still to go under the hammer.`,
      action: { cta: 'Open the auction', href: `${base}/auction` },
    };
  }
  return {
    title: 'Draw the matches',
    detail: 'The auction is done. Pick a format and we’ll make the fixtures.',
    action: { cta: 'Draw matches', href: `${base}/matches` },
  };
}

/** Teams and players can come in any order, so this only suggests one. Home keeps the other ways beside it. */
function setupStep(p: Progress, tournament: Tournament): NextStep {
  const base = `/admin/${tournament._id}`;
  const size = tournament.rosterSize;
  const teams = plural(p.teamCount, 'team');
  const players = plural(p.playerCount, 'player');
  if (p.pendingSignups > 0) {
    return {
      title: `${plural(p.pendingSignups, 'sign-up')} to review`,
      detail: 'Approve them and they join your players.',
      action: { cta: 'Review sign-ups', href: `${base}/squads?view=signups` },
    };
  }
  if (p.playerCount === 0) {
    const share = 'Share a QR code and players sign up themselves. You approve who joins.';
    return {
      title: p.teamCount === 0 ? 'Who’s playing?' : 'Now the players',
      detail: p.teamCount === 0 ? share : `${teams} added. ${share}`,
      action: 'signups',
    };
  }
  if (p.teamCount < 2) {
    return {
      title: 'Add your teams',
      detail: `${players} added. ${p.teamCount === 0 ? 'Now you need at least two teams.' : 'One more team and you can start.'}`,
      action: { cta: 'Add teams', href: `${base}/squads` },
    };
  }

  const auction = { cta: 'Open the auction', href: `${base}/auction` };
  const fits = squadSizeThatFits(tournament, p);
  if (fits) {
    const left = p.playerCount - p.teamCount * fits;
    return {
      title: `${players}, ${teams}`,
      detail: `That’s ${fits} in each squad${left > 0 ? `, with ${left} left over` : ''}. Squads are set to ${size}, so ${fits < size ? 'some teams could end up short' : 'more players would miss out'}.`,
      action: { squadSize: fits },
      second: auction,
    };
  }
  if (p.playerCount < p.teamCount * size) {
    return {
      title: `${players} so far`,
      detail: `${teams} of ${size} have room for ${p.teamCount * size}. Share the QR code to get more.`,
      action: 'signups',
    };
  }
  return {
    title: 'Start the auction',
    detail: `${plural(p.poolCount + p.unsoldCount, 'player')} still to go under the hammer.`,
    action: auction,
  };
}
