import { describe, expect, test } from 'vitest';
import type { Tournament } from '@/types';
import { nextStep, type Progress } from './tournament';

const NOTHING: Progress = {
  teamCount: 0,
  playerCount: 0,
  pendingSignups: 0,
  soldCount: 0,
  poolCount: 0,
  unsoldCount: 0,
  spent: 0,
  matchCount: 0,
  playableCount: 0,
  finalsCount: 0,
  liveMatchCount: 0,
};
const cup = { _id: 'cup', rosterSize: 11, defaultBudget: 10_000, minBid: 100 } as Tournament;

function next(counts: Partial<Progress>, tournament = cup) {
  const step = nextStep({ ...NOTHING, poolCount: counts.playerCount ?? 0, ...counts }, tournament);
  return typeof step.action === 'object' && 'href' in step.action ? step.action.href : step.action;
}

describe('the next step while setting up', () => {
  test('teams and players can come in either order', () => {
    expect(next({})).toBe('signups');
    expect(next({ teamCount: 4 })).toBe('signups');
    expect(next({ playerCount: 40 })).toBe('/admin/cup/squads');
    expect(next({ playerCount: 40, teamCount: 1 })).toBe('/admin/cup/squads');
  });

  test('people who signed up come first, until the auction or the matches begin', () => {
    const review = '/admin/cup/squads?view=signups';
    expect(next({ pendingSignups: 3 })).toBe(review);
    expect(next({ pendingSignups: 3, playerCount: 44, teamCount: 4 })).toBe(review);
    expect(next({ pendingSignups: 3, playerCount: 44, teamCount: 4, soldCount: 1 })).toBe('/admin/cup/auction');
    expect(next({ pendingSignups: 3, teamCount: 4, matchCount: 6, playableCount: 6 })).toBe('/admin/cup/matches');
  });

  test('uneven numbers get a squad size that every team can fill', () => {
    expect(next({ teamCount: 4, playerCount: 37 })).toEqual({ squadSize: 9 });
    expect(next({ teamCount: 4, playerCount: 37 }, { ...cup, rosterSize: 9 })).toBe('/admin/cup/auction');
    expect(next({ teamCount: 4, playerCount: 56 })).toEqual({ squadSize: 14 });
  });

  test('no squad size when players are still missing, many are meant to miss out, or the purse is too small', () => {
    expect(next({ teamCount: 4, playerCount: 20 })).toBe('signups');
    expect(next({ teamCount: 4, playerCount: 100 })).toBe('/admin/cup/auction');
    expect(next({ teamCount: 4, playerCount: 56 }, { ...cup, defaultBudget: 1100 })).toBe('/admin/cup/auction');
  });
});
