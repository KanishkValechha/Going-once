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

describe('a tap from a console that is behind', () => {
  let other: Id<'players'>;

  /** What a console shows now, as it sends it with a tap. */
  async function look() {
    const state = (await organizer().query(api.auction.consoleState, { tournamentId }))!;
    const { phase, bidCount, currentBid, leadingTeamId, activePlayer } = state;
    return {
      phase: phase as 'bidding' | 'result',
      playerId: activePlayer!._id,
      bidCount,
      amount: currentBid ?? activePlayer!.soldPrice ?? null,
      teamId: leadingTeamId ?? activePlayer!.soldToTeamId ?? null,
    };
  }
  type Seen = Awaited<ReturnType<typeof look>>;
  const tap = (name: 'undoBid' | 'markSold' | 'markUnsold' | 'reopenLot', seen: Seen) =>
    organizer().mutation(api.auction[name], { tournamentId, seen });
  const tapBid = (teamId: Id<'teams'>, overrideAmount: number, seen: Seen) =>
    organizer().mutation(api.auction.placeBid, { tournamentId, teamId, overrideAmount, seen });
  const everything = () =>
    t.run(async (ctx) => [
      await ctx.db.query('auctionState').collect(),
      await ctx.db.query('players').collect(),
      await ctx.db.query('teams').collect(),
      await ctx.db.query('bids').collect(),
    ]);
  async function expectRefused(send: () => Promise<unknown>, message: string) {
    const before = await everything();
    await expect(send()).rejects.toThrow(`${message}, so your last tap didn’t count`);
    expect(await everything()).toEqual(before);
  }
  async function expectIgnored(send: () => Promise<unknown>) {
    const before = await everything();
    await send();
    expect(await everything()).toEqual(before);
  }

  // Asha is up, and B leads at 200 after a bid of 100 from A.
  beforeEach(async () => {
    other = await addPlayer('Dev Patel');
    await select();
    await bid(a, 100);
    await bid(b, 200);
  });

  /** Everything a console can send while a player is up for bidding. */
  const taps: Record<string, (seen: Seen) => Promise<unknown>> = {
    'Sold': (seen) => tap('markSold', seen),
    'Unsold': (seen) => tap('markUnsold', seen),
    'Undo': (seen) => tap('undoBid', seen),
    'Going once': (seen) => organizer().mutation(api.auction.setCall, { tournamentId, call: 1, seen }),
    'a bid': (seen) => tapBid(c, 400, seen),
  };

  describe.each(Object.keys(taps))('%s', (name) => {
    test('counts for what is still there', async () => {
      const before = await everything();
      await taps[name](await look());
      expect(await everything()).not.toEqual(before);
    });

    test('does nothing after a new bid', async () => {
      const seen = await look();
      await bid(a, 1300);
      await expectRefused(() => taps[name](seen), 'A now lead at 1,300');
    });

    test('does nothing to the next player, even with the same bid on them', async () => {
      const seen = await look();
      await act('markUnsold');
      await select(other);
      await bid(a, 100);
      await bid(b, 200);
      await expectRefused(() => taps[name](seen), 'The auction has moved on to Dev Patel');
    });

    test('does nothing once nobody is up', async () => {
      const seen = await look();
      await act('resetAuction');
      await expectRefused(() => taps[name](seen), 'The auction has moved on');
    });
  });

  test.each(['Sold', 'Unsold', 'Going once', 'a bid'])('%s does nothing after an undo', async (name) => {
    const seen = await look();
    await act('undoBid');
    await expectRefused(() => taps[name](seen), 'A now lead at 100');
    await act('undoBid');
    await expectRefused(() => taps[name](seen), 'There are no bids on Asha Rao now');
  });

  test('a bid put back after an undo is not the one that was seen', async () => {
    const seen = await look();
    await act('undoBid');
    await bid(b, 200);
    await expectRefused(() => tap('undoBid', seen), 'B now lead at 200');
  });

  test('the same button pressed twice only counts once, without a message', async () => {
    let seen = await look();
    await tapBid(c, 300, seen);
    await expectIgnored(() => tapBid(c, 300, seen));

    seen = await look();
    await tap('undoBid', seen);
    await expectIgnored(() => tap('undoBid', seen));
    expect(await lot()).toMatchObject({ bid: 200, leader: b });

    seen = await look();
    await tap('markSold', seen);
    await expectIgnored(() => tap('markSold', seen));

    const result = await look();
    await tap('reopenLot', result);
    await expectIgnored(() => tap('reopenLot', result));

    seen = await look();
    await tap('markUnsold', seen);
    await expectIgnored(() => tap('markUnsold', seen));
  });

  test('two different endings do not pass for each other', async () => {
    const seen = await look();
    await act('markSold');
    await expectRefused(() => tap('markUnsold', seen), 'Asha Rao is now sold to B for 200');
    await act('reopenLot');
    await act('undoBid');
    await act('markSold');
    await expectRefused(() => tap('markSold', seen), 'Asha Rao is now sold to A for 100');
    await act('reopenLot');
    await act('markUnsold');
    await expectRefused(() => tap('markSold', seen), 'Asha Rao is now unsold');
  });

  test('a different amount for the team that already leads is not a double tap', async () => {
    const seen = await look();
    await tapBid(c, 300, seen);
    await expectRefused(() => tapBid(c, 500, seen), 'C now lead at 300');
  });

  test('a new bid on a player from the unsold list does not pass for unsold', async () => {
    await act('markUnsold');
    await select();
    const seen = await look();
    await bid(a, 100);
    await expectRefused(() => tap('markUnsold', seen), 'A now lead at 100');
  });

  test('a late "going once" does not take back "going twice"', async () => {
    const seen = await look();
    const call = (step: 1 | 2) => organizer().mutation(api.auction.setCall, { tournamentId, call: step, seen });
    await call(1);
    await call(2);
    await expectIgnored(() => call(1));
    // A new bid starts the calls over.
    await bid(a, 300);
    await organizer().mutation(api.auction.setCall, { tournamentId, call: 1, seen: await look() });
    expect((await organizer().query(api.auction.consoleState, { tournamentId }))!.call).toBe(1);
  });

  test('Reopen does not reverse the next sale', async () => {
    await act('markSold');
    const seen = await look();
    await select(other);
    await expectRefused(() => tap('reopenLot', seen), 'The auction has moved on to Dev Patel');
    await bid(a, 100);
    await act('markSold');
    await expectRefused(() => tap('reopenLot', seen), 'The auction has moved on to Dev Patel');
  });

  test('Reopen does not reverse a corrected sale of the same player', async () => {
    await act('markSold');
    const seen = await look();
    await act('reopenLot');
    await bid(a, 1300);
    await act('markSold');
    await expectRefused(() => tap('reopenLot', seen), 'Asha Rao is now sold to A for 1,300');
    await tap('reopenLot', await look());
    expect(await lot()).toMatchObject({ bid: 1300, leader: a });
  });

  test('an opening bid goes in at the price that was seen, or not at all', async () => {
    await act('markUnsold');
    await select(other);
    const seen = await look();
    const openAt = (minBid: number) => organizer().mutation(api.tournaments.update, { tournamentId, minBid });
    await openAt(1500);
    await expectRefused(() => tapBid(c, 100, seen), 'Bids on Dev Patel now open at 1,500');
    await openAt(50);
    await tapBid(c, 100, seen);
    expect(await lot()).toMatchObject({ bid: 100, leader: c });
  });
});

