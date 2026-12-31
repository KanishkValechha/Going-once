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
  /** The biggest squad that every team can still pay for. */
  largestSquad: number;
  playerCount: number;
  soldCount: number;
  /** Without the captains, who usually get their team by hand before the auction. */
  soldNonCaptainCount: number;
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
  // With only captains in, the other players are still to come, unless the matches are drawn without them.
  const areOthersIn = p.soldNonCaptainCount > 0 || p.matchCount > 0;
  return squadsFull || (p.poolCount + p.unsoldCount === 0 && areOthersIn);
}

/** What a button on Home does: open another page, share the sign-up form, or set the squad size. */
export type Action = { cta: string; href: string } | 'signups' | { squadSize: number };

/** What the counts leave out, because it changes with every bid or sign-up. */
type Now = { isPlayerUp: boolean; pendingCount: number; isFormOpen: boolean };

type NextStep = { title: string; detail: string; action: Action; second?: Exclude<Action, 'signups'> };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Still bringing people together: no matches are drawn, and there are too few teams or the auction hasn't begun. */
export function isSettingUp(p: Progress, isPlayerUp: boolean): boolean {
  // After the last captain is sold the result stays on screen, but there is nobody left to carry on with.
  const isSelling = isPlayerUp && p.poolCount + p.unsoldCount > 0;
  const auctionStarted = isSelling || p.soldNonCaptainCount > 0 || p.unsoldCount > 0;
  return p.matchCount === 0 && (p.teamCount < 2 || !auctionStarted);
}

/** The one thing the organizer should do next, and where to do it. */
export function nextStep(p: Progress, tournament: Tournament, now: Now): NextStep {
  if (isSettingUp(p, now.isPlayerUp)) return setupStep(p, tournament, now);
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
  return drawMatches(tournament);
}

const startAuction = (p: Progress, tournament: Tournament): NextStep => ({
  title: 'Start the auction',
  detail: `${plural(p.poolCount, 'player')} still to go under the hammer.`,
  action: { cta: 'Open the auction', href: `/admin/${tournament._id}/auction` },
});

const drawMatches = (tournament: Tournament): NextStep => ({
  title: 'Draw the matches',
  detail: 'The squads are ready. Pick a format and we’ll make the fixtures.',
  action: { cta: 'Draw matches', href: `/admin/${tournament._id}/matches` },
});

/** Teams and players can come in any order, so this only suggests one. Home keeps the other ways beside it. */
function setupStep(p: Progress, tournament: Tournament, { pendingCount, isFormOpen }: Now): NextStep {
  const base = `/admin/${tournament._id}`;
  if (pendingCount > 0) {
    return {
      title: `${plural(pendingCount, 'sign-up')} to review`,
      detail: 'Approve them and they join your players.',
      action: { cta: 'Review sign-ups', href: `${base}/squads?view=signups` },
    };
  }
  const getPlayers: Action = isFormOpen ? 'signups' : { cta: 'Add players', href: `${base}/squads?view=players` };
  if (p.playerCount === 0) {
    const how = isFormOpen
      ? 'Send them the form, or let them scan the code. You approve who joins.'
      : 'Type the names or paste a list.';
    return {
      title: noPlayersTitle(p, isFormOpen),
      detail: p.teamCount === 0 ? how : `${plural(p.teamCount, 'team')} added. ${how}`,
      action: getPlayers,
    };
  }
  if (p.teamCount < 2) {
    return {
      title: 'Add your teams',
      detail: `${plural(p.playerCount, 'player')} added. ${p.teamCount === 0 ? 'Now you need at least two teams.' : 'One more team and you can start.'}`,
      action: { cta: 'Add teams', href: `${base}/squads` },
    };
  }
  if (isAuctionDone(p, tournament.rosterSize)) return drawMatches(tournament);
  return fillSquadsStep(p, tournament, getPlayers);
}

function noPlayersTitle(p: Progress, isFormOpen: boolean): string {
  if (p.teamCount > 0) return 'Now the players';
  return isFormOpen ? 'Invite your players' : 'Who’s playing?';
}

/** With teams and players there: get more, or start. Offers the squad size that suits the numbers beside it. */
function fillSquadsStep(p: Progress, tournament: Tournament, getPlayers: Action): NextStep {
  const size = tournament.rosterSize;
  const players = plural(p.playerCount, 'player');
  const room = p.teamCount * size;
  const fits = squadSizeThatFits(size, p);
  const second = fits ? { squadSize: fits } : undefined;
  if (p.playerCount < room) {
    const left = fits ? p.playerCount - p.teamCount * fits : 0;
    const smaller = fits ? `, or make squads of ${fits}${left > 0 ? ` with ${left} left over` : ''}` : '';
    return {
      title: `${players} so far`,
      detail: `${plural(p.teamCount, 'team')} of ${size} have room for ${room}. Get more players${smaller}.`,
      action: getPlayers,
      second,
    };
  }
  const start = startAuction(p, tournament);
  // Smaller only when a team can't pay for a full squad, and that leaves out even more players.
  if (!fits || fits < size) return start;
  return { ...start, detail: `Squads of ${size} leave ${p.playerCount - room} of ${players} out.`, second };
}
