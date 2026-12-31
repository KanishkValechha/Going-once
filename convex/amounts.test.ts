/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { beforeEach, describe, expect, test } from 'vitest';
import { api } from './_generated/api';
import { Doc, Id } from './_generated/dataModel';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');

let t: ReturnType<typeof convexTest>;
let tournamentId: Id<'tournaments'>;
let lions: Id<'teams'>;
let asha: Id<'players'>;

const organizer = () => t.withIdentity({ tokenIdentifier: 'org' });
const bid = (overrideAmount?: number) =>
  organizer().mutation(api.auction.placeBid, { tournamentId, teamId: lions, overrideAmount });
const bringUp = () => organizer().mutation(api.auction.selectPlayer, { tournamentId, playerId: asha });
const tournament = () => t.run(async (ctx) => (await ctx.db.get('tournaments', tournamentId))!);
const team = () => t.run(async (ctx) => (await ctx.db.get('teams', lions))!);
const player = () => t.run(async (ctx) => (await ctx.db.get('players', asha))!);

/** Save amounts from before they were checked. */
const older = (patch: Partial<Doc<'tournaments'>>) => t.run((ctx) => ctx.db.patch('tournaments', tournamentId, patch));

// Asha is a captain whose bidding opens at 40.
beforeEach(async () => {
  t = convexTest(schema, modules);
  await t.run((ctx) => ctx.db.insert('users', { tokenIdentifier: 'org', email: 'org@example.com', role: 'member' }));
  const cup = { name: 'Cup', defaultBudget: 1000, rosterSize: 2, minBid: 10, minBidIncrement: 5 };
  tournamentId = await organizer().mutation(api.tournaments.create, cup);
  lions = await organizer().mutation(api.teams.create, { tournamentId, name: 'Lions' });
  const captain = { name: 'Asha Rao', isCaptain: true, captainMinBid: 40 };
  asha = await organizer().mutation(api.players.create, { tournamentId, ...captain });
});

type Send = (amount: number) => Promise<unknown>;
const settings =
  (field: 'defaultBudget' | 'rosterSize' | 'minBid' | 'minBidIncrement'): Send =>
  (amount) =>
    organizer().mutation(api.tournaments.update, { tournamentId, [field]: amount });
const newTournament =
  (field: 'defaultBudget' | 'rosterSize' | 'minBid' | 'minBidIncrement'): Send =>
  (amount) =>
    organizer().mutation(api.tournaments.create, { name: 'Shield', [field]: amount });

const aboveZero: [string, Send][] = [
  ['The purse per team', newTournament('defaultBudget')],
  ['The purse per team', settings('defaultBudget')],
  ['The squad size', newTournament('rosterSize')],
  ['The squad size', settings('rosterSize')],
  ['The minimum bid', newTournament('minBid')],
  ['The minimum bid', settings('minBid')],
  ['The bid step', newTournament('minBidIncrement')],
  ['The bid step', settings('minBidIncrement')],
];

const zeroOrMore: [string, Send][] = [
  ['The amount left to spend', (budget) => organizer().mutation(api.teams.create, { tournamentId, name: 'B', budget })],
  [
    'The amount left to spend',
    (remainingBudget) => organizer().mutation(api.teams.update, { teamId: lions, remainingBudget }),
  ],
  [
    'The opening bid',
    (captainMinBid) =>
      organizer().mutation(api.players.create, { tournamentId, name: 'Dev', isCaptain: true, captainMinBid }),
  ],
  ['The opening bid', (captainMinBid) => organizer().mutation(api.players.update, { playerId: asha, captainMinBid })],
  [
    'The price',
    (price) => organizer().mutation(api.players.update, { playerId: asha, deal: { teamId: lions, price } }),
  ],
  ['The price', (price) => organizer().mutation(api.players.directAssign, { playerId: asha, teamId: lions, price })],
];

describe('an amount that makes no sense is refused', () => {
  // Two teams, so that a second captain is allowed.
  beforeEach(() => organizer().mutation(api.teams.create, { tournamentId, name: 'Bears' }));

  test.each(aboveZero)('%s, above zero (case %#)', async (name, send) => {
    for (const amount of [0, -5, 12.5, NaN, -Infinity]) {
      await expect(send(amount)).rejects.toThrow(`${name} must be a whole number above zero`);
    }
    for (const amount of [1e300, Infinity]) {
      await expect(send(amount)).rejects.toThrow(`${name} can’t be more than 1,000,000,000,000`);
    }
    await send(3000);
  });

  test.each(zeroOrMore)('%s, zero or more (case %#)', async (name, send) => {
    for (const amount of [-5, 12.5, NaN, -Infinity]) {
      await expect(send(amount)).rejects.toThrow(`${name} must be a whole number, zero or more`);
    }
    for (const amount of [1e300, Infinity]) {
      await expect(send(amount)).rejects.toThrow(`${name} can’t be more than 1,000,000,000,000`);
    }
    await send(0);
  });

  test('a typed bid', async () => {
    await bringUp();
    await expect(bid(40.5)).rejects.toThrow('The bid must be a whole number, zero or more');
    await bid(41);
    await expect(bid(47.5)).rejects.toThrow('The bid must be a whole number, zero or more');
    expect(await bid(47)).toMatchObject({ currentBid: 47 });
  });
});

