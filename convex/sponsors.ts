import { ConvexError, v } from 'convex/values';
import { internal } from './_generated/api';
import { action, internalMutation, internalQuery, mutation, query } from './_generated/server';
import { requireTournamentAccess } from './lib/auth';
import {
  listSponsors,
  LOGO_BYTES,
  MAX_SPONSORS,
  SPONSOR_NAME_LENGTH,
  sponsorRows,
  sponsorSizeValidator,
} from './lib/sponsors';
import { resolveViewer } from './lib/viewer';

const sponsorFields = {
  tournamentId: v.id('tournaments'),
  /** Left out for a new sponsor. */
  sponsorId: v.optional(v.id('sponsors')),
  name: v.string(),
  size: sponsorSizeValidator,
};

export const list = query({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    return await listSponsors(ctx, args.tournamentId);
  },
});

/** Public, token-gated. A query of its own, so it doesn't run again with every bid or point. */
export const live = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const tournament = await resolveViewer(ctx, args.token);
    return tournament ? await listSponsors(ctx, tournament._id) : [];
  },
});

export const precheck = internalQuery({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    return null;
  },
});

/** The browser turns every logo into a JPEG, so anything else didn't come from our form. */
function requireLogo({ bytes, color }: { bytes: ArrayBuffer; color: string }) {
  const head = new Uint8Array(bytes.slice(0, 3));
  if (head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff || !/^#[0-9a-f]{6}$/.test(color))
    throw new ConvexError("That logo couldn't be read. Try another picture.");
  if (bytes.byteLength > LOGO_BYTES) throw new ConvexError('That logo is too large. Try another picture.');
}

/** Add a sponsor or change one. Without a `logo` it keeps the one it has. */
export const save = action({
  args: { ...sponsorFields, logo: v.optional(v.object({ bytes: v.bytes(), color: v.string() })) },
  handler: async (ctx, { logo, ...sponsor }): Promise<null> => {
    if (logo) requireLogo(logo);
    await ctx.runQuery(internal.sponsors.precheck, { tournamentId: sponsor.tournamentId });
    const logoStorageId = logo && (await ctx.storage.store(new Blob([logo.bytes], { type: 'image/jpeg' })));
    try {
      await ctx.runMutation(internal.sponsors.record, { ...sponsor, logoStorageId, logoColor: logo?.color });
    } catch (error) {
      if (logoStorageId) await ctx.storage.delete(logoStorageId);
      throw error;
    }
    return null;
  },
});

export const record = internalMutation({
  args: { ...sponsorFields, logoStorageId: v.optional(v.id('_storage')), logoColor: v.optional(v.string()) },
  handler: async (ctx, { tournamentId, sponsorId, size, logoStorageId, logoColor, ...args }) => {
    await requireTournamentAccess(ctx, tournamentId);
    const name = args.name.trim().replace(/\s+/g, ' ');
    if (!name) throw new ConvexError('Enter the sponsor’s name.');
    if (name.length > SPONSOR_NAME_LENGTH)
      throw new ConvexError(`Keep the name to ${SPONSOR_NAME_LENGTH} letters or fewer.`);

    const sponsors = await sponsorRows(ctx, tournamentId);
    const current = sponsors.find((s) => s._id === sponsorId);
    if (sponsorId && !current) throw new ConvexError('Somebody removed this sponsor. Close this and add it again.');
    if (!current && sponsors.length >= MAX_SPONSORS)
      throw new ConvexError(`There is room for ${MAX_SPONSORS} sponsors. Remove one first.`);

    if (!current) {
      const sortOrder = (sponsors.at(-1)?.sortOrder ?? 0) + 1;
      await ctx.db.insert('sponsors', { tournamentId, name, size, logoStorageId, logoColor, sortOrder });
      return null;
    }
    await ctx.db.patch('sponsors', current._id, { name, size, ...(logoStorageId && { logoStorageId, logoColor }) });
    if (logoStorageId && current.logoStorageId) await ctx.storage.delete(current.logoStorageId);
    return null;
  },
});

/** Swap a sponsor with the one of the same size before or after it. */
export const move = mutation({
  args: { sponsorId: v.id('sponsors'), direction: v.union(v.literal('up'), v.literal('down')) },
  handler: async (ctx, args) => {
    const sponsor = await ctx.db.get('sponsors', args.sponsorId);
    if (!sponsor) return null;
    await requireTournamentAccess(ctx, sponsor.tournamentId);
    const sameSize = (await sponsorRows(ctx, sponsor.tournamentId)).filter((s) => s.size === sponsor.size);
    const index = sameSize.findIndex((s) => s._id === sponsor._id);
    const neighbour = sameSize[args.direction === 'up' ? index - 1 : index + 1];
    if (!neighbour) return null;
    await ctx.db.patch('sponsors', sponsor._id, { sortOrder: neighbour.sortOrder });
    await ctx.db.patch('sponsors', neighbour._id, { sortOrder: sponsor.sortOrder });
    return null;
  },
});

export const remove = mutation({
  args: { sponsorId: v.id('sponsors') },
  handler: async (ctx, args) => {
    const sponsor = await ctx.db.get('sponsors', args.sponsorId);
    if (!sponsor) return null;
    await requireTournamentAccess(ctx, sponsor.tournamentId);
    await ctx.db.delete('sponsors', sponsor._id);
    if (sponsor.logoStorageId) await ctx.storage.delete(sponsor.logoStorageId);
    return null;
  },
});
