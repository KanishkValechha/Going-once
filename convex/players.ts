import { ConvexError, v } from 'convex/values';
import type { Doc, Id } from './_generated/dataModel';
import { mutation, query, type MutationCtx } from './_generated/server';
import { requireAccessForPlayer, requireTournamentAccess, requireUser } from './lib/auth';
import { isSquadFull } from './lib/budget';
import { captainInTheWay, countCaptainsAndTeams, whyNoMoreCaptains } from './lib/captains';
import { guardLeadingBid } from './lib/leadingBid';
import { clearLot, insertPlayer, lotOf, refundTeam } from './lib/players';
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

/** Throws if this player can't join the team because both they and somebody in it are captains. */
async function requireNoOtherCaptain(ctx: MutationCtx, player: Doc<'players'>, team: Doc<'teams'>) {
  const captain = await captainInTheWay(ctx, player, team._id);
  if (captain)
    throw new ConvexError(
      `${team.name} already have a captain, ${captain.name}. Untick them first, in Squads under Captains.`,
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
    captainMinBid: v.optional(v.number()),
    imageStorageId: v.optional(v.id('_storage')),
    isCaptain: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requireAccessForPlayer(ctx, args.playerId);
    const player = await ctx.db.get('players', args.playerId);
    if (!player) throw new ConvexError('Player not found');
    if (args.isCaptain && !player.isCaptain) {
      await requireRoomForCaptain(ctx, player.tournamentId);
      const team = player.status === 'sold' && player.soldToTeamId && (await ctx.db.get('teams', player.soldToTeamId));
      if (team) await requireNoOtherCaptain(ctx, { ...player, isCaptain: true }, team);
    }
    const checkLeadingBid = await guardLeadingBid(ctx, player.tournamentId);
    const { playerId, ...patch } = args;
    const fields: Record<string, unknown> = Object.fromEntries(
      Object.entries(patch).filter(([, val]) => val !== undefined),
    );
    // A per-captain minimum bid only applies to captains: explicitly clear it
    // when a player is demoted so no stale captain bid lingers (patch removes a
    // field when set to undefined).
    if (args.isCaptain === false) fields.captainMinBid = undefined;
    await ctx.db.patch('players', playerId, fields);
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
 * Directly assign a player to a team outside the live auction (e.g. set a
 * captain for free or a fixed price). Deducts budget atomically and marks the
 * player sold.
 *
 * If the player is already assigned, the prior assignment is undone first
 * (refunding the previous team) so this doubles as a quick re-assign — change
 * the team and/or price and save again.
 *
 * Refused while the player is up for bidding, or two teams could pay for them.
 * Once the result is showing, the bidding is over and they can be moved.
 * Also refused for a team with a full squad, unless the player is already in it,
 * and for a captain if the team has another one.
 */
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
    if (!Number.isFinite(args.price) || args.price < 0) throw new ConvexError('Enter a price of 0 or more');
    if ((await lotOf(ctx, player))?.phase === 'bidding') {
      throw new ConvexError(`${player.name} is up for bidding. Mark them sold or unsold in Auction, then assign them.`);
    }
    const checkLeadingBid = await guardLeadingBid(ctx, player.tournamentId);

    // Undo any prior assignment first, refunding the previous team. This also
    // makes re-assigning to the *same* team a no-op net change to its budget.
    await refundTeam(ctx, player);

    // Re-fetch the destination team after the refund (it may be the same team).
    const team = await ctx.db.get('teams', args.teamId);
    if (!team || team.tournamentId !== player.tournamentId) throw new ConvexError('Team not found');
    const tournament = await ctx.db.get('tournaments', player.tournamentId);
    if (!tournament) throw new ConvexError('Tournament not found');
    // Changing the price of someone already in the team takes no extra place.
    if (player.soldToTeamId !== team._id && isSquadFull(team, tournament)) {
      throw new ConvexError(
        `${team.name} have no place left in their squad. ` +
          'Move a player out of the team first, or raise the squad size in Settings.',
      );
    }
    await requireNoOtherCaptain(ctx, player, team);
    if (args.price > team.remainingBudget) throw new ConvexError('Team cannot afford this assignment');

    await ctx.db.patch('players', args.playerId, {
      status: 'sold',
      soldToTeamId: args.teamId,
      soldPrice: args.price,
    });
    await ctx.db.patch('teams', args.teamId, {
      remainingBudget: team.remainingBudget - args.price,
      playersWon: team.playersWon + 1,
    });
    await checkLeadingBid();
    return null;
  },
});

/**
 * Undo a direct assignment: refund the team, return the player to `available`,
 * and clear its sale fields. No-op if the player isn't currently sold.
 */
export const unassign = mutation({
  args: { playerId: v.id('players') },
  handler: async (ctx, args) => {
    await requireAccessForPlayer(ctx, args.playerId);
    const player = await ctx.db.get('players', args.playerId);
    if (!player) throw new ConvexError('Player not found');
    if (player.status !== 'sold') return null;
    const checkLeadingBid = await guardLeadingBid(ctx, player.tournamentId);

    await refundTeam(ctx, player);

    await ctx.db.patch('players', args.playerId, {
      status: 'available',
      soldToTeamId: undefined,
      soldPrice: undefined,
    });

    // Their sale may still be on screen, where they would now read as unsold.
    const lot = await lotOf(ctx, player);
    if (lot?.phase === 'result') await clearLot(ctx, lot);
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
