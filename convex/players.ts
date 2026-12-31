import { ConvexError, v } from 'convex/values';
import type { Doc, Id } from './_generated/dataModel';
import { mutation, query, type MutationCtx } from './_generated/server';
import { checkAmount } from './lib/amounts';
import { requireAccessForPlayer, requireTournamentAccess, requireUser } from './lib/auth';
import { isSquadFull } from './lib/budget';
import { captainInTheWay, countCaptainsAndTeams, whyNoMoreCaptains } from './lib/captains';
import { guardLeadingBid } from './lib/leadingBid';
import { clearLot, insertPlayer, lotOf, refundTeam, returnToPool } from './lib/players';
import { releaseRegistrationForPlayer } from './lib/registrationStore';

/** Players in a tournament (ordered), with resolved image URLs (caller must have access). */
export const listByTournament = query({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const players = await ctx.db
      .query('players')
      .withIndex('by_tournament_and_sortOrder', (q) => q.eq('tournamentId', args.tournamentId))
      .take(1000);
    return await Promise.all(
      players.map(async (p) => ({
        ...p,
        imageUrl: p.imageStorageId ? await ctx.storage.getUrl(p.imageStorageId) : null,
      })),
    );
  },
});

async function requireRoomForCaptain(ctx: MutationCtx, tournamentId: Id<'tournaments'>) {
  const reason = whyNoMoreCaptains(await countCaptainsAndTeams(ctx, tournamentId));
  if (reason) throw new ConvexError(reason);
}

/** Throws if a player is now a captain in a team that already had one. Call it after the change, which that undoes. */
async function requireOnlyCaptain(ctx: MutationCtx, playerId: Id<'players'>) {
  const player = await ctx.db.get('players', playerId);
  const team = player?.status === 'sold' && player.soldToTeamId && (await ctx.db.get('teams', player.soldToTeamId));
  if (!player || !team) return;
  const captain = await captainInTheWay(ctx, player, team._id);
  if (!captain) return;
  throw new ConvexError(
    `${team.name} already have a captain, ${captain.name}. Untick them as captain first, in Squads.`,
  );
}

export const create = mutation({
  args: {
    tournamentId: v.id('tournaments'),
    name: v.string(),
    role: v.optional(v.string()),
    captainMinBid: v.optional(v.number()),
    imageStorageId: v.optional(v.id('_storage')),
    isCaptain: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    checkAmount('openingBid', args.captainMinBid);
    if (args.isCaptain) await requireRoomForCaptain(ctx, args.tournamentId);
    return await insertPlayer(ctx, args.tournamentId, {
      name: args.name,
      role: args.role,
      captainMinBid: args.captainMinBid,
      imageStorageId: args.imageStorageId,
      isCaptain: args.isCaptain ?? false,
    });
  },
});

export const update = mutation({
  args: {
    playerId: v.id('players'),
    name: v.optional(v.string()),
    role: v.optional(v.string()),
    // Null goes back to the tournament's minimum. Leaving it out changes nothing.
    captainMinBid: v.optional(v.union(v.number(), v.null())),
    imageStorageId: v.optional(v.id('_storage')),
    isCaptain: v.optional(v.boolean()),
    // Their team and its price, or null for none. Saved with the rest, so a captain can change teams in one step.
    deal: v.optional(v.union(v.object({ teamId: v.id('teams'), price: v.number() }), v.null())),
  },
  handler: async (ctx, args) => {
    await requireAccessForPlayer(ctx, args.playerId);
    const player = await ctx.db.get('players', args.playerId);
    if (!player) throw new ConvexError('Player not found');
    checkAmount('openingBid', args.captainMinBid, player.captainMinBid);
    if (args.isCaptain && !player.isCaptain) await requireRoomForCaptain(ctx, player.tournamentId);
    const checkLeadingBid = await guardLeadingBid(ctx, player.tournamentId);
    const { playerId, deal, ...patch } = args;
    const fields: Record<string, unknown> = Object.fromEntries(
      Object.entries(patch).filter(([, val]) => val !== undefined),
    );
    // A per-captain minimum bid only applies to captains: explicitly clear it
    // when a player is demoted so no stale captain bid lingers (patch removes a
    // field when set to undefined).
    if (args.isCaptain === false || args.captainMinBid === null) fields.captainMinBid = undefined;
    await ctx.db.patch('players', playerId, fields);
    if (deal) await assignToTeam(ctx, player, deal);
    if (deal === null) await takeOffTeam(ctx, player);
    if (deal || args.isCaptain) await requireOnlyCaptain(ctx, playerId);
    await checkLeadingBid();
    return null;
  },
});

