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
let teamId: Id<'teams'>;

const organizer = () => t.withIdentity({ tokenIdentifier: 'org' });
type Patch = { name?: string; isCaptain?: boolean; captainMinBid?: number | null };
const update = (patch: Patch) => organizer().mutation(api.players.update, { playerId, ...patch });
const act = (name: 'undoBid' | 'markSold') => organizer().mutation(api.auction[name], { tournamentId });
const bid = async () => (await organizer().mutation(api.auction.placeBid, { tournamentId, teamId })).currentBid;
const bringUp = () => organizer().mutation(api.auction.selectPlayer, { tournamentId, playerId });
const opensAt = async () => (await organizer().query(api.auction.consoleState, { tournamentId }))!.activePlayer!.minBid;

// The tournament's minimum is 100, and this captain's own is 500.
beforeEach(async () => {
  t = convexTest(schema, modules);
  await t.run((ctx) => ctx.db.insert('users', { tokenIdentifier: 'org', email: 'org@example.com', role: 'member' }));
  tournamentId = await organizer().mutation(api.tournaments.create, { name: 'Cup', minBid: 100 });
  teamId = await organizer().mutation(api.teams.create, { tournamentId, name: 'Lions' });
  const captain = { name: 'Asha Rao', isCaptain: true, captainMinBid: 500 };
  playerId = await organizer().mutation(api.players.create, { tournamentId, ...captain });
});

describe('a captain’s own minimum bid', () => {
  test('is removed by null, and bidding opens at the tournament’s minimum', async () => {
    await update({ isCaptain: true, captainMinBid: null });
    expect(await t.run((ctx) => ctx.db.get('players', playerId))).not.toHaveProperty('captainMinBid');
    await bringUp();
    expect(await opensAt()).toBe(100);
    expect(await bid()).toBe(100);
  });

  // A page opened before null existed sends the second one for an emptied field.
  test.each<Patch>([{ name: 'Asha R' }, { isCaptain: true }])('stays when it is not sent: %o', async (patch) => {
    await update(patch);
    await bringUp();
    expect(await opensAt()).toBe(500);
  });

  test('can be 0, which is not the same as none', async () => {
    await update({ isCaptain: true, captainMinBid: 0 });
    await bringUp();
    expect(await opensAt()).toBe(0);
    expect(await bid()).toBe(0);
  });

  test('is gone after they stop being a captain', async () => {
    await update({ isCaptain: false });
    await update({ isCaptain: true });
    await bringUp();
    expect(await opensAt()).toBe(100);
  });
});

describe('removing it while they are up for bidding', () => {
  beforeEach(bringUp);

  test('lowers the opening price before the first bid', async () => {
    await update({ captainMinBid: null });
    expect(await opensAt()).toBe(100);
    expect(await bid()).toBe(100);
  });

  test('keeps a bid already made, and opens lower if that bid is undone', async () => {
    await bid();
    await update({ captainMinBid: null });
    expect((await organizer().query(api.auction.consoleState, { tournamentId }))!.currentBid).toBe(500);
    await act('undoBid');
    expect(await bid()).toBe(100);
    await act('markSold');
    expect(await t.run((ctx) => ctx.db.get('players', playerId))).toMatchObject({ status: 'sold', soldPrice: 100 });
  });
});
