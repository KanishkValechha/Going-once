import { Doc, Id } from '../_generated/dataModel';
import { MutationCtx } from '../_generated/server';

/** Add an unsold player to the end of a tournament's auction queue. */
export async function insertPlayer(
  ctx: MutationCtx,
  tournamentId: Id<'tournaments'>,
  player: Pick<Doc<'players'>, 'name' | 'role' | 'imageStorageId' | 'isCaptain' | 'captainMinBid'>,
): Promise<Id<'players'>> {
  const last = await ctx.db
    .query('players')
    .withIndex('by_tournament_and_sortOrder', (q) => q.eq('tournamentId', tournamentId))
    .order('desc')
    .first();
  return await ctx.db.insert('players', {
    tournamentId,
    name: player.name,
    role: player.role,
    // A per-captain minimum bid only applies to captains.
    captainMinBid: player.isCaptain ? player.captainMinBid : undefined,
    imageStorageId: player.imageStorageId,
    isCaptain: player.isCaptain,
    status: 'available',
    sortOrder: (last?.sortOrder ?? 0) + 1,
  });
}

/** The auction state while this player is on its screens, up for bidding or with their result showing. */
export async function lotOf(ctx: MutationCtx, player: Doc<'players'>): Promise<Doc<'auctionState'> | null> {
  const state = await ctx.db
    .query('auctionState')
    .withIndex('by_tournament', (q) => q.eq('tournamentId', player.tournamentId))
    .unique();
  return state?.activePlayerId === player._id ? state : null;
}

/** Take the player off the auction screens, back to choosing who is next. */
export async function clearLot(ctx: MutationCtx, lot: Doc<'auctionState'>) {
  await ctx.db.patch('auctionState', lot._id, {
    activePlayerId: undefined,
    currentBid: undefined,
    leadingTeamId: undefined,
    bidCount: 0,
    call: undefined,
    phase: 'idle',
  });
}

/** Give a sold player's team its points and roster slot back. No-op if the player isn't sold. */
export async function refundTeam(ctx: MutationCtx, player: Doc<'players'>) {
  if (player.status !== 'sold' || !player.soldToTeamId) return;
  const team = await ctx.db.get('teams', player.soldToTeamId);
  if (!team) return;
  await ctx.db.patch('teams', team._id, {
    remainingBudget: team.remainingBudget + (player.soldPrice ?? 0),
    playersWon: Math.max(0, team.playersWon - 1),
  });
}

/** Put a player back in the pool, for sale again. If they were sold, their team is paid back. */
export async function returnToPool(ctx: MutationCtx, player: Doc<'players'>) {
  await refundTeam(ctx, player);
  await ctx.db.patch('players', player._id, { status: 'available', soldToTeamId: undefined, soldPrice: undefined });
}