export const remove = mutation({
  args: { playerId: v.id('players') },
  handler: async (ctx, args) => {
    await requireAccessForPlayer(ctx, args.playerId);
    const player = await ctx.db.get('players', args.playerId);
    if (!player) return null;
    const checkLeadingBid = await guardLeadingBid(ctx, player.tournamentId);

    // If this player is the live lot, clear the auction state — otherwise the
    // console strands on a deleted active player and the live screen shows a
    // phantom bid for a lot that no longer exists.
    const lot = await lotOf(ctx, player);
    if (lot) await clearLot(ctx, lot);

    // A sold player's team gets its money and squad place back.
    await refundTeam(ctx, player);

    // Drop this player's bid history so no orphan bids linger.
    for await (const b of ctx.db.query('bids').withIndex('by_player_and_seq', (q) => q.eq('playerId', args.playerId))) {
      await ctx.db.delete('bids', b._id);
    }

    // If they came in through the registration form, free up their spot.
    await releaseRegistrationForPlayer(ctx, args.playerId);

    await ctx.db.delete('players', args.playerId);
    await checkLeadingBid();
    return null;
  },
});

/**
 * Give a player to a team outside the auction: takes the price off its budget
 * and marks them sold. If they are already in a team, that one is paid back
 * first, so this also changes their team or price.
 *
 * Refused while the player is up for bidding, or two teams could pay for them.
 * Once the result is showing, the bidding is over and they can be moved.
 * Also refused for a team with a full squad, unless the player is already in it.
 */
async function assignToTeam(
  ctx: MutationCtx,
  player: Doc<'players'>,
  { teamId, price }: { teamId: Id<'teams'>; price: number },
) {
  // Never at a saved price below zero, which would pay their next team.
  checkAmount('price', price, Math.max(0, player.soldPrice ?? 0));
  if ((await lotOf(ctx, player))?.phase === 'bidding') {
    throw new ConvexError(`${player.name} is up for bidding. Mark them sold or unsold in Auction, then assign them.`);
  }

  // Undo any prior assignment first, refunding the previous team. This also
  // makes re-assigning to the *same* team a no-op net change to its budget.
  await refundTeam(ctx, player);

  // Re-fetch the destination team after the refund (it may be the same team).
  const team = await ctx.db.get('teams', teamId);
  if (!team || team.tournamentId !== player.tournamentId) throw new ConvexError('Team not found');
  const tournament = await ctx.db.get('tournaments', player.tournamentId);
  if (!tournament) throw new ConvexError('Tournament not found');
  // Changing the price of someone already in the team takes no extra place.
  const alreadyInTeam = player.status === 'sold' && player.soldToTeamId === team._id;
  if (!alreadyInTeam && isSquadFull(team, tournament)) {
    throw new ConvexError(
      `${team.name} have no place left in their squad. ` +
        'Move a player out of the team first, or raise the squad size in Settings.',
    );
  }
  if (price > team.remainingBudget) throw new ConvexError('Team cannot afford this assignment');

  await ctx.db.patch('players', player._id, { status: 'sold', soldToTeamId: teamId, soldPrice: price });
  await ctx.db.patch('teams', teamId, {
    remainingBudget: team.remainingBudget - price,
    playersWon: team.playersWon + 1,
  });
}

/** Undo an assignment: pay the team back and return the player to the pool. No-op if they aren't sold. */
async function takeOffTeam(ctx: MutationCtx, player: Doc<'players'>) {
  if (player.status !== 'sold') return;
  await returnToPool(ctx, player);

  // Their sale may still be on screen, where they would now read as unsold.
  const lot = await lotOf(ctx, player);
  if (lot?.phase === 'result') await clearLot(ctx, lot);
}

/** Only pages opened before captains were chosen in steps still call this. */
export const directAssign = mutation({
  args: {
    playerId: v.id('players'),
    teamId: v.id('teams'),
    price: v.number(),
  },
  handler: async (ctx, args) => {
    await requireAccessForPlayer(ctx, args.playerId);
    const player = await ctx.db.get('players', args.playerId);
    if (!player) throw new ConvexError('Player not found');
    const checkLeadingBid = await guardLeadingBid(ctx, player.tournamentId);
    await assignToTeam(ctx, player, args);
    await requireOnlyCaptain(ctx, player._id);
    await checkLeadingBid();
    return null;
  },
});

/** Only pages opened before `update` could take a `deal` still call this. */
export const unassign = mutation({
  args: { playerId: v.id('players') },
  handler: async (ctx, args) => {
    await requireAccessForPlayer(ctx, args.playerId);
    const player = await ctx.db.get('players', args.playerId);
    if (!player) throw new ConvexError('Player not found');
    const checkLeadingBid = await guardLeadingBid(ctx, player.tournamentId);
    await takeOffTeam(ctx, player);
    await checkLeadingBid();
    return null;
  },
});

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireUser(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});
