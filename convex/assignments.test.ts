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

const organizer = () => t.withIdentity({ tokenIdentifier: 'org' });
const assign = (teamId: Id<'teams'>, price: number, id = playerId) =>
  organizer().mutation(api.players.directAssign, { playerId: id, teamId, price });
const unassign = () => organizer().mutation(api.players.unassign, { playerId });
const select = () => organizer().mutation(api.auction.selectPlayer, { tournamentId, playerId });
const bid = (teamId: Id<'teams'>, overrideAmount: number) =>
  organizer().mutation(api.auction.placeBid, { tournamentId, teamId, overrideAmount });
const act = (name: 'markSold' | 'markUnsold' | 'nextLot' | 'reopenLot' | 'resetAuction') =>
  organizer().mutation(api.auction[name], { tournamentId });
const phase = async () => (await organizer().query(api.auction.consoleState, { tournamentId }))!.phase;

/** Each team's points left and players won. */
async function money() {
  const teams = await organizer().query(api.teams.listByTournament, { tournamentId });
  return Object.fromEntries(teams.map((x) => [x.name, [x.remainingBudget, x.playersWon]]));
}
const untouched = { A: [10000, 0], B: [10000, 0] };

/** A player who was given a team while already up for bidding, as the app used to allow. */
async function assignedMidLot() {
  await select();
  await t.run(async (ctx) => {
    await ctx.db.patch('players', playerId, { status: 'sold', soldToTeamId: a, soldPrice: 500 });
    await ctx.db.patch('teams', a, { remainingBudget: 9500, playersWon: 1 });
  });
}

beforeEach(async () => {
  t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    await ctx.db.insert('users', { tokenIdentifier: 'org', email: 'org@example.com', role: 'member' });
    await ctx.db.insert('users', { tokenIdentifier: 'other', email: 'other@example.com', role: 'member' });
  });
  tournamentId = await organizer().mutation(api.tournaments.create, { name: 'Cup' });
  a = await organizer().mutation(api.teams.create, { tournamentId, name: 'A', budget: 10000 });
  b = await organizer().mutation(api.teams.create, { tournamentId, name: 'B', budget: 10000 });
  playerId = await organizer().mutation(api.players.create, { tournamentId, name: 'Asha Rao' });
  await t.run((ctx) => ctx.db.patch('tournaments', tournamentId, { status: 'live' }));
  token = (await organizer().query(api.tournaments.get, { tournamentId }))!.viewerToken;
});

describe('assigning by hand', () => {
  test('moves the points, and moves them back', async () => {
    await assign(a, 500);
    expect(await money()).toEqual({ A: [9500, 1], B: [10000, 0] });
    await assign(b, 700);
    expect(await money()).toEqual({ A: [10000, 0], B: [9300, 1] });
    await assign(b, 0);
    expect(await money()).toEqual({ A: [10000, 0], B: [10000, 1] });
    await unassign();
    expect(await money()).toEqual(untouched);
  });

  test('is refused while the player is up for bidding, and says what to do', async () => {
    await select();
    await bid(b, 300);
    await expect(assign(a, 500)).rejects.toThrow(
      'Asha Rao is up for bidding. Mark them sold or unsold in Auction, then assign them.',
    );
    expect(await money()).toEqual(untouched);

    await act('markSold');
    expect(await money()).toEqual({ A: [10000, 0], B: [9700, 1] });
    await act('resetAuction');
    expect(await money()).toEqual(untouched);
  });

  test('works for everyone else while a player is up', async () => {
    const other = await organizer().mutation(api.players.create, { tournamentId, name: 'Dev Patel' });
    await select();
    await assign(a, 500, other);
    expect(await money()).toEqual({ A: [9500, 1], B: [10000, 0] });
    expect(await phase()).toBe('bidding');
  });

  test('is refused for a team in another tournament', async () => {
    const theirs = t.withIdentity({ tokenIdentifier: 'other' });
    const cup = await theirs.mutation(api.tournaments.create, { name: 'Other cup' });
    const teamId = await theirs.mutation(api.teams.create, { tournamentId: cup, name: 'C', budget: 10000 });

    await assign(a, 500);
    await expect(assign(teamId, 500)).rejects.toThrow('Team not found');
    expect(await t.run((ctx) => ctx.db.get('teams', teamId))).toMatchObject({ remainingBudget: 10000, playersWon: 0 });
    // The refusal leaves the assignment they already had.
    expect(await money()).toEqual({ A: [9500, 1], B: [10000, 0] });
  });

  test.each([-1, NaN, Infinity, -Infinity])('is refused at a price of %s', async (price) => {
    await expect(assign(a, price)).rejects.toThrow('Enter a price of 0 or more');
    expect(await money()).toEqual(untouched);
  });

  test('is refused above what the team has left', async () => {
    await expect(assign(a, 10001)).rejects.toThrow('Team cannot afford this assignment');
    expect(await money()).toEqual(untouched);
  });
});

