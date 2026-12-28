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
let a: Id<'teams'>;
let b: Id<'teams'>;
let c: Id<'teams'>;

const organizer = () => t.withIdentity({ tokenIdentifier: 'org' });
const addPlayer = (name: string) => organizer().mutation(api.players.create, { tournamentId, name });
const addTeam = (name: string) => organizer().mutation(api.teams.create, { tournamentId, name, budget: 10000 });
const select = (id = playerId) => organizer().mutation(api.auction.selectPlayer, { tournamentId, playerId: id });
const bid = (teamId: Id<'teams'>, overrideAmount: number) =>
  organizer().mutation(api.auction.placeBid, { tournamentId, teamId, overrideAmount });
const act = (
  name: 'undoBid' | 'markSold' | 'markUnsold' | 'nextLot' | 'reopenLot' | 'resetAuction' | 'revealNextPlayer',
) => organizer().mutation(api.auction[name], { tournamentId });
const undoSold = () => organizer().mutation(api.auction.undoSold, { tournamentId, playerId });

async function lot() {
  const state = (await organizer().query(api.auction.consoleState, { tournamentId }))!;
  return { phase: state.phase, bid: state.currentBid, leader: state.leadingTeamId, count: state.bidCount };
}
const noBids = { phase: 'bidding', bid: null, leader: null, count: 0 };

/** A 100, B 200, A 300. */
async function firstLotBids() {
  await select();
  await bid(a, 100);
  await bid(b, 200);
  await bid(a, 300);
}

beforeEach(async () => {
  t = convexTest(schema, modules);
  await t.run((ctx) => ctx.db.insert('users', { tokenIdentifier: 'org', email: 'org@example.com', role: 'member' }));
  tournamentId = await organizer().mutation(api.tournaments.create, { name: 'Cup' });
  [a, b, c] = [await addTeam('A'), await addTeam('B'), await addTeam('C')];
  playerId = await addPlayer('Asha Rao');
});

describe('within one lot', () => {
  test('undo steps back one bid at a time, down to none', async () => {
    await firstLotBids();
    await act('undoBid');
    expect(await lot()).toMatchObject({ bid: 200, leader: b });
    await act('undoBid');
    expect(await lot()).toMatchObject({ bid: 100, leader: a });
    await act('undoBid');
    expect(await lot()).toMatchObject({ bid: null, leader: null });
    await act('undoBid');
    expect(await lot()).toMatchObject({ bid: null, leader: null });
  });

  test('undo skips bids that were already undone', async () => {
    await firstLotBids();
    await act('undoBid');
    await bid(c, 250);
    await act('undoBid');
    expect(await lot()).toMatchObject({ bid: 200, leader: b });
  });

  test.each(['markSold', 'markUnsold'] as const)('reopening after %s picks up at the last bid', async (end) => {
    await firstLotBids();
    await act('undoBid');
    await act(end);
    await act('reopenLot');
    expect(await lot()).toEqual({ phase: 'bidding', bid: 200, leader: b, count: 3 });
    await act('undoBid');
    expect(await lot()).toMatchObject({ bid: 100, leader: a });
  });
});

