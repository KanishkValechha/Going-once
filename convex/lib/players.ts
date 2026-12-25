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
