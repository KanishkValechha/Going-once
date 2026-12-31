import type { Id } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';

/** As many as a shared picture has room for, the title sponsor included. */
export const MAX_SPONSORS = 8;
export const SPONSOR_NAME_LENGTH = 40;
/** Convex caps a bytes value at 1MB. The browser shrinks logos to fit. */
export const LOGO_BYTES = 900_000;

/** Every sponsor, in the order they were added. */
export async function sponsorRows(ctx: QueryCtx | MutationCtx, tournamentId: Id<'tournaments'>) {
  return await ctx.db
    .query('sponsors')
    .withIndex('by_tournament', (q) => q.eq('tournamentId', tournamentId))
    .take(MAX_SPONSORS);
}

/** What a screen needs to show the sponsors, with the title sponsor first. */
export async function listSponsors(ctx: QueryCtx, tournamentId: Id<'tournaments'>) {
  const rows = await sponsorRows(ctx, tournamentId);
  const sorted = [...rows.filter((s) => s.isTitle), ...rows.filter((s) => !s.isTitle)];
  return await Promise.all(
    sorted.map(async ({ _id, name, isTitle, logoColor, logoRatio, logoStorageId }) => ({
      _id,
      name,
      isTitle,
      logoColor,
      logoRatio,
      logoUrl: logoStorageId ? await ctx.storage.getUrl(logoStorageId) : null,
    })),
  );
}
