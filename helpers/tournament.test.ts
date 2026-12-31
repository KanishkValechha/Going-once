import { describe, expect, test } from 'vitest';
import type { Tournament } from '@/types';
import { isAuctionDone, isSettingUp, nextStep, type Progress } from './tournament';

const NOTHING: Progress = {
  teamCount: 0,
  playerCount: 0,
  soldCount: 0,
  hasBids: false,
  poolCount: 0,
  unsoldCount: 0,
  spent: 0,
  matchCount: 0,
  playableCount: 0,
  finalsCount: 0,
  liveMatchCount: 0,
};
const cup = { _id: 'cup', rosterSize: 11, defaultBudget: 10_000, minBid: 100 } as Tournament;

/** Where the yellow button goes, and what the one beside it does. */
function next(counts: Partial<Progress>, { tournament = cup, pendingCount = 0, isClosed = false } = {}) {
  const progress = { ...NOTHING, poolCount: counts.playerCount ?? 0, ...counts };
  const { action, second } = nextStep(progress, tournament, { pendingCount, isClosed });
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
    expect(next({ ...ready, soldCount: 1, hasBids: true }, { pendingCount: 3 })).toEqual([AUCTION]);
    expect(next({ teamCount: 4, matchCount: 6, playableCount: 6 }, { pendingCount: 3 })).toEqual([MATCHES]);
  });

  test('a form that takes nobody is not suggested', () => {
    expect(next({}, { isClosed: true })).toEqual([PLAYERS]);
    expect(next({ teamCount: 4, playerCount: 12 }, { isClosed: true })).toEqual([PLAYERS]);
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

  test('no squad is bigger than the purse can fill', () => {
    const tournament = { ...cup, defaultBudget: 1100 };
    expect(next({ teamCount: 4, playerCount: 56 }, { tournament })).toEqual([AUCTION]);
    expect(next({ teamCount: 4, playerCount: 48 }, { tournament: { ...cup, defaultBudget: 1000 } })).toEqual([AUCTION]);
  });

  test('on air, when the first player may be up, nothing leads away from the auction', () => {
    const tournament = { ...cup, status: 'live' as const };
    expect(next({ teamCount: 4, playerCount: 37 }, { tournament, pendingCount: 3 })).toEqual([AUCTION]);
    expect(next({ teamCount: 4 }, { tournament })).toEqual(['signups']);
  });

  test('captains given a team by hand are not the auction, but a bid or an unsold player is', () => {
    const captains = { teamCount: 4, playerCount: 4, soldCount: 4, poolCount: 0 };
    const onAir = { ...cup, status: 'live' as const };
    expect(next(captains)).toEqual(['signups']);
    expect(next(captains, { tournament: onAir, pendingCount: 3 })).toEqual([REVIEW]);
    const rest = { ...captains, playerCount: 37, poolCount: 33 };
    expect(next(rest)).toEqual(['signups', { squadSize: 9 }]);
    expect(next({ ...rest, hasBids: true })).toEqual([AUCTION]);
    expect(isSettingUp({ ...NOTHING, ...rest, unsoldCount: 1 })).toBe(false);
  });

  test('selling by hand is an auction too, and the matches are next once everybody has a team', () => {
    expect(next({ teamCount: 4, playerCount: 40, soldCount: 20, poolCount: 20 }, { pendingCount: 3 })).toEqual([
      AUCTION,
    ]);
    expect(next({ teamCount: 4, playerCount: 32, soldCount: 32, poolCount: 0 })).toEqual([MATCHES]);
  });

  test('an auction with only captains is over once matches are drawn', () => {
    const captains = { ...NOTHING, teamCount: 4, playerCount: 4, soldCount: 4 };
    expect(isAuctionDone(captains, 11)).toBe(false);
    expect(isAuctionDone({ ...captains, matchCount: 6 }, 11)).toBe(true);
  });
});
