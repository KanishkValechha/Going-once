import { ConvexError } from 'convex/values';
import { Id } from '../_generated/dataModel';
import { MutationCtx } from '../_generated/server';
import { canTeamAfford, isSquadFull } from './budget';

/** The bid that is winning the current lot, and whether Sold would accept it. */
async function leadingBid(ctx: MutationCtx, tournamentId: Id<'tournaments'>) {
  const state = await ctx.db
    .query('auctionState')
    .withIndex('by_tournament', (q) => q.eq('tournamentId', tournamentId))
    .unique();
  if (!state?.activePlayerId || !state.leadingTeamId || state.currentBid === undefined) return null;
  const player = await ctx.db.get('players', state.activePlayerId);
  const team = await ctx.db.get('teams', state.leadingTeamId);
  const tournament = await ctx.db.get('tournaments', tournamentId);
  if (!player || !team || !tournament) return null;
  return {
    player,
    team,
    amount: state.currentBid,
    payable: canTeamAfford(team, tournament, state.currentBid),
    squadFull: isSquadFull(team, tournament),
  };
}

/**
 * Keeps a change to budgets, squads or the minimum bid from leaving the leading
 * team unable to pay, because Sold would then refuse its bid. Call this before
 * making the change, and the function it returns afterwards: that one throws,
 * which undoes the change.
 *
 * A team that couldn't pay before the change is let through, so nobody is
 * stopped from renaming it or giving it more to spend.
 */
export async function guardLeadingBid(ctx: MutationCtx, tournamentId: Id<'tournaments'>) {
  const before = await leadingBid(ctx, tournamentId);
  return async () => {
    if (!before?.payable) return;
    const after = await leadingBid(ctx, tournamentId);
    if (!after || after.payable) return;
    throw new ConvexError(
      `${before.team.name} lead the bidding for ${before.player.name} at ${before.amount.toLocaleString('en-US')}. ` +
        (after.squadFull
          ? 'This change would leave no place for the player in their squad. '
          : 'After this change they couldn’t pay that and still fill their squad. ') +
        'First undo the bid in Auction, or mark the player sold or unsold.',
    );
  };
}
