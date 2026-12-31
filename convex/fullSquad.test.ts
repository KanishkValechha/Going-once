/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { beforeEach, describe, expect, test } from 'vitest';
import { api } from './_generated/api';
import { Id } from './_generated/dataModel';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');

let t: ReturnType<typeof convexTest>;
let tournamentId: Id<'tournaments'>;
let captain: Id<'players'>;
let asha: Id<'players'>;
let dev: Id<'players'>;
let lions: Id<'teams'>;
let bears: Id<'teams'>;

const organizer = () => t.withIdentity({ tokenIdentifier: 'org' });
const assign = (playerId: Id<'players'>, teamId: Id<'teams'>, price = 0) =>
  organizer().mutation(api.players.directAssign, { playerId, teamId, price });
const bid = (teamId: Id<'teams'>, overrideAmount?: number) =>
  organizer().mutation(api.auction.placeBid, { tournamentId, teamId, overrideAmount });
const act = (name: 'markSold' | 'undoBid' | 'reopenLot') => organizer().mutation(api.auction[name], { tournamentId });
const team = (id: Id<'teams'>) => t.run(async (ctx) => (await ctx.db.get('teams', id))!);
const lot = async () => {
  const { currentBid, leadingTeamId } = (await organizer().query(api.auction.consoleState, { tournamentId }))!;
  return { currentBid, leadingTeamId };
};

const full = 'Lions have no place left in their squad.';

// Squads of 2. Meera is a captain whose bidding opens at 0, and she is up.
beforeEach(async () => {
  t = convexTest(schema, modules);
  await t.run((ctx) => ctx.db.insert('users', { tokenIdentifier: 'org', email: 'org@example.com', role: 'member' }));
  const create = { name: 'Cup', defaultBudget: 1000, rosterSize: 2, minBid: 100 };
  tournamentId = await organizer().mutation(api.tournaments.create, create);
  lions = await organizer().mutation(api.teams.create, { tournamentId, name: 'Lions' });
  bears = await organizer().mutation(api.teams.create, { tournamentId, name: 'Bears' });
  asha = await organizer().mutation(api.players.create, { tournamentId, name: 'Asha Rao' });
  dev = await organizer().mutation(api.players.create, { tournamentId, name: 'Dev Patel' });
  const meera = { name: 'Meera Nair', isCaptain: true, captainMinBid: 0 };
  captain = await organizer().mutation(api.players.create, { tournamentId, ...meera });
  await organizer().mutation(api.auction.selectPlayer, { tournamentId, playerId: captain });
  await assign(asha, lions);
});

describe('bidding when it opens at 0', () => {
  test.each([undefined, 0, 100])('a full team cannot bid (%s)', async (amount) => {
    await assign(dev, lions);
    await expect(bid(lions, amount)).rejects.toThrow(`${full} Take a bid from another team.`);
    expect(await lot()).toEqual({ currentBid: null, leadingTeamId: null });
  });

  test('a full team cannot bid when the whole tournament opens at 0', async () => {
    await organizer().mutation(api.players.update, { playerId: captain, isCaptain: false });
    // Only an older tournament can.
    await t.run((ctx) => ctx.db.patch('tournaments', tournamentId, { minBid: 0 }));
    await assign(dev, lions);
    await expect(bid(lions)).rejects.toThrow(full);
  });

  // The last place, and a team with nothing left to spend: both may still bid 0.
  test('a team with one place and no money can still win at 0', async () => {
    await organizer().mutation(api.teams.update, { teamId: lions, remainingBudget: 0 });
    await bid(lions);
    await act('markSold');
    expect(await team(lions)).toMatchObject({ remainingBudget: 0, playersWon: 2 });
  });

  test('the leader at 0 cannot be given another player for their last place', async () => {
    await bid(lions);
    await expect(assign(dev, lions)).rejects.toThrow('This change would leave no place for the player in their squad.');
    await act('markSold');
    expect((await team(lions)).playersWon).toBe(2);
  });

  test('Sold is refused when undo goes back to a team that has filled up since', async () => {
    await bid(lions);
    await bid(bears);
    await assign(dev, lions);
    await act('undoBid');
    await expect(act('markSold')).rejects.toThrow(`${full} Undo the bid or mark the player unsold.`);
    expect((await team(lions)).playersWon).toBe(2);
  });

  test('Sold is refused when a reopened player’s team has filled up since', async () => {
    await bid(lions);
    await act('markSold');
    await assign(captain, bears);
    await assign(dev, lions);
    await act('reopenLot');
    await expect(act('markSold')).rejects.toThrow(full);
    expect((await team(lions)).playersWon).toBe(2);
  });
});

describe('assigning by hand', () => {
  let extra: Id<'players'>;
  beforeEach(async () => {
    await assign(dev, lions, 200);
    extra = await organizer().mutation(api.players.create, { tournamentId, name: 'Isha Verma' });
  });

  test.each([0, 100])('is refused for a full team at a price of %s', async (price) => {
    await assign(extra, bears, 300);
    await expect(assign(extra, lions, price)).rejects.toThrow(full);
    // The refusal leaves the team they already had.
    expect(await team(lions)).toMatchObject({ remainingBudget: 800, playersWon: 2 });
    expect(await team(bears)).toMatchObject({ remainingBudget: 700, playersWon: 1 });
  });

  test('is refused for a player in the pool with that team still on them, as in older tournaments', async () => {
    await t.run((ctx) => ctx.db.patch('players', extra, { soldToTeamId: lions, soldPrice: 200 }));
    await expect(assign(extra, lions)).rejects.toThrow(full);
    expect(await team(lions)).toMatchObject({ remainingBudget: 800, playersWon: 2 });
  });

  test('can still change the price of a player in a full team', async () => {
    await assign(dev, lions, 500);
    expect(await team(lions)).toMatchObject({ remainingBudget: 500, playersWon: 2 });
  });

  // A team can already be over, from before this rule or a smaller squad size.
  test('can still change a price, or move a player out, when a team has too many', async () => {
    await organizer().mutation(api.tournaments.update, { tournamentId, rosterSize: 1 });
    await assign(dev, lions, 500);
    expect(await team(lions)).toMatchObject({ remainingBudget: 500, playersWon: 2 });
    await assign(dev, bears, 500);
    expect(await team(lions)).toMatchObject({ remainingBudget: 1000, playersWon: 1 });
    await expect(assign(dev, lions, 0)).rejects.toThrow(full);
  });
});
