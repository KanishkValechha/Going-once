import { v, type Infer } from 'convex/values';
import type { Id } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';

/** As many as a shared picture has room for. */
export const MAX_SPONSORS = 10;
export const SPONSOR_NAME_LENGTH = 40;
/** Convex caps a bytes value at 1MB. The browser shrinks logos to fit. */
export const LOGO_BYTES = 900_000;

export const sponsorSizeValidator = v.union(v.literal('large'), v.literal('medium'), v.literal('small'));
export type SponsorSize = Infer<typeof sponsorSizeValidator>;
/** In the order they show. */
export const SPONSOR_SIZES: SponsorSize[] = ['large', 'medium', 'small'];

/** Every sponsor in the organizer's order, with the sizes mixed. */
export async function sponsorRows(ctx: QueryCtx | MutationCtx, tournamentId: Id<'tournaments'>) {
  return await ctx.db
    .query('sponsors')
    .withIndex('by_tournament_and_sortOrder', (q) => q.eq('tournamentId', tournamentId))
    .take(MAX_SPONSORS);
}

/** What a screen needs to show the sponsors: the largest first, and in the organizer's order within a size. */
export async function listSponsors(ctx: QueryCtx, tournamentId: Id<'tournaments'>) {
  const rows = await sponsorRows(ctx, tournamentId);
  const sorted = SPONSOR_SIZES.flatMap((size) => rows.filter((s) => s.size === size));
  return await Promise.all(
    sorted.map(async ({ _id, name, size, logoColor, logoStorageId }) => ({
      _id,
      name,
      size,
      logoColor,
      logoUrl: logoStorageId ? await ctx.storage.getUrl(logoStorageId) : null,
    })),
  );
}
