import { ConvexError, v } from 'convex/values';
import { guardLeadingBid } from './lib/leadingBid';
import { mutation, query } from './_generated/server';
import { getState } from './auction';
import { requireAccessForTeam, requireTournamentAccess, requireUser } from './lib/auth';
import { countCaptainsAndTeams } from './lib/captains';
import { clearLot } from './lib/players';
import { whyTeamStays } from './lib/teams';

/** Teams in a tournament, with resolved logo URLs (caller must have access). */
export const listByTournament = query({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const teams = await ctx.db
      .query('teams')
      .withIndex('by_tournament', (q) => q.eq('tournamentId', args.tournamentId))
      .take(100);
    return await Promise.all(
      teams.map(async (t) => ({
        ...t,
        logoUrl: t.logoStorageId ? await ctx.storage.getUrl(t.logoStorageId) : null,
      })),
    );
  },
});

export const create = mutation({
  args: {
    tournamentId: v.id('tournaments'),
    name: v.string(),
    logoStorageId: v.optional(v.id('_storage')),
    budget: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const tournament = await ctx.db.get('tournaments', args.tournamentId);
    if (!tournament) throw new ConvexError('Tournament not found');
    return await ctx.db.insert('teams', {
      tournamentId: args.tournamentId,
      name: args.name,
      logoStorageId: args.logoStorageId,
      remainingBudget: args.budget ?? tournament.defaultBudget,
      playersWon: 0,
    });
  },
});

export const update = mutation({
  args: {
    teamId: v.id('teams'),
    name: v.optional(v.string()),
    logoStorageId: v.optional(v.id('_storage')),
    remainingBudget: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAccessForTeam(ctx, args.teamId);
    const team = await ctx.db.get('teams', args.teamId);
    if (!team) throw new ConvexError('Team not found');
    const { teamId, ...patch } = args;
    const fields = Object.fromEntries(Object.entries(patch).filter(([, val]) => val !== undefined));
    const checkLeadingBid = await guardLeadingBid(ctx, team.tournamentId);
    await ctx.db.patch('teams', teamId, fields);
    await checkLeadingBid();
    return null;
  },
});

export const remove = mutation({
  args: { teamId: v.id('teams') },
  handler: async (ctx, args) => {
    await requireAccessForTeam(ctx, args.teamId);
    const team = await ctx.db.get('teams', args.teamId);
    if (!team) return null;

    // A team that is winning the current lot can't vanish from under it.
    const state = await getState(ctx, team.tournamentId);
    if (state?.leadingTeamId === args.teamId) {
      throw new ConvexError('This team is leading the current bid. Finish that player first.');
    }

    // Its matches would be left with nobody on one side.
    const matches = await ctx.db
      .query('matches')
      .withIndex('by_tournament', (q) => q.eq('tournamentId', team.tournamentId))
      .take(2000);
    const reason = whyTeamStays(team, matches);
    if (reason) throw new ConvexError(reason);

    const { captains, teams } = await countCaptainsAndTeams(ctx, team.tournamentId);
    if (captains > teams - 1) {
      throw new ConvexError(
        `Without ${team.name} there would be more captains than teams. First untick one in Squads, under Captains.`,
      );
    }

    // Everyone it bought goes back to the pool.
    const sold = await ctx.db
      .query('players')
      .withIndex('by_tournament_and_status', (q) => q.eq('tournamentId', team.tournamentId).eq('status', 'sold'))
      .take(1000);
    for (const p of sold) {
      if (p.soldToTeamId !== args.teamId) continue;
      await ctx.db.patch('players', p._id, {
        status: 'available',
        soldToTeamId: undefined,
        soldPrice: undefined,
      });
      // Their sale may still be on screen, where they would now read as unsold.
      if (state?.phase === 'result' && state.activePlayerId === p._id) await clearLot(ctx, state);
    }

    await ctx.db.delete('teams', args.teamId);
    return null;
  },
});

/** Upload URL for a team logo (portal users only). Client POSTs the file, gets a storageId. */
export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireUser(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});