test('nobody comes up for bidding before there is a team to bid', async () => {
  for (const teamId of [a, b, c]) await organizer().mutation(api.teams.remove, { teamId });
  await expect(select()).rejects.toThrow('Add the teams');
  await expect(act('revealNextPlayer')).rejects.toThrow('Add the teams');
  expect(await lot()).toMatchObject({ phase: 'idle' });
});

test('Home knows when a player is up, and tells captains from other sales', async () => {
  const isPlayerUp = () => organizer().query(api.auction.isPlayerUp, { tournamentId });
  const progress = () => organizer().query(api.tournaments.progress, { tournamentId });
  const captain = await organizer().mutation(api.players.create, { tournamentId, name: 'Dev Patel', isCaptain: true });
  await organizer().mutation(api.players.directAssign, { playerId: captain, teamId: a, price: 9100 });
  // 900 left at 100 each, on top of the captain.
  expect(await progress()).toMatchObject({ soldCount: 1, soldNonCaptainCount: 0, largestSquad: 10 });

  await select();
  await bid(b, 100);
  await act('markUnsold');
  await act('nextLot');
  expect(await isPlayerUp()).toBe(false);
  await act('revealNextPlayer');
  expect(await isPlayerUp()).toBe(true);
  await expect(t.query(api.auction.isPlayerUp, { tournamentId })).rejects.toThrow();

  await act('markUnsold');
  await organizer().mutation(api.players.directAssign, { playerId, teamId: b, price: 0 });
  expect(await progress()).toMatchObject({ soldCount: 2, soldNonCaptainCount: 1 });
});