describe('a player who comes up again', () => {
  // Every way a player with old bids can get back to the pool.
  const endings: Record<string, () => Promise<unknown>> = {
    'marked unsold': () => act('markUnsold'),
    'marked unsold, then back to the picker': async () => {
      await act('markUnsold');
      await act('nextLot');
    },
    'sale undone on the result screen': async () => {
      await act('markSold');
      await undoSold();
    },
    'sale undone later': async () => {
      await act('markSold');
      await act('nextLot');
      await undoSold();
    },
    'sale undone from Squads': async () => {
      await act('markSold');
      await act('nextLot');
      await organizer().mutation(api.players.unassign, { playerId });
    },
    'buying team removed': async () => {
      await act('markSold');
      await act('nextLot');
      await organizer().mutation(api.teams.remove, { teamId: a });
    },
    'auction reset': () => act('resetAuction'),
    'lot dropped with bids on it': () =>
      t.run(async (ctx) => {
        const state = await ctx.db.query('auctionState').first();
        await ctx.db.patch('auctionState', state!._id, {
          activePlayerId: undefined,
          currentBid: undefined,
          leadingTeamId: undefined,
          bidCount: 0,
          phase: 'idle',
        });
      }),
  };
  const starts: Record<string, () => Promise<unknown>> = {
    'chosen by hand': () => select(),
    'drawn at random': () => act('revealNextPlayer'),
  };

  describe.each(Object.keys(endings))('%s', (ending) => {
    test.each(Object.keys(starts))('starts clean when %s', async (start) => {
      await firstLotBids();
      await endings[ending]();
      await starts[start]();
      expect(await lot()).toEqual(noBids);

      // Undo before any bid must not bring one back.
      await act('undoBid');
      expect(await lot()).toEqual(noBids);

      // Undoing the only bid leaves none.
      await bid(c, 100);
      await act('undoBid');
      expect(await lot()).toMatchObject({ bid: null, leader: null });

      // Reopening shows this lot's winner, not the old one.
      await bid(c, 100);
      await act('markSold');
      await act('reopenLot');
      expect(await lot()).toEqual({ phase: 'bidding', bid: 100, leader: c, count: 2 });
      await act('undoBid');
      expect(await lot()).toMatchObject({ bid: null, leader: null });
    });
  });

  test('reopening an unsold lot with no bids this time shows none', async () => {
    await firstLotBids();
    await act('markUnsold');
    await select();
    await act('markUnsold');
    await act('reopenLot');
    expect(await lot()).toEqual(noBids);
  });
});

test('another player coming up leaves the first player’s bids alone', async () => {
  const other = await addPlayer('Dev Patel');
  await firstLotBids();
  // Choosing someone else mid-lot is refused and changes nothing.
  await expect(select(other)).rejects.toThrow('Finish the current lot');
  await expect(act('revealNextPlayer')).rejects.toThrow('Finish the current lot');
  expect(await lot()).toEqual({ phase: 'bidding', bid: 300, leader: a, count: 3 });

  await act('markSold');
  await select(other);
  await bid(b, 100);
  await act('undoBid');
  expect(await lot()).toMatchObject({ bid: null, leader: null });
  const bids = await t.run((ctx) => ctx.db.query('bids').collect());
  expect(bids.filter((x) => x.playerId === playerId)).toHaveLength(3);
});

describe('what is saved after each step', () => {
  // The console leaves out what doesn't count in a phase, so read the row itself.
  const saved = () =>
    t.run(async (ctx) => {
      const { activePlayerId, currentBid, leadingTeamId, bidCount, call, phase } = (await ctx.db
        .query('auctionState')
        .first())!;
      return { activePlayerId, currentBid, leadingTeamId, bidCount, call, phase };
    });
  const emptyLot = { phase: 'idle', bidCount: 0 };
  let other: Id<'players'>;

  // Every field is set: Asha is up, A leads at 300, and it is going twice.
  beforeEach(async () => {
    other = await addPlayer('Dev Patel');
    await firstLotBids();
    await organizer().mutation(api.auction.setCall, { tournamentId, call: 2, expectedBidCount: 3 });
  });

  test.each(['markSold', 'markUnsold'] as const)('%s keeps only the player, and Next clears them', async (end) => {
    await act(end);
    expect(await saved()).toEqual({ phase: 'result', activePlayerId: playerId, bidCount: 0 });
    await act('nextLot');
    expect(await saved()).toEqual(emptyLot);
  });

  test('reopening brings back the last bid without its call', async () => {
    await act('markSold');
    await act('reopenLot');
    const lastBid = { currentBid: 300, leadingTeamId: a, bidCount: 3 };
    expect(await saved()).toEqual({ phase: 'bidding', activePlayerId: playerId, ...lastBid });
  });

  test('undoing the sale on screen clears it', async () => {
    await act('markSold');
    await undoSold();
    expect(await saved()).toEqual(emptyLot);
  });

  test('undoing an earlier sale leaves the player who is up alone', async () => {
    await act('markSold');
    await select(other);
    await bid(b, 100);
    const before = await saved();
    await undoSold();
    expect(await saved()).toEqual(before);
  });

  test('starting over clears a lot that has bids', async () => {
    await act('resetAuction');
    expect(await saved()).toEqual(emptyLot);
  });

  test('bringing up a player when nobody is left clears the last result', async () => {
    await organizer().mutation(api.players.remove, { playerId: other });
    await act('markSold');
    expect(await act('revealNextPlayer')).toEqual({ revealed: false });
    expect(await saved()).toEqual(emptyLot);
  });

  test.each([
    ['chosen by hand', () => select(other)],
    ['drawn at random', () => act('revealNextPlayer')],
  ])('a player %s starts clean after one who was deleted with bids on them', async (_, start) => {
    await t.run((ctx) => ctx.db.delete('players', playerId));
    await start();
    expect(await saved()).toEqual({ phase: 'bidding', activePlayerId: other, bidCount: 0 });
  });
});

