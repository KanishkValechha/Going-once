/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { beforeEach, describe, expect, test } from 'vitest';
import { api } from './_generated/api';
import { Id } from './_generated/dataModel';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');

let t: ReturnType<typeof convexTest>;
let tournamentId: Id<'tournaments'>;
let lions: Id<'teams'>;
let bears: Id<'teams'>;
let asha: Id<'players'>;
let dev: Id<'players'>;
let isha: Id<'players'>;

const organizer = () => t.withIdentity({ tokenIdentifier: 'org' });
const addPlayer = (name: string, isCaptain = false) =>
  organizer().mutation(api.players.create, { tournamentId, name, isCaptain });
const setCaptain = (playerId: Id<'players'>, isCaptain: boolean) =>
  organizer().mutation(api.players.update, { playerId, isCaptain });
const assign = (playerId: Id<'players'>, teamId: Id<'teams'>, price = 0) =>
  organizer().mutation(api.players.directAssign, { playerId, teamId, price });
const removeTeam = (teamId: Id<'teams'>) => organizer().mutation(api.teams.remove, { teamId });
const bringUp = (playerId: Id<'players'>) => organizer().mutation(api.auction.selectPlayer, { tournamentId, playerId });
const bid = (teamId: Id<'teams'>) => organizer().mutation(api.auction.placeBid, { tournamentId, teamId });
const act = (name: 'markSold' | 'undoBid') => organizer().mutation(api.auction[name], { tournamentId });
const player = (id: Id<'players'>) => t.run(async (ctx) => (await ctx.db.get('players', id))!);
const team = (id: Id<'teams'>) => t.run(async (ctx) => (await ctx.db.get('teams', id))!);

const taken = 'Lions already have a captain, Asha Rao.';
const twoCaptains = 'This change would leave them with two captains.';

// Asha captains Lions. Dev and Isha are in the pool, and Bears have no captain.
beforeEach(async () => {
  t = convexTest(schema, modules);
  await t.run((ctx) => ctx.db.insert('users', { tokenIdentifier: 'org', email: 'org@example.com', role: 'member' }));
  const create = { name: 'Cup', defaultBudget: 1000, rosterSize: 4, minBid: 100 };
  tournamentId = await organizer().mutation(api.tournaments.create, create);
  lions = await organizer().mutation(api.teams.create, { tournamentId, name: 'Lions' });
  bears = await organizer().mutation(api.teams.create, { tournamentId, name: 'Bears' });
  asha = await addPlayer('Asha Rao', true);
  dev = await addPlayer('Dev Patel');
  isha = await addPlayer('Isha Verma');
  await assign(asha, lions, 200);
});

describe('choosing captains', () => {
  test('stops at one for each team', async () => {
    await setCaptain(dev, true);
    await expect(setCaptain(isha, true)).rejects.toThrow('There is already a captain for every team.');
    await expect(addPlayer('Kabir Singh', true)).rejects.toThrow('There is already a captain for every team.');
    await setCaptain(dev, false);
    await setCaptain(isha, true);
  });

  test('finds every captain in a tournament with a lot of players', async () => {
    await t.run(async (ctx) => {
      const extra = { tournamentId, isCaptain: false, status: 'sold', soldToTeamId: lions, soldPrice: 0 } as const;
      for (let i = 0; i < 1000; i++) await ctx.db.insert('players', { ...extra, name: `Player ${i}`, sortOrder: 9 });
    });
    const last = await addPlayer('Zoya Ali', true);
    await expect(setCaptain(isha, true)).rejects.toThrow('There is already a captain for every team.');
    await assign(last, bears);
    await setCaptain(asha, false);
    await setCaptain(dev, true);
    await expect(assign(dev, bears)).rejects.toThrow('Bears already have a captain, Zoya Ali.');
  });

  test('is refused for a player whose team has a captain, until that one is unticked', async () => {
    await assign(dev, lions);
    await expect(setCaptain(dev, true)).rejects.toThrow(taken);
    await setCaptain(asha, false);
    await setCaptain(dev, true);
    expect(await player(asha)).toMatchObject({ isCaptain: false, soldToTeamId: lions });
  });

  test('a team can’t be removed while there would be more captains than teams', async () => {
    await setCaptain(dev, true);
    await expect(removeTeam(bears)).rejects.toThrow('Bears can’t be removed while there is a captain for every team.');
    await setCaptain(dev, false);
    await removeTeam(bears);
  });
});

