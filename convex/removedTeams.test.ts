/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { beforeEach, describe, expect, test } from 'vitest';
import { api } from './_generated/api';
import { Id } from './_generated/dataModel';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');

let t: ReturnType<typeof convexTest>;
let tournamentId: Id<'tournaments'>;
let token: string;
let playerId: Id<'players'>;
let a: Id<'teams'>;
let b: Id<'teams'>;
let c: Id<'teams'>;

const organizer = () => t.withIdentity({ tokenIdentifier: 'org' });
const addTeam = (name: string) => organizer().mutation(api.teams.create, { tournamentId, name, budget: 10000 });
const removeTeam = (teamId: Id<'teams'>) => organizer().mutation(api.teams.remove, { teamId });
const bid = (teamId: Id<'teams'>, overrideAmount?: number, expectedBidCount?: number) =>
  organizer().mutation(api.auction.placeBid, { tournamentId, teamId, overrideAmount, expectedBidCount });
const act = (name: 'undoBid' | 'markSold' | 'markUnsold' | 'nextLot' | 'reopenLot') =>
  organizer().mutation(api.auction[name], { tournamentId });
const ticker = () => t.query(api.auction.liveTicker, { token });

/** What the organizer sees: who leads, at what price, and the bid counter. */
async function lot() {
  const state = (await organizer().query(api.auction.consoleState, { tournamentId }))!;
  return { phase: state.phase, bid: state.currentBid, leader: state.leadingTeamId, count: state.bidCount };
}

beforeEach(async () => {
  t = convexTest(schema, modules);
  await t.run((ctx) => ctx.db.insert('users', { tokenIdentifier: 'org', email: 'org@example.com', role: 'member' }));
  tournamentId = await organizer().mutation(api.tournaments.create, { name: 'Cup' });
  [a, b, c] = [await addTeam('A'), await addTeam('B'), await addTeam('C')];
  playerId = await organizer().mutation(api.players.create, { tournamentId, name: 'Asha Rao' });
  await t.run((ctx) => ctx.db.patch('tournaments', tournamentId, { status: 'live' }));
  token = (await organizer().query(api.tournaments.get, { tournamentId }))!.viewerToken;
  await organizer().mutation(api.auction.selectPlayer, { tournamentId, playerId });
});

describe('undo after a team is removed', () => {
  test('goes to the last bid from a team that is still in', async () => {
    await bid(c, 100);
    await bid(a, 200);
    await bid(b, 300);
    await removeTeam(a);
    expect(await lot()).toEqual({ phase: 'bidding', bid: 300, leader: b, count: 3 });

    await act('undoBid');
    expect(await lot()).toEqual({ phase: 'bidding', bid: 100, leader: c, count: 3 });
    expect(await ticker()).toMatchObject({ currentBid: 100, leadingTeam: { name: 'C' } });

    await act('markSold');
    expect(await ticker()).toMatchObject({ phase: 'result', sold: true, soldPrice: 100, soldTeam: { name: 'C' } });
  });

  test('A, B, A, B without A steps through the bids from B', async () => {
    await bid(a, 100);
    await bid(b, 200);
    await bid(a, 300);
    await bid(b, 400);
    await removeTeam(a);

    await act('undoBid');
    expect(await lot()).toMatchObject({ bid: 200, leader: b });
    await act('undoBid');
    expect(await lot()).toMatchObject({ bid: null, leader: null });
    await act('undoBid');
    expect(await lot()).toMatchObject({ bid: null, leader: null });
  });

  test('leaves no bids when every earlier one was theirs, and bidding starts over', async () => {
    await bid(a, 100);
    await bid(b, 200);
    await removeTeam(a);
    await act('undoBid');
    expect(await lot()).toEqual({ phase: 'bidding', bid: null, leader: null, count: 2 });
    expect(await ticker()).toMatchObject({ currentBid: null, leadingTeam: null });
    await expect(act('markSold')).rejects.toThrow('No bids placed');

    // The counter never goes back, so a late double click is still dropped.
    expect(await bid(b, undefined, 1)).toMatchObject({ ignored: true });
    expect(await bid(b, undefined, 2)).toEqual({ ignored: false, currentBid: 100, bidCount: 3 });
    await act('markSold');
    expect(await ticker()).toMatchObject({ sold: true, soldPrice: 100, soldTeam: { name: 'B' } });
  });
});

describe('a player who goes up a second time', () => {
  const upAgain = () => organizer().mutation(api.auction.selectPlayer, { tournamentId, playerId });

  test('does not get bids from the first time back on undo', async () => {
    await bid(a, 100);
    await bid(b, 200);
    await act('markSold');
    await removeTeam(b);
    await upAgain();
    await bid(c, 150);
    await act('undoBid');
    expect(await lot()).toEqual({ phase: 'bidding', bid: null, leader: null, count: 1 });
    await act('undoBid');
    expect(await lot()).toMatchObject({ bid: null, leader: null });
  });

  test('does not get them back when a removed team was left leading', async () => {
    await bid(c, 100);
    await bid(b, 200);
    await act('markUnsold');
    await upAgain();
    await bid(a, 100);
    await t.run((ctx) => ctx.db.delete('teams', a));
    expect(await lot()).toEqual({ phase: 'bidding', bid: null, leader: null, count: 1 });
    await expect(act('markSold')).rejects.toThrow('No bids placed');
  });
});

