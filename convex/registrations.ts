import { paginationOptsValidator } from 'convex/server';
import { v } from 'convex/values';
import { action, internalMutation, internalQuery, mutation, query, MutationCtx, QueryCtx } from './_generated/server';
import { internal } from './_generated/api';
import { Doc, Id } from './_generated/dataModel';
import { requireTournamentAccess } from './lib/auth';
import { insertPlayer } from './lib/players';
import { answerInputValidator, cleanSubmission, fail, LIMITS } from './lib/registration';
import { moveCount } from './lib/registrationStore';

// The form is public, so cap how fast and how far a script could fill it.
const MAX_PER_MINUTE = 30;
const MAX_PENDING = 1000;

const submissionFields = {
  token: v.string(),
  name: v.string(),
  phone: v.string(),
  role: v.optional(v.string()),
  utr: v.optional(v.string()),
  answers: v.array(answerInputValidator),
};
const checkedFields = { ...submissionFields, hasPhoto: v.boolean(), hasScreenshot: v.boolean() };
const checkedValidator = v.object(checkedFields);

/** Fail if a UTR already belongs to another live sign-up. Rejected ones don't count, so people can retry. */
async function requireUnusedUtr(
  ctx: QueryCtx | MutationCtx,
  tournamentId: Id<'tournaments'>,
  utr: string,
  message: string,
) {
  for await (const other of ctx.db
    .query('registrations')
    .withIndex('by_tournament_and_utr', (q) => q.eq('tournamentId', tournamentId).eq('utr', utr))) {
    if (other.status !== 'rejected') fail(message);
  }
}

/** Fail if this person already has another live sign-up. Rejected ones don't count, so people can retry. */
async function requireNewPerson(
  ctx: QueryCtx | MutationCtx,
  tournamentId: Id<'tournaments'>,
  person: { name: string; phone: string },
  message: string,
) {
  // Phone alone isn't enough: a parent may register two children from one number.
  for await (const other of ctx.db
    .query('registrations')
    .withIndex('by_tournament_and_phone', (q) => q.eq('tournamentId', tournamentId).eq('phone', person.phone))) {
    if (other.status !== 'rejected' && other.name.toLowerCase() === person.name.toLowerCase()) fail(message);
  }
}

/** Every rule a public submission must pass. Returns the form and the cleaned values to store. */
async function checkSubmission(ctx: QueryCtx | MutationCtx, args: typeof checkedValidator.type) {
  const form = await ctx.db
    .query('registrationForms')
    .withIndex('by_token', (q) => q.eq('token', args.token))
    .unique();
  if (!form) fail('This registration link is no longer valid. Ask the organizer for a new one.');

  // Someone may have paid before the form closed on them, so point them to the organizer.
  const paidHint = form.feeAmount !== undefined ? ' If you have already paid, contact the organizer.' : '';
  const tournament = await ctx.db.get('tournaments', form.tournamentId);
  if (!form.isOpen || !tournament || tournament.status === 'completed') fail(`Registration is closed.${paidHint}`);
  if (form.closesAt !== undefined && Date.now() > form.closesAt) fail(`Registration has closed.${paidHint}`);
  if (form.maxPlayers !== undefined && form.pendingCount + form.approvedCount >= form.maxPlayers) {
    fail(`All spots are taken.${paidHint}`);
  }

  const clean = cleanSubmission(form, args);

  await requireNewPerson(ctx, form.tournamentId, clean, `${clean.name} is already registered with this phone number.`);
  if (clean.utr) {
    await requireUnusedUtr(
      ctx,
      form.tournamentId,
      clean.utr,
      'This UTR number has already been used. Check that you copied the right one.',
    );
  }

  const recent = await ctx.db
    .query('registrations')
    .withIndex('by_tournament', (q) => q.eq('tournamentId', form.tournamentId).gt('_creationTime', Date.now() - 60_000))
    .take(MAX_PER_MINUTE);
  if (form.pendingCount >= MAX_PENDING) fail(`This form can't take more registrations right now.${paidHint}`);
  if (recent.length >= MAX_PER_MINUTE) {
    fail('Too many people are registering right now. Wait a minute and submit again.');
  }

  return { form, clean };
}

/** Runs the checks before any image is stored, so rejected submissions leave no files behind. */
export const precheck = internalQuery({
  args: checkedFields,
  handler: async (ctx, args) => {
    await checkSubmission(ctx, args);
    return null;
  },
});

/** Re-checks everything in one transaction, then saves the sign-up as pending. */
export const record = internalMutation({
  args: {
    submission: checkedValidator,
    photoStorageId: v.optional(v.id('_storage')),
    screenshotStorageId: v.optional(v.id('_storage')),
  },
  handler: async (ctx, args) => {
    const { form, clean } = await checkSubmission(ctx, args.submission);
    await ctx.db.insert('registrations', {
      tournamentId: form.tournamentId,
      status: 'pending',
      ...clean,
      photoStorageId: args.photoStorageId,
      screenshotStorageId: args.screenshotStorageId,
    });
    await moveCount(ctx, form.tournamentId, null, 'pending');
    return null;
  },
});

/** The browser re-encodes every image as JPEG, so anything else didn't come from our form. */
function requireJpeg(bytes: ArrayBuffer) {
  const head = new Uint8Array(bytes.slice(0, 3));
  if (head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff) fail("That image couldn't be read. Try another one.");
  if (bytes.byteLength > LIMITS.imageBytes) fail('That image is too large. Try another one.');
}

