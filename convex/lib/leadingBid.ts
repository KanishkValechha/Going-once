import { ConvexError } from 'convex/values';
import { Doc, Id } from '../_generated/dataModel';
import { MutationCtx } from '../_generated/server';
import { canTeamAfford, isSquadFull } from './budget';
import { captainInTheWay } from './captains';

/** What a change did to the leading team so that Sold would refuse its bid, or null if Sold would accept it. */
async function whyRefused(
  ctx: MutationCtx,
  team: Doc<'teams'>,
  tournament: Doc<'tournaments'>,
  player: Doc<'players'>,
  amount: number,
) {
  if (isSquadFull(team, tournament)) return 'This change would leave no place for the player in their squad.';
  if (!canTeamAfford(team, tournament, amount)) {
    return 'After this change they couldn’t pay that and still fill their squad.';
  }
  if (await captainInTheWay(ctx, player, team._id)) return 'This change would leave them with two captains.';
  return null;
}

/** The bid that is winning the current lot, and why Sold would refuse it, if it would. */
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
    refused: await whyRefused(ctx, team, tournament, player, state.currentBid),
  };
}

/**
 * Keeps a change to budgets, squads, captains or the minimum bid from leaving the
 * leading team with a bid that Sold would refuse. Call this before making the
 * change, and the function it returns afterwards: that one throws, which undoes
 * the change.
 *
 * A bid that was already refused before the change is let through, so nobody is
 * stopped from renaming the team or giving it more to spend.
 */
export async function guardLeadingBid(ctx: MutationCtx, tournamentId: Id<'tournaments'>) {
  const before = await leadingBid(ctx, tournamentId);
  return async () => {
    if (!before || before.refused) return;
    const after = await leadingBid(ctx, tournamentId);
    if (!after?.refused) return;
    throw new ConvexError(
      `${before.team.name} lead the bidding for ${before.player.name} at ${before.amount.toLocaleString('en-US')}. ` +
        `${after.refused} First undo the bid in Auction, or mark the player sold or unsold.`,
    );
  };
}
