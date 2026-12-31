import { describe, expect, test } from 'vitest';
import type { Doc } from '@/convex/_generated/dataModel';
import type { Tournament } from '@/types';
import { isSettingUp, nextStep, type Progress } from './tournament';

const NOTHING: Progress = {
  teamCount: 0,
  playerCount: 0,
  soldCount: 0,
  soldCaptainCount: 0,
  poolCount: 0,
  unsoldCount: 0,
  spent: 0,
  matchCount: 0,
  playableCount: 0,
  finalsCount: 0,
  liveMatchCount: 0,
};
const cup = { _id: 'cup', rosterSize: 11, defaultBudget: 10_000, minBid: 100 } as Tournament;

const formWith = (form: Partial<Doc<'registrationForms'>>) =>
  ({ isOpen: true, pendingCount: 0, ...form }) as Doc<'registrationForms'>;
const waiting = formWith({ pendingCount: 3 });

/** Where the yellow button goes, and what the one beside it does. */
function next(counts: Partial<Progress>, { tournament = cup, form = null as Doc<'registrationForms'> | null } = {}) {
  const progress = { ...NOTHING, poolCount: counts.playerCount ?? 0, ...counts };
  const { action, second } = nextStep(progress, tournament, form);
  const main = typeof action === 'object' && 'href' in action ? action.href : action;
  return second ? [main, second] : [main];
}

const AUCTION = '/admin/cup/auction';
const PLAYERS = '/admin/cup/squads?view=players';
const REVIEW = '/admin/cup/squads?view=signups';

describe('the next step while setting up', () => {
  test('teams and players can come in either order', () => {
    expect(next({})).toEqual(['signups']);
    expect(next({ teamCount: 4 })).toEqual(['signups']);
    expect(next({ playerCount: 40 })).toEqual(['/admin/cup/squads']);
    expect(next({ playerCount: 40, teamCount: 1 })).toEqual(['/admin/cup/squads']);
  });

  test('people who signed up come first, until the auction or the matches begin', () => {
    const ready = { playerCount: 44, teamCount: 4 };
    expect(next({}, { form: waiting })).toEqual([REVIEW]);
    expect(next(ready, { form: waiting })).toEqual([REVIEW]);
    expect(next({ ...ready, soldCount: 1 }, { form: waiting })).toEqual([AUCTION]);
    expect(next({ teamCount: 4, matchCount: 6, playableCount: 6 }, { form: waiting })).toEqual(['/admin/cup/matches']);
  });

  test('a form the organizer closed is not suggested again', () => {
    const form = formWith({ isOpen: false });
    expect(next({}, { form })).toEqual([PLAYERS]);
    expect(next({ teamCount: 4, playerCount: 12 }, { form })).toEqual([PLAYERS]);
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
  });

  test('on air, when the first player may be up, nothing leads away from the auction', () => {
    const tournament = { ...cup, status: 'live' as const };
    expect(next({ teamCount: 4, playerCount: 37 }, { tournament, form: waiting })).toEqual([AUCTION]);
    expect(next({ teamCount: 4 }, { tournament })).toEqual(['signups']);
  });

  test('captains given a team by hand are not the auction, but a sale or an unsold player is', () => {
    const captains = { ...NOTHING, teamCount: 4, playerCount: 4, soldCount: 4, soldCaptainCount: 4 };
    expect(next(captains)).toEqual(['signups']);
    expect(isSettingUp({ ...captains, playerCount: 44, soldCount: 5, poolCount: 39 })).toBe(false);
    expect(isSettingUp({ ...NOTHING, teamCount: 4, playerCount: 44, poolCount: 43, unsoldCount: 1 })).toBe(false);
  });
});