/**
 * Public: submit the sign-up form. The images come through here instead of a
 * public upload URL, so nobody can use the form link as free file storage.
 */
export const submit = action({
  args: { ...submissionFields, photo: v.optional(v.bytes()), screenshot: v.optional(v.bytes()) },
  handler: async (ctx, { photo, screenshot, ...fields }): Promise<null> => {
    if (photo) requireJpeg(photo);
    if (screenshot) requireJpeg(screenshot);
    const submission = { ...fields, hasPhoto: !!photo, hasScreenshot: !!screenshot };
    await ctx.runQuery(internal.registrations.precheck, submission);

    const stored: Id<'_storage'>[] = [];
    const store = async (bytes: ArrayBuffer | undefined) => {
      if (!bytes) return undefined;
      const id = await ctx.storage.store(new Blob([bytes], { type: 'image/jpeg' }));
      stored.push(id);
      return id;
    };
    try {
      const photoStorageId = await store(photo);
      const screenshotStorageId = await store(screenshot);
      await ctx.runMutation(internal.registrations.record, { submission, photoStorageId, screenshotStorageId });
    } catch (error) {
      await Promise.all(stored.map((id) => ctx.storage.delete(id)));
      throw error;
    }
    return null;
  },
});

// ---------------------------------------------------------------------------
// Organizer review
// ---------------------------------------------------------------------------

/** One page of sign-ups in a given state: oldest first while waiting, newest first once decided. */
export const list = query({
  args: {
    tournamentId: v.id('tournaments'),
    status: v.union(v.literal('pending'), v.literal('approved'), v.literal('rejected')),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const result = await ctx.db
      .query('registrations')
      .withIndex('by_tournament_and_status', (q) => q.eq('tournamentId', args.tournamentId).eq('status', args.status))
      .order(args.status === 'pending' ? 'asc' : 'desc')
      .paginate(args.paginationOpts);
    const urlOf = async (id?: Id<'_storage'>) => (id ? await ctx.storage.getUrl(id) : null);
    return {
      ...result,
      page: await Promise.all(
        result.page.map(async (r) => ({
          ...r,
          photoUrl: await urlOf(r.photoStorageId),
          screenshotUrl: await urlOf(r.screenshotStorageId),
        })),
      ),
    };
  },
});

async function requireRegistration(ctx: MutationCtx, id: Id<'registrations'>) {
  const registration = await ctx.db.get('registrations', id);
  if (!registration) fail('That registration no longer exists.');
  const user = await requireTournamentAccess(ctx, registration.tournamentId);
  return { registration, user };
}

async function review(
  ctx: MutationCtx,
  registration: Doc<'registrations'>,
  user: Doc<'users'>,
  status: 'approved' | 'rejected',
  playerId?: Id<'players'>,
) {
  await ctx.db.patch('registrations', registration._id, {
    status,
    playerId,
    reviewedBy: user._id,
    reviewedAt: Date.now(),
  });
  await moveCount(ctx, registration.tournamentId, registration.status, status);
}

/**
 * Add the person to the auction pool. Rejected sign-ups can be approved too,
 * and organizers may go over the player limit, which only applies to the form.
 */
export const approve = mutation({
  args: { registrationId: v.id('registrations') },
  handler: async (ctx, args) => {
    const { registration, user } = await requireRegistration(ctx, args.registrationId);
    // Two organizers may click at once. The second click must not add a second player.
    if (registration.status === 'approved') return null;
    // They may have signed up again since being rejected.
    if (registration.status === 'rejected') {
      await requireNewPerson(
        ctx,
        registration.tournamentId,
        registration,
        `${registration.name} has signed up again since. Use that sign-up instead.`,
      );
      if (registration.utr) {
        await requireUnusedUtr(
          ctx,
          registration.tournamentId,
          registration.utr,
          'Another registration is now using this UTR number. Reject that one first.',
        );
      }
    }
    const playerId = await insertPlayer(ctx, registration.tournamentId, {
      name: registration.name,
      role: registration.role,
      imageStorageId: registration.photoStorageId,
      isCaptain: false,
    });
    await review(ctx, registration, user, 'approved', playerId);
    return null;
  },
});

export const reject = mutation({
  args: { registrationId: v.id('registrations') },
  handler: async (ctx, args) => {
    const { registration, user } = await requireRegistration(ctx, args.registrationId);
    if (registration.status === 'rejected') return null;
    if (registration.status === 'approved') fail('This person is already a player. Remove them in the Players tab.');
    await review(ctx, registration, user, 'rejected');
    return null;
  },
});

/** Permanently delete a rejected sign-up along with its photo and payment screenshot. */
export const remove = mutation({
  args: { registrationId: v.id('registrations') },
  handler: async (ctx, args) => {
    const { registration } = await requireRegistration(ctx, args.registrationId);
    if (registration.status !== 'rejected') fail('Reject this registration before deleting it.');
    if (registration.photoStorageId) await ctx.storage.delete(registration.photoStorageId);
    if (registration.screenshotStorageId) await ctx.storage.delete(registration.screenshotStorageId);
    await ctx.db.delete('registrations', registration._id);
    return null;
  },
});