describe('a tournament that already has an odd amount', () => {
  const odd = { defaultBudget: 1000.5, rosterSize: 2.5, minBid: 0, minBidIncrement: 2.5 };

  test('can save everything else with the odd amounts sent along', async () => {
    await older(odd);
    await organizer().mutation(api.tournaments.update, { tournamentId, name: 'Shield', ...odd });
    expect(await tournament()).toMatchObject({ name: 'Shield', ...odd });

    await t.run((ctx) => ctx.db.patch('teams', lions, { remainingBudget: -0.5 }));
    await organizer().mutation(api.teams.update, { teamId: lions, name: 'Tigers', remainingBudget: -0.5 });
    expect(await team()).toMatchObject({ name: 'Tigers', remainingBudget: -0.5 });

    await t.run((ctx) => ctx.db.patch('players', asha, { captainMinBid: -20.5 }));
    await organizer().mutation(api.players.update, { playerId: asha, name: 'Asha R', captainMinBid: -20.5 });
    expect(await player()).toMatchObject({ name: 'Asha R', captainMinBid: -20.5 });
  });

  test('can have each one put right', async () => {
    await older(odd);
    await t.run((ctx) => ctx.db.patch('teams', lions, { remainingBudget: 1000.5 }));
    const right = { defaultBudget: 1000, rosterSize: 2, minBid: 10, minBidIncrement: 5 };
    await organizer().mutation(api.tournaments.update, { tournamentId, ...right });
    expect(await tournament()).toMatchObject(right);
    // The purse moves every team by the same amount, which puts them right too.
    expect(await team()).toMatchObject({ remainingBudget: 1000 });
  });

  test('can move a player at their old price, and change it to a whole one', async () => {
    const bears = await organizer().mutation(api.teams.create, { tournamentId, name: 'Bears' });
    await t.run(async (ctx) => {
      await ctx.db.patch('players', asha, { status: 'sold', soldToTeamId: lions, soldPrice: 99.5 });
      await ctx.db.patch('teams', lions, { remainingBudget: 900.5, playersWon: 1 });
    });
    const deal = (teamId: Id<'teams'>, price: number) =>
      organizer().mutation(api.players.update, { playerId: asha, deal: { teamId, price } });
    await deal(bears, 99.5);
    expect(await team()).toMatchObject({ remainingBudget: 1000, playersWon: 0 });
    await expect(deal(bears, 98.5)).rejects.toThrow('The price must be a whole number');
    await deal(bears, 99);
    expect(await t.run((ctx) => ctx.db.get('teams', bears))).toMatchObject({ remainingBudget: 901 });
  });

  test('cannot move a player to a team that their old price would pay', async () => {
    const bears = await organizer().mutation(api.teams.create, { tournamentId, name: 'Bears' });
    await t.run((ctx) => ctx.db.patch('players', asha, { status: 'sold', soldToTeamId: lions, soldPrice: -20 }));
    const deal = { teamId: bears, price: -20 };
    await expect(organizer().mutation(api.players.update, { playerId: asha, deal })).rejects.toThrow('The price must');
  });

  test('never goes down by a step below zero', async () => {
    await older({ minBidIncrement: -50 });
    await bringUp();
    await bid();
    await expect(bid()).rejects.toThrow('must exceed the current bid');
  });

  // The console sends the automatic bid as an amount. Older pages leave it out.
  test.each(['sent', 'left out'])('still goes up by a step of 2.5, with the automatic bid %s', async (how) => {
    await older({ minBidIncrement: 2.5 });
    await bringUp();
    for (const amount of [40, 42.5, 45, 47.5]) {
      expect(await bid(how === 'sent' ? amount : undefined)).toMatchObject({ currentBid: amount });
    }
    await expect(bid(49.5)).rejects.toThrow('The bid must be a whole number');
    await bid(48);
    await organizer().mutation(api.auction.markSold, { tournamentId });
    expect(await player()).toMatchObject({ status: 'sold', soldPrice: 48 });
    expect(await team()).toMatchObject({ remainingBudget: 952 });
  });

  test.each(['sent', 'left out'])('opens at 0 instead of below it, with the bid %s', async (how) => {
    await t.run((ctx) => ctx.db.patch('players', asha, { captainMinBid: -20 }));
    await bringUp();
    await expect(bid(-20)).rejects.toThrow('now open at 0');
    expect(await bid(how === 'sent' ? 0 : undefined)).toMatchObject({ currentBid: 0 });
    await organizer().mutation(api.auction.markSold, { tournamentId });
    expect(await team()).toMatchObject({ remainingBudget: 1000 });
  });

  test('still opens at a fraction', async () => {
    await t.run((ctx) => ctx.db.patch('players', asha, { captainMinBid: 40.5 }));
    await bringUp();
    expect(await bid(40.5)).toMatchObject({ currentBid: 40.5 });
    expect(await bid(45.5)).toMatchObject({ currentBid: 45.5 });
  });
});