describe('paying teams back', () => {
  /** Each team's points left and players won. */
  const money = async () => {
    const teams = await organizer().query(api.teams.listByTournament, { tournamentId });
    return Object.fromEntries(teams.map((team) => [team.name, [team.remainingBudget, team.playersWon]]));
  };
  const assign = async (teamId: Id<'teams'>, price: number) =>
    organizer().mutation(api.players.directAssign, { playerId: await addPlayer('Assigned'), teamId, price });

  test('undoing a sale pays back that sale only', async () => {
    await assign(a, 500);
    await firstLotBids();
    await act('markSold');
    expect(await money()).toEqual({ A: [9200, 2], B: [10000, 0], C: [10000, 0] });
    await undoSold();
    expect(await money()).toEqual({ A: [9500, 1], B: [10000, 0], C: [10000, 0] });
    expect(await t.run((ctx) => ctx.db.get('players', playerId))).toMatchObject({ status: 'available' });
    await expect(undoSold()).rejects.toThrow('Player is not sold');
    expect(await money()).toEqual({ A: [9500, 1], B: [10000, 0], C: [10000, 0] });
  });

  test('starting over pays back every sale and empties every squad', async () => {
    await organizer().mutation(api.teams.update, { teamId: b, remainingBudget: 8000 });
    await assign(a, 500);
    await assign(a, 0);
    await assign(b, 700);
    await firstLotBids();
    await act('markSold');
    // Older versions could leave a squad count too high, or a team on a player nobody bought.
    await t.run(async (ctx) => {
      await ctx.db.patch('teams', c, { playersWon: 1 });
      const leftover = { name: 'Leftover', isCaptain: false, sortOrder: 9, soldToTeamId: c, soldPrice: 400 };
      await ctx.db.insert('players', { tournamentId, ...leftover, status: 'unsold' });
      await ctx.db.insert('players', { tournamentId, ...leftover, status: 'available' });
    });
    expect(await money()).toEqual({ A: [9200, 3], B: [7300, 1], C: [10000, 1] });

    await act('resetAuction');
    expect(await money()).toEqual({ A: [10000, 0], B: [8000, 0], C: [10000, 0] });
    const players = await t.run((ctx) => ctx.db.query('players').collect());
    expect(players).toHaveLength(6);
    for (const player of players) {
      expect(player.status).toBe('available');
      expect(player).not.toHaveProperty('soldToTeamId');
      expect(player).not.toHaveProperty('soldPrice');
    }
    expect(await t.run((ctx) => ctx.db.query('bids').collect())).toEqual([]);
  });
});
