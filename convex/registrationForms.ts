import { v } from 'convex/values';
import { mutation, query, MutationCtx } from './_generated/server';
import { Id } from './_generated/dataModel';
import { requireTournamentAccess } from './lib/auth';
import { cleanConfig, DEFAULT_CONFIG, fail, formConfigValidator, isFull } from './lib/registration';
import { getFormByTournament } from './lib/registrationStore';
import { listSponsors } from './lib/sponsors';

function newFormToken(): string {
  return `rf_${crypto.randomUUID().replace(/-/g, '')}`;
}

async function requireForm(ctx: MutationCtx, tournamentId: Id<'tournaments'>) {
  return (await getFormByTournament(ctx, tournamentId)) ?? fail('Set up the registration form first.');
}

/** The tournament's registration form for its organizers, or null if it isn't set up yet. */
export const get = query({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    return await getFormByTournament(ctx, args.tournamentId);
  },
});

/**
 * Create the form with default questions. It starts closed so the organizer can edit it first, unless they want to `open`
 * it straight away. A form that is already there stays as it is, and a finished tournament gets a closed one.
 */
export const create = mutation({
  args: { tournamentId: v.id('tournaments'), open: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const existing = await getFormByTournament(ctx, args.tournamentId);
    if (existing) return existing._id;
    const tournament = await ctx.db.get('tournaments', args.tournamentId);
    return await ctx.db.insert('registrationForms', {
      tournamentId: args.tournamentId,
      token: newFormToken(),
      isOpen: args.open === true && tournament?.status !== 'completed',
      ...DEFAULT_CONFIG,
      pendingCount: 0,
      approvedCount: 0,
    });
  },
});

/**
 * Replace the form's settings. Fields left out are cleared. `replaces` is the
 * revision the organizer was looking at, so a save can't undo one they never
 * saw. Returns the new revision.
 */
export const save = mutation({
  args: { tournamentId: v.id('tournaments'), config: formConfigValidator, replaces: v.number() },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const form = await requireForm(ctx, args.tournamentId);
    const current = form.revision ?? 0;
    if (args.replaces !== current) fail('Someone else just saved this form. Save again to replace their changes.');
    const revision = current + 1;
    await ctx.db.patch('registrationForms', form._id, { ...cleanConfig(args.config), revision });
    return revision;
  },
});

export const setOpen = mutation({
  args: { tournamentId: v.id('tournaments'), isOpen: v.boolean() },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const form = await requireForm(ctx, args.tournamentId);
    await ctx.db.patch('registrationForms', form._id, { isOpen: args.isOpen });
    return null;
  },
});

/** Replace the share link. The old one stops working immediately. */
export const regenerateToken = mutation({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const form = await requireForm(ctx, args.tournamentId);
    await ctx.db.patch('registrationForms', form._id, { token: newFormToken() });
    return null;
  },
});

/**
 * Public, token-gated: everything the sign-up page needs and nothing about who
 * has signed up. The page checks `closesAt` itself, since queries don't re-run
 * as time passes. `registrations.submit` enforces it either way.
 */
export const publicForm = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const form = await ctx.db
      .query('registrationForms')
      .withIndex('by_token', (q) => q.eq('token', args.token))
      .unique();
    const tournament = form && (await ctx.db.get('tournaments', form.tournamentId));
    if (!form || !tournament) return null;
    return {
      tournamentName: tournament.name,
      sport: tournament.sport,
      isOpen: form.isOpen && tournament.status !== 'completed',
      isFull: isFull(form),
      closesAt: form.closesAt,
      description: form.description,
      feeAmount: form.feeAmount,
      upiId: form.upiId,
      payeeName: form.payeeName,
      utrMode: form.utrMode,
      screenshotMode: form.screenshotMode,
      photoMode: form.photoMode,
      roleField: form.roleField,
      customFields: form.customFields,
      sponsors: await listSponsors(ctx, tournament._id),
    };
  },
});
