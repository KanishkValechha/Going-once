/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { beforeEach, expect, test } from 'vitest';
import { api } from './_generated/api';
import { Id } from './_generated/dataModel';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');

let t: ReturnType<typeof convexTest>;
let tournamentId: Id<'tournaments'>;
let token: string;
let a: Id<'teams'>;
let b: Id<'teams'>;
let asha: Id<'players'>;
let dev: Id<'players'>;

const organizer = () => t.withIdentity({ tokenIdentifier: 'org' });
const goLive = () => organizer().mutation(api.tournaments.setLive, { tournamentId });
const goOffAir = () => organizer().mutation(api.tournaments.pause, { tournamentId });
const select = (playerId: Id<'players'>) => organizer().mutation(api.auction.selectPlayer, { tournamentId, playerId });
const bid = (teamId: Id<'teams'>) => organizer().mutation(api.auction.placeBid, { tournamentId, teamId });
const act = (name: 'undoBid' | 'markSold' | 'markUnsold' | 'nextLot' | 'reopenLot') =>
  organizer().mutation(api.auction[name], { tournamentId });
/** What the crowd sees. */
const live = () => t.query(api.auction.liveTicker, { token });

/** What the organizer sees, without the tournament's own on-air status. */
async function onConsole() {
  const { tournament, ...rest } = (await organizer().query(api.auction.consoleState, { tournamentId }))!;
  expect(tournament.status).toBeDefined();
  return rest;
}

/** Asha is up. A opens at 100, B goes to 200, and it's called once. */
async function openBidding() {
  await select(asha);
  await bid(a);
  await bid(b);
  await organizer().mutation(api.auction.setCall, { tournamentId, call: 1, expectedBidCount: 2 });
}

beforeEach(async () => {
  t = convexTest(schema, modules);
  await t.run((ctx) => ctx.db.insert('users', { tokenIdentifier: 'org', email: 'org@example.com', role: 'member' }));
  tournamentId = await organizer().mutation(api.tournaments.create, { name: 'Cup', rosterSize: 1 });
  token = (await organizer().query(api.tournaments.get, { tournamentId }))!.viewerToken;
  const addTeam = (name: string) => organizer().mutation(api.teams.create, { tournamentId, name });
  const addPlayer = (name: string) => organizer().mutation(api.players.create, { tournamentId, name });
  [a, b] = [await addTeam('A'), await addTeam('B')];
  [asha, dev] = [await addPlayer('Asha Rao'), await addPlayer('Dev Patel')];
});

test('going on air for the first time keeps the player and the bids already taken', async () => {
  await openBidding();
  const before = await onConsole();
  expect(before).toMatchObject({ phase: 'bidding', currentBid: 200, leadingTeamId: b, bidCount: 2, call: 1 });
  expect(await live()).toEqual({ phase: 'invalid' });

  await goLive();
  expect(await onConsole()).toEqual(before);
  expect(await live()).toMatchObject({
    phase: 'bidding',
    player: { name: 'Asha Rao' },
    currentBid: 200,
    leadingTeam: { name: 'B' },
    call: 1,
  });

  // Undo still steps back through the bids from before, and the lot can be sold.
  await act('undoBid');
  expect(await onConsole()).toMatchObject({ currentBid: 100, leadingTeamId: a });
  await act('markSold');
  expect(await live()).toMatchObject({ phase: 'result', sold: true, soldPrice: 100, soldTeam: { name: 'A' } });
});

test('going off air and on again before the first sale changes nothing', async () => {
  await goLive();
  await openBidding();
  const before = await onConsole();
  await goOffAir();
  expect(await onConsole()).toEqual(before);
  expect(await live()).toEqual({ phase: 'invalid' });
  await goLive();
  expect(await onConsole()).toEqual(before);
  expect(await live()).toMatchObject({ phase: 'bidding', currentBid: 200 });
});

test('going off air and on again after a sale changes nothing', async () => {
  await goLive();
  await select(dev);
  await bid(a);
  await act('markSold');
  await act('nextLot');
  await select(asha);
  await bid(b);
  const before = await onConsole();
  expect(before).toMatchObject({ phase: 'bidding', currentBid: 100, leadingTeamId: b });
  await goOffAir();
  await goLive();
  expect(await onConsole()).toEqual(before);
});

test('an unsold result stays on screen and can still be reopened', async () => {
  await openBidding();
  await act('markUnsold');
  const before = await onConsole();
  await goLive();
  expect(await onConsole()).toEqual(before);
  expect(await live()).toMatchObject({ phase: 'result', sold: false, player: { name: 'Asha Rao' } });
  await act('reopenLot');
  expect(await onConsole()).toMatchObject({ phase: 'bidding', currentBid: 200, leadingTeamId: b });
});

