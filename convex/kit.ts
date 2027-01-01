import { ConvexError, v } from 'convex/values';
import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { action, internalMutation, internalQuery, mutation, query, type MutationCtx } from './_generated/server';
import { requireTournamentAccess } from './lib/auth';
import { areLogoDetails, kitOf, logoDetails, logoType, patternValidator } from './lib/kit';
import { LIMITS } from './lib/registration';
import { resolveViewer } from './lib/viewer';

export const get = query({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const tournament = await ctx.db.get('tournaments', args.tournamentId);
    return tournament && (await kitOf(ctx, tournament));
  },
});

/** Public, token-gated. A query of its own, so it doesn't run again with every bid or point. */
export const live = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const tournament = await resolveViewer(ctx, args.token);
    return tournament && (await kitOf(ctx, tournament));
  },
});

export const precheck = internalQuery({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    return null;
  },
});

/** Add a logo, or replace the one that is there. */
export const saveLogo = action({
  args: { tournamentId: v.id('tournaments'), image: v.bytes(), ...logoDetails },
  handler: async (ctx, { tournamentId, image, ...details }): Promise<null> => {
    const type = logoType(image);
    if (!type || !areLogoDetails(details)) throw new ConvexError('That logo couldn’t be read. Try another picture.');
    if (image.byteLength > LIMITS.imageBytes) throw new ConvexError('That logo is too large. Try another picture.');
    // Before anything is stored, so nobody can fill the storage of a tournament that isn't theirs.
    await ctx.runQuery(internal.kit.precheck, { tournamentId });
    const storageId = await ctx.storage.store(new Blob([image], { type }));
    try {
      await ctx.runMutation(internal.kit.recordLogo, { tournamentId, logo: { storageId, ...details } });
    } catch (error) {
      await ctx.storage.delete(storageId);
      throw error;
    }
    return null;
  },
});

export const recordLogo = internalMutation({
  args: { tournamentId: v.id('tournaments'), logo: v.object({ storageId: v.id('_storage'), ...logoDetails }) },
  handler: async (ctx, { tournamentId, logo }) => {
    await replaceLogo(ctx, tournamentId, logo);
    return null;
  },
});

export const removeLogo = mutation({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await replaceLogo(ctx, args.tournamentId, undefined);
    return null;
  },
});

/** Nothing else shows the old picture, so it goes too. */
async function replaceLogo(
  ctx: MutationCtx,
  tournamentId: Id<'tournaments'>,
  logo: { storageId: Id<'_storage'>; ratio: number; color?: string; trim?: string } | undefined,
) {
  await requireTournamentAccess(ctx, tournamentId);
  const tournament = await ctx.db.get('tournaments', tournamentId);
  if (!tournament) throw new ConvexError('Tournament not found');
  await ctx.db.patch('tournaments', tournamentId, { logo });
  if (tournament.logo) await ctx.storage.delete(tournament.logo.storageId);
}

export const choosePattern = mutation({
  args: { tournamentId: v.id('tournaments'), pattern: patternValidator },
  handler: async (ctx, { tournamentId, pattern }) => {
    await requireTournamentAccess(ctx, tournamentId);
    await ctx.db.patch('tournaments', tournamentId, { pattern });
    return null;
  },
});