describe('on the result screen, when bidding is over', () => {
  beforeEach(select);

  test('a sold player can move to another team, and reopening refunds that team', async () => {
    await bid(b, 300);
    await act('markSold');
    await assign(a, 500);
    expect(await money()).toEqual({ A: [9500, 1], B: [10000, 0] });
    expect(await t.query(api.auction.liveTicker, { token })).toMatchObject({
      phase: 'result',
      sold: true,
      soldPrice: 500,
      soldTeam: { name: 'A' },
    });
    await act('reopenLot');
    expect(await money()).toEqual(untouched);
    await act('markSold');
    expect(await money()).toEqual({ A: [10000, 0], B: [9700, 1] });
  });

  test('an unsold player can be given a team', async () => {
    await act('markUnsold');
    await assign(a, 500);
    expect(await money()).toEqual({ A: [9500, 1], B: [10000, 0] });
    await act('reopenLot');
    expect(await money()).toEqual(untouched);
  });

  test('a sold player who is unassigned is not shown as unsold', async () => {
    await bid(b, 300);
    await act('markSold');
    await unassign();
    expect(await money()).toEqual(untouched);
    expect(await phase()).toBe('idle');
    expect(await t.query(api.auction.liveTicker, { token })).toEqual({ phase: 'idle' });
  });

  test('changing another player leaves the result up', async () => {
    const other = await organizer().mutation(api.players.create, { tournamentId, name: 'Dev Patel' });
    await assign(a, 500, other);
    await bid(b, 300);
    await act('markSold');
    await organizer().mutation(api.players.unassign, { playerId: other });
    await organizer().mutation(api.teams.remove, { teamId: a });
    expect(await phase()).toBe('result');
    expect(await money()).toEqual({ B: [9700, 1] });
  });
});

describe('removing someone who is up for bidding', () => {
  beforeEach(async () => {
    await select();
    await bid(b, 300);
  });

  test('a player goes, and nobody pays', async () => {
    await organizer().mutation(api.players.remove, { playerId });
    expect(await phase()).toBe('idle');
    expect(await money()).toEqual(untouched);
  });

  test('the leading team stays until the bidding is over', async () => {
    await expect(organizer().mutation(api.teams.remove, { teamId: b })).rejects.toThrow('leading the current bid');
    expect(await phase()).toBe('bidding');
  });
});

// Can't happen any more, but one may be open when this is deployed.
describe('a player who already had a team when bidding ended', () => {
  beforeEach(assignedMidLot);

  test('is paid for once when sold', async () => {
    await bid(b, 300);
    await act('markSold');
    expect(await money()).toEqual({ A: [10000, 0], B: [9700, 1] });
    await act('resetAuction');
    expect(await money()).toEqual(untouched);
  });

  test('can be sold to the team that already had them', async () => {
    await bid(a, 300);
    await act('markSold');
    expect(await money()).toEqual({ A: [9700, 1], B: [10000, 0] });
  });

  test('costs nothing when marked unsold', async () => {
    await act('markUnsold');
    expect(await money()).toEqual(untouched);
    const player = await t.run((ctx) => ctx.db.get('players', playerId));
    expect(player).toMatchObject({ status: 'unsold' });
    expect(player).not.toHaveProperty('soldToTeamId');
    expect(player).not.toHaveProperty('soldPrice');
  });

  test('stays up for bidding when unassigned', async () => {
    await unassign();
    expect(await money()).toEqual(untouched);
    expect(await phase()).toBe('bidding');
  });
});