test('pressing "Go on air" in a second window mid-bid changes nothing', async () => {
  await goLive();
  await openBidding();
  const before = await onConsole();
  await goLive();
  expect(await onConsole()).toEqual(before);
});

test('a player removed while up for bidding never reaches the live screen', async () => {
  await openBidding();
  await organizer().mutation(api.players.remove, { playerId: asha });
  await organizer().mutation(api.players.create, { tournamentId, name: 'Meera Nair' });
  await goLive();
  expect(await onConsole()).toMatchObject({ phase: 'idle', activePlayer: null });
  expect(await live()).toEqual({ phase: 'idle' });
  await select(dev);
  expect(await live()).toMatchObject({ phase: 'bidding', player: { name: 'Dev Patel' }, currentBid: null });
});

test('an old auction row pointing at a missing player reads as idle and does not block the next one', async () => {
  await openBidding();
  await organizer().mutation(api.players.create, { tournamentId, name: 'Meera Nair' });
  await t.run((ctx) => ctx.db.delete('players', asha));
  await goLive();
  expect(await onConsole()).toMatchObject({ phase: 'idle', activePlayer: null, currentBid: null, bidCount: 0 });
  expect(await live()).toEqual({ phase: 'idle' });
  await select(dev);
  expect(await onConsole()).toMatchObject({ phase: 'bidding', currentBid: null, leadingTeamId: null, bidCount: 0 });
});

test('a tournament with no auction row gets one', async () => {
  const rows = () => t.run((ctx) => ctx.db.query('auctionState').collect());
  await t.run(async (ctx) => {
    for (const row of await ctx.db.query('auctionState').collect()) await ctx.db.delete('auctionState', row._id);
  });
  await goLive();
  expect(await rows()).toMatchObject([{ tournamentId, phase: 'idle', bidCount: 0 }]);
  expect(await live()).toEqual({ phase: 'idle' });
  await select(asha);
  expect(await live()).toMatchObject({ phase: 'bidding', player: { name: 'Asha Rao' } });
});

test('the live page learns from the matches alone which stage the tournament is at', async () => {
  const stage = () => t.query(api.live.bracket, { token });
  expect(await stage()).toEqual({ valid: false });
  await goLive();
  expect(await stage()).toEqual({
    valid: true,
    phase: 'auction',
    tournamentName: 'Cup',
    sport: 'other',
    status: 'live',
    bracket: null,
  });

  // Two groups of two, then a final nobody has reached yet.
  for (const name of ['C', 'D']) await organizer().mutation(api.teams.create, { tournamentId, name });
  await organizer().mutation(api.bracket.generate, { tournamentId, format: 'groups_knockout', advancePerGroup: 1 });
  const play = async () => {
    const { matches } = (await organizer().query(api.bracket.view, { tournamentId }))!;
    for (const match of matches.filter((m) => m.status === 'ready')) {
      const result = { kind: 'points' as const, a: 2, b: 1 };
      await organizer().mutation(api.bracket.recordResult, { matchId: match._id, result });
    }
  };
  expect(await stage()).toMatchObject({ phase: 'matches' });
  await play();
  expect(await stage()).toMatchObject({ phase: 'matches' });
  await play();
  expect(await stage()).toMatchObject({ phase: 'completed' });
});

test('going on air needs two teams and something to show, not full squads', async () => {
  const cup = await organizer().mutation(api.tournaments.create, { name: 'Big Cup', rosterSize: 11 });
  const goLive = () => organizer().mutation(api.tournaments.setLive, { tournamentId: cup });
  const addTeam = (name: string) => organizer().mutation(api.teams.create, { tournamentId: cup, name });
  await organizer().mutation(api.players.create, { tournamentId: cup, name: 'Meera Nair' });
  await expect(goLive()).rejects.toThrow('at least two teams');
  await addTeam('A');
  await expect(goLive()).rejects.toThrow('one more team');
  await addTeam('B');
  await goLive();
});

test('a tournament without an auction goes on air once its matches are drawn', async () => {
  for (const playerId of [asha, dev]) await organizer().mutation(api.players.remove, { playerId });
  await expect(goLive()).rejects.toThrow('draw the matches');
  await organizer().mutation(api.bracket.generate, { tournamentId, format: 'round_robin' });
  await goLive();
  expect(await t.query(api.live.bracket, { token })).toMatchObject({ valid: true, phase: 'matches' });
});