describe('assigning a captain by hand', () => {
  beforeEach(() => setCaptain(dev, true));

  test('is refused for a team that has one, and charges nobody', async () => {
    await assign(dev, bears, 300);
    await expect(assign(dev, lions, 100)).rejects.toThrow(taken);
    expect(await player(dev)).toMatchObject({ status: 'sold', soldToTeamId: bears, soldPrice: 300 });
    expect(await team(lions)).toMatchObject({ remainingBudget: 800, playersWon: 1 });
    expect(await team(bears)).toMatchObject({ remainingBudget: 700, playersWon: 1 });
  });

  test('can still change what their own team paid', async () => {
    await assign(asha, lions, 500);
    expect(await team(lions)).toMatchObject({ remainingBudget: 500, playersWon: 1 });
  });
});

describe('changing the team and captain in one save', () => {
  const save = (playerId: Id<'players'>, isCaptain: boolean, teamId: Id<'teams'> | null) =>
    organizer().mutation(api.players.update, { playerId, isCaptain, deal: teamId && { teamId, price: 300 } });

  test('a player can leave a team with a captain to lead another, or to be auctioned as one', async () => {
    await assign(dev, lions);
    await save(dev, true, bears);
    expect(await player(dev)).toMatchObject({ isCaptain: true, soldToTeamId: bears, soldPrice: 300 });
    await save(dev, false, lions);
    expect(await player(dev)).toMatchObject({ isCaptain: false, soldToTeamId: lions });
    await save(dev, true, null);
    expect(await player(dev)).toMatchObject({ isCaptain: true, status: 'available' });
    expect(await team(lions)).toMatchObject({ remainingBudget: 800, playersWon: 1 });
    expect(await team(bears)).toMatchObject({ remainingBudget: 1000, playersWon: 0 });
  });

  test('saves nothing and charges nobody if either is refused', async () => {
    await expect(save(dev, true, lions)).rejects.toThrow(taken);
    const saved = await player(dev);
    expect(saved).toMatchObject({ isCaptain: false, status: 'available' });
    expect(saved.soldToTeamId).toBeUndefined();
    expect(await team(lions)).toMatchObject({ remainingBudget: 800, playersWon: 1 });
  });

  test('while another captain is up and the team they leave is leading', async () => {
    const hawks = await organizer().mutation(api.teams.create, { tournamentId, name: 'Hawks' });
    await setCaptain(dev, true);
    await assign(isha, bears);
    await bringUp(dev);
    await bid(bears);
    await expect(save(isha, true, bears)).rejects.toThrow(twoCaptains);
    await save(isha, true, hawks);
    expect(await player(isha)).toMatchObject({ isCaptain: true, soldToTeamId: hawks });
  });
});

describe('a captain up for bidding', () => {
  beforeEach(async () => {
    await setCaptain(dev, true);
    await bringUp(dev);
  });

  test('takes bids only from teams without one', async () => {
    await expect(bid(lions)).rejects.toThrow(`${taken} Take a bid from another team.`);
    const { teams } = (await organizer().query(api.auction.consoleState, { tournamentId }))!;
    expect(teams.map((x) => [x.name, x.captainTaken])).toEqual([
      ['Lions', true],
      ['Bears', false],
    ]);
    await bid(bears);
    await act('markSold');
    expect(await player(dev)).toMatchObject({ isCaptain: true, soldToTeamId: bears });
  });

  test('the leading team can’t be given another captain', async () => {
    await bid(bears);
    await expect(assign(asha, bears)).rejects.toThrow(twoCaptains);
    await act('markSold');
  });

  test('Sold is refused when undo goes back to a team that has a captain by then', async () => {
    const hawks = await organizer().mutation(api.teams.create, { tournamentId, name: 'Hawks' });
    await setCaptain(isha, true);
    await bid(bears);
    await bid(hawks);
    await assign(isha, bears);
    await act('undoBid');
    await expect(act('markSold')).rejects.toThrow('Bears already have a captain, Isha Verma.');
  });
});

describe('any other player up for bidding', () => {
  beforeEach(async () => {
    await bringUp(dev);
    await bid(lions);
  });

  test('can go to a team with a captain', async () => {
    await act('markSold');
    expect(await player(dev)).toMatchObject({ soldToTeamId: lions });
  });

  test('can’t become a captain while such a team leads', async () => {
    await expect(setCaptain(dev, true)).rejects.toThrow(twoCaptains);
    expect((await player(dev)).isCaptain).toBe(false);
  });
});
