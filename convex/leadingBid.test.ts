/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { beforeEach, describe, expect, test } from 'vitest';
import { api } from './_generated/api';
import { Id } from './_generated/dataModel';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');

let t: ReturnType<typeof convexTest>;
let tournamentId: Id<'tournaments'>;
let playerId: Id<'players'>;
let other: Id<'players'>;
let captain: Id<'players'>;
let lions: Id<'teams'>;
let bears: Id<'teams'>;

const organizer = () => t.withIdentity({ tokenIdentifier: 'org' });
type Settings = { name?: string; defaultBudget?: number; rosterSize?: number; minBid?: number };
const settings = (patch: Settings) => organizer().mutation(api.tournaments.update, { tournamentId, ...patch });
const team = (teamId: Id<'teams'>, patch: { name?: string; remainingBudget?: number }) =>
  organizer().mutation(api.teams.update, { teamId, ...patch });
const assign = (id: Id<'players'>, teamId: Id<'teams'>, price: number) =>
  organizer().mutation(api.players.directAssign, { playerId: id, teamId, price });
const bid = (teamId: Id<'teams'>, overrideAmount: number) =>
  organizer().mutation(api.auction.placeBid, { tournamentId, teamId, overrideAmount });
const act = (name: 'markSold' | 'markUnsold' | 'undoBid') => organizer().mutation(api.auction[name], { tournamentId });
/** Everything a refused change could have touched. */
const snapshot = () =>
  t.run(async (ctx) => [
    await ctx.db.query('tournaments').collect(),
    await ctx.db.query('teams').collect(),
    await ctx.db.query('players').collect(),
    await ctx.db.query('auctionState').collect(),
  ]);

const refused = (amount: number) =>
  `Lions lead the bidding for Asha Rao at ${amount}. After this change they couldn’t pay that and still fill their ` +
  'squad. First undo the bid in Auction, or mark the player sold or unsold.';

// Squads of 4 at a minimum of 100. Lions have a free captain, so they need 200
// for their last two places after this one, and can pay up to 800.
beforeEach(async () => {
  t = convexTest(schema, modules);
  await t.run((ctx) => ctx.db.insert('users', { tokenIdentifier: 'org', email: 'org@example.com', role: 'member' }));
  const create = { name: 'Cup', defaultBudget: 1000, rosterSize: 4, minBid: 100 };
  tournamentId = await organizer().mutation(api.tournaments.create, create);
  lions = await organizer().mutation(api.teams.create, { tournamentId, name: 'Lions' });
  bears = await organizer().mutation(api.teams.create, { tournamentId, name: 'Bears' });
  playerId = await organizer().mutation(api.players.create, { tournamentId, name: 'Asha Rao' });
  other = await organizer().mutation(api.players.create, { tournamentId, name: 'Dev Patel' });
  captain = await organizer().mutation(api.players.create, { tournamentId, name: 'Meera Nair', isCaptain: true });
  await assign(captain, lions, 0);
  await organizer().mutation(api.auction.selectPlayer, { tournamentId, playerId });
});

const changes: [string, () => Promise<unknown>][] = [
  ['a lower starting budget', () => settings({ defaultBudget: 899 })],
  ['a bigger squad', () => settings({ rosterSize: 6 })],
  ['a higher minimum bid', () => settings({ minBid: 151 })],
  ['less left to spend', () => team(lions, { remainingBudget: 899 })],
  ['another player assigned to them', () => assign(other, lions, 300)],
];
const captainLeaves: [string, () => Promise<unknown>][] = [
  ['their free captain unassigned', () => organizer().mutation(api.players.unassign, { playerId: captain })],
  ['their free captain moved', () => assign(captain, bears, 0)],
  ['their free captain removed', () => organizer().mutation(api.players.remove, { playerId: captain })],
];

describe.each(['live', 'draft'] as const)('while a team leads the bidding (%s)', (status) => {
  beforeEach(async () => {
    await t.run((ctx) => ctx.db.patch('tournaments', tournamentId, { status }));
  });

  test.each(changes)('refuses %s if they could not pay their bid', async (_, change) => {
    await bid(lions, 700);
    const before = await snapshot();
    await expect(change()).rejects.toThrow(refused(700));
    expect(await snapshot()).toEqual(before);
    await act('markSold');
  });

  // They have plenty of points, so the message mustn't blame those.
  test('refuses a change that fills their squad without the player', async () => {
    await settings({ rosterSize: 2 });
    await bid(lions, 100);
    const before = await snapshot();
    const full = 'Lions lead the bidding for Asha Rao at 100. This change would leave no place for the player in their';
    await expect(assign(other, lions, 0)).rejects.toThrow(full);
    await expect(settings({ rosterSize: 1 })).rejects.toThrow(full);
    expect(await snapshot()).toEqual(before);
    await act('markSold');
  });

  test.each(captainLeaves)('refuses %s if they could not pay their bid', async (_, change) => {
    await bid(lions, 800);
    const before = await snapshot();
    await expect(change()).rejects.toThrow(refused(800));
    expect(await snapshot()).toEqual(before);
    await act('markSold');
  });
});

describe('leaves alone', () => {
  test('changes that take the leader exactly to their bid', async () => {
    await bid(lions, 700);
    await settings({ defaultBudget: 900 });
    await act('markSold');
  });

  test.each(changes)('%s once the bid is undone', async (_, change) => {
    await bid(lions, 700);
    await act('undoBid');
    await change();
  });

  test.each(changes)('%s once the player is sold', async (_, change) => {
    await bid(lions, 600);
    await act('markSold');
    await change();
  });

  test('changes to a team that is not leading', async () => {
    await bid(bears, 500);
    await bid(lions, 700);
    await team(bears, { remainingBudget: 0 });
    await act('markSold');
  });

  // Undo can still go back to a team that can no longer pay. Sold says what to do.
  test('an earlier bidder, who may then lead after an undo', async () => {
    await bid(bears, 500);
    await bid(lions, 700);
    await team(bears, { remainingBudget: 0 });
    await act('undoBid');
    await expect(act('markSold')).rejects.toThrow(
      'Bears can’t pay 500 and still fill their squad. Undo the bid or mark the player unsold.',
    );
    await act('markUnsold');
  });

  test('filling the squad of an earlier bidder', async () => {
    await settings({ rosterSize: 2 });
    await bid(lions, 100);
    await bid(bears, 200);
    await assign(other, lions, 0);
    await act('undoBid');
    await expect(act('markSold')).rejects.toThrow(
      'Lions have no place left in their squad. Undo the bid or mark the player unsold.',
    );
  });

  test('removing the player who is up for bidding', async () => {
    await bid(lions, 700);
    await organizer().mutation(api.players.remove, { playerId });
  });

  // The console shows nobody up for bidding, so there is no bid to finish.
  test.each(changes)('%s when the player who was up is gone', async (_, change) => {
    await bid(lions, 700);
    await t.run((ctx) => ctx.db.delete('players', playerId));
    await change();
  });

  // A bid can already be too big when this is deployed.
  test('edits that help or are unrelated when the leader already cannot pay', async () => {
    await bid(lions, 700);
    await t.run((ctx) => ctx.db.patch('teams', lions, { remainingBudget: 500 }));
    await settings({ name: 'Big Cup', defaultBudget: 1000, rosterSize: 4, minBid: 100 });
    await team(lions, { name: 'Lionesses' });
    await team(lions, { remainingBudget: 600 });
    await settings({ defaultBudget: 1100 });
    await expect(act('markSold')).rejects.toThrow('Lionesses can’t pay 700');
    await settings({ defaultBudget: 1300 });
    await act('markSold');
  });
});