describe('reopening after a team is removed', () => {
  test('the leader of an unsold player does not come back', async () => {
    await bid(a, 100);
    await bid(b, 200);
    await act('markUnsold');
    await removeTeam(b);
    await act('reopenLot');
    expect(await lot()).toEqual({ phase: 'bidding', bid: 100, leader: a, count: 2 });
    await act('markSold');
    expect(await ticker()).toMatchObject({ sold: true, soldTeam: { name: 'A' } });
  });

  test('starts with no bids when they were all theirs', async () => {
    await bid(b, 200);
    await act('markUnsold');
    await removeTeam(b);
    await act('reopenLot');
    expect(await lot()).toEqual({ phase: 'bidding', bid: null, leader: null, count: 1 });
  });
});

describe('the result on screen', () => {
  test('goes when the buyer is removed, so nobody reads it as unsold', async () => {
    await bid(a, 100);
    await bid(b, 200);
    await act('markSold');
    await removeTeam(b);
    expect(await lot()).toMatchObject({ phase: 'idle' });
    expect(await ticker()).toEqual({ phase: 'idle' });
    expect(await t.run((ctx) => ctx.db.get('players', playerId))).toMatchObject({ status: 'available' });
    await expect(act('reopenLot')).rejects.toThrow('No resolved lot');
  });

  test('stays when another team is removed', async () => {
    await bid(a, 100);
    await bid(b, 200);
    await act('markSold');
    await removeTeam(a);
    expect(await ticker()).toMatchObject({ phase: 'result', sold: true, soldTeam: { name: 'B' } });
  });

  test('stays when the player really went unsold', async () => {
    await bid(a, 100);
    await act('markUnsold');
    await removeTeam(a);
    expect(await ticker()).toMatchObject({ phase: 'result', sold: false });
  });
});

// Can't happen any more, but one may be open when this is deployed.
describe('an auction that a removed team was already left in', () => {
  /** C 100, A 200, and A gone while still leading. */
  async function removedLeader() {
    await bid(c, 100);
    await bid(a, 200);
    await t.run(async (ctx) => {
      const state = (await ctx.db.query('auctionState').first())!;
      await ctx.db.patch('auctionState', state._id, { call: 2 });
      await ctx.db.delete('teams', a);
    });
  }

  test('shows the last bid that still counts, with no call on it', async () => {
    await removedLeader();
    expect(await lot()).toEqual({ phase: 'bidding', bid: 100, leader: c, count: 2 });
    expect(await ticker()).toMatchObject({ currentBid: 100, call: null, leadingTeam: { name: 'C' } });
  });

  test('sells to the team on screen', async () => {
    await removedLeader();
    await act('markSold');
    expect(await ticker()).toMatchObject({ sold: true, soldPrice: 100, soldTeam: { name: 'C' } });
  });

  test('can be called once, twice, and sold', async () => {
    await removedLeader();
    for (const call of [1, 2] as const) {
      await organizer().mutation(api.auction.setCall, { tournamentId, call, expectedBidCount: 2 });
      expect(await ticker()).toMatchObject({ call, currentBid: 100, leadingTeam: { name: 'C' } });
    }
    await act('markSold');
    expect(await ticker()).toMatchObject({ sold: true, soldTeam: { name: 'C' } });
  });

  test('keeps the team on screen from being removed', async () => {
    await removedLeader();
    await expect(removeTeam(c)).rejects.toThrow('leading the current bid');
    await removeTeam(b);
    expect(await lot()).toMatchObject({ bid: 100, leader: c });
  });

  test('takes the next bid from the price on screen', async () => {
    await removedLeader();
    await bid(b, 150);
    expect(await lot()).toMatchObject({ bid: 150, leader: b, count: 3 });
    await act('undoBid');
    expect(await lot()).toMatchObject({ bid: 100, leader: c });
  });

  test('undo takes back the bid on screen', async () => {
    await removedLeader();
    await act('undoBid');
    expect(await lot()).toMatchObject({ bid: null, leader: null });
  });

  test('does not show a player who went back to the pool as unsold', async () => {
    await bid(a, 100);
    await act('markSold');
    await t.run(async (ctx) => {
      await ctx.db.patch('players', playerId, { status: 'available', soldToTeamId: undefined, soldPrice: undefined });
      await ctx.db.delete('teams', a);
    });
    expect(await lot()).toMatchObject({ phase: 'idle' });
    expect(await ticker()).toEqual({ phase: 'idle' });
  });
});
