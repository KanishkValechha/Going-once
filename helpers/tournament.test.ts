import { describe, expect, test } from 'vitest';
import type { Tournament } from '@/types';
import { isAuctionDone, isSettingUp, nextStep, type Progress } from './tournament';

const NOTHING: Progress = {
  teamCount: 0,
  largestSquad: 100,
  playerCount: 0,
  soldCount: 0,
  soldNonCaptainCount: 0,
  poolCount: 0,
  unsoldCount: 0,
  spent: 0,
  matchCount: 0,
  playableCount: 0,
  finalsCount: 0,
  liveMatchCount: 0,
};
const cup = { _id: 'cup', rosterSize: 11 } as Tournament;

/** Where the yellow button goes, and what the one beside it does. */
function next(
  counts: Partial<Progress>,
  { tournament = cup, isPlayerUp = false, pendingCount = 0, isFormOpen = true } = {},
) {
  const progress = { ...NOTHING, poolCount: counts.playerCount ?? 0, ...counts };
  const { action, second } = nextStep(progress, tournament, { isPlayerUp, pendingCount, isFormOpen });
  const main = typeof action === 'object' && 'href' in action ? action.href : action;
  return second ? [main, second] : [main];
}

const AUCTION = '/admin/cup/auction';
const PLAYERS = '/admin/cup/squads?view=players';
const REVIEW = '/admin/cup/squads?view=signups';
const MATCHES = '/admin/cup/matches';

describe('the next step while setting up', () => {
  test('teams and players can come in either order', () => {
    expect(next({})).toEqual(['signups']);
    expect(next({ teamCount: 4 })).toEqual(['signups']);
    expect(next({ playerCount: 40 })).toEqual(['/admin/cup/squads']);
    expect(next({ playerCount: 40, teamCount: 1 })).toEqual(['/admin/cup/squads']);
  });

  test('people who signed up come first, until the auction or the matches begin', () => {
    const ready = { playerCount: 44, teamCount: 4 };
    expect(next({}, { pendingCount: 3 })).toEqual([REVIEW]);
    expect(next(ready, { pendingCount: 3 })).toEqual([REVIEW]);
    expect(next({ ...ready, soldCount: 1, soldNonCaptainCount: 1 }, { pendingCount: 3 })).toEqual([AUCTION]);
    expect(next({ teamCount: 4, matchCount: 6, playableCount: 6 }, { pendingCount: 3 })).toEqual([MATCHES]);
  });

  test('a form that takes nobody is not suggested', () => {
    expect(next({}, { isFormOpen: false })).toEqual([PLAYERS]);
    expect(next({ teamCount: 4, playerCount: 12 }, { isFormOpen: false })).toEqual([PLAYERS]);
  });

  test('uneven numbers offer a squad size that every team can fill, beside the main step', () => {
    expect(next({ teamCount: 4, playerCount: 20 })).toEqual(['signups']);
    expect(next({ teamCount: 4, playerCount: 37 })).toEqual(['signups', { squadSize: 9 }]);
    expect(next({ teamCount: 4, playerCount: 37 }, { tournament: { ...cup, rosterSize: 9 } })).toEqual([AUCTION]);
    expect(next({ teamCount: 4, playerCount: 48 })).toEqual([AUCTION, { squadSize: 12 }]);
  });

  test('squads made small early on can grow again when many more players come', () => {
    const tournament = { ...cup, rosterSize: 6 };
    expect(next({ teamCount: 4, playerCount: 52 }, { tournament })).toEqual([AUCTION, { squadSize: 13 }]);
  });

  test('no squad is offered that a team cannot pay for', () => {
    expect(next({ teamCount: 4, playerCount: 56, largestSquad: 12 })).toEqual([AUCTION, { squadSize: 12 }]);
    expect(next({ teamCount: 4, playerCount: 56, largestSquad: 11 })).toEqual([AUCTION]);
    expect(next({ teamCount: 4, playerCount: 48, largestSquad: 10 })).toEqual([AUCTION]);
    expect(next({ teamCount: 4, playerCount: 37, largestSquad: 2 })).toEqual(['signups']);
  });

  test('while a player is up, nothing leads away from the auction', () => {
    const now = { isPlayerUp: true, pendingCount: 3 };
    expect(next({ teamCount: 4, playerCount: 37 }, now)).toEqual([AUCTION]);
    expect(next({ teamCount: 4, playerCount: 37 }, { ...now, isPlayerUp: false })).toEqual([REVIEW]);
  });

  test('captains with a team are not the auction, but one other sale or an unsold player is', () => {
    const captains = { teamCount: 4, playerCount: 4, soldCount: 4, poolCount: 0 };
    expect(next(captains)).toEqual(['signups']);
    expect(next(captains, { isPlayerUp: true })).toEqual(['signups']);
    const rest = { ...captains, playerCount: 37, poolCount: 33 };
    expect(next(rest)).toEqual(['signups', { squadSize: 9 }]);
    expect(next({ ...rest, soldCount: 5, soldNonCaptainCount: 1, poolCount: 32 })).toEqual([AUCTION]);
    expect(isSettingUp({ ...NOTHING, ...rest, unsoldCount: 1 }, false)).toBe(false);
  });

  test('the auction is over when everybody has a team, but with only captains not until matches are drawn', () => {
    expect(next({ teamCount: 4, playerCount: 3, soldCount: 3, soldNonCaptainCount: 3, poolCount: 0 })).toEqual([
      MATCHES,
    ]);
    const captains = { ...NOTHING, teamCount: 4, playerCount: 4, soldCount: 4 };
    expect(isAuctionDone(captains, 11)).toBe(false);
    expect(isAuctionDone({ ...captains, matchCount: 6 }, 11)).toBe(true);
  });
});
