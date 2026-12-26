import { paginationOptsValidator } from 'convex/server';
import { ObjectType, v } from 'convex/values';
import { action, internalMutation, internalQuery, mutation, query, MutationCtx, QueryCtx } from './_generated/server';
import { internal } from './_generated/api';
import { Doc, Id } from './_generated/dataModel';
import { requireTournamentAccess } from './lib/auth';
import { insertPlayer } from './lib/players';
import {
  answerInputValidator,
  cleanSubmission,
  fail,
  imagesAsked,
  isFull,
  LIMITS,
  type FieldKey,
} from './lib/registration';
import { moveCount } from './lib/registrationStore';

// The form is public, so cap how fast a script could fill it.
const MAX_PER_MINUTE = 30;

const submissionFields = {
  token: v.string(),
  submissionId: v.string(),
  name: v.string(),
  phone: v.string(),
  role: v.optional(v.string()),
  utr: v.optional(v.string()),
  answers: v.array(answerInputValidator),
};
const checkedFields = { ...submissionFields, hasPhoto: v.boolean(), hasScreenshot: v.boolean() };

/** Fail if a UTR already belongs to another live sign-up. Rejected ones don't count, so people can retry. */
async function requireUnusedUtr(
  ctx: QueryCtx | MutationCtx,
  tournamentId: Id<'tournaments'>,
  utr: string,
  message: string,
  field?: FieldKey,
) {
  for await (const other of ctx.db
    .query('registrations')
    .withIndex('by_tournament_and_utr', (q) => q.eq('tournamentId', tournamentId).eq('utr', utr))) {
    if (other.status !== 'rejected') fail(message, field);
  }
}

/** Fail if this person already has another live sign-up. Rejected ones don't count, so people can retry. */
async function requireNewPerson(
  ctx: QueryCtx | MutationCtx,
  tournamentId: Id<'tournaments'>,
  person: { name: string; phone: string },
  message: string,
  field?: FieldKey,
) {
  // Phone alone isn't enough: a parent may register two children from one number.
  for await (const other of ctx.db
    .query('registrations')
    .withIndex('by_tournament_and_phone', (q) => q.eq('tournamentId', tournamentId).eq('phone', person.phone))) {
    if (other.status !== 'rejected' && other.name.toLowerCase() === person.name.toLowerCase()) fail(message, field);
  }
}

async function getFormByToken(ctx: QueryCtx | MutationCtx, token: string) {
  return await ctx.db
    .query('registrationForms')
    .withIndex('by_token', (q) => q.eq('token', token))
    .unique();
}

/**
 * The sign-up an earlier try already saved, if its reply got lost on the way.
 * It stands as it is, whatever the form asks for now or the organizer decided.
 */
async function findReceived(ctx: QueryCtx | MutationCtx, tournamentId: Id<'tournaments'>, submissionId: string) {
  return await ctx.db
    .query('registrations')
    .withIndex('by_tournament_and_submissionId', (q) =>
      q.eq('tournamentId', tournamentId).eq('submissionId', submissionId),
    )
    .unique();
}

/** Every rule a public submission must pass. Returns the cleaned values to store. */
async function checkSubmission(
  ctx: QueryCtx | MutationCtx,
  form: Doc<'registrationForms'>,
  args: ObjectType<typeof checkedFields>,
) {
  // Someone may have paid before the form closed on them, so point them to the organizer.
  const paidHint = form.feeAmount !== undefined ? ' If you have already paid, contact the organizer.' : '';
  const tournament = await ctx.db.get('tournaments', form.tournamentId);
  if (!form.isOpen || !tournament || tournament.status === 'completed') fail(`Registration is closed.${paidHint}`);
  if (form.closesAt !== undefined && Date.now() > form.closesAt) fail(`Registration has closed.${paidHint}`);
  if (isFull(form)) fail(`All spots are taken.${paidHint}`);
  if (!args.submissionId || args.submissionId.length > 64) fail('Reload the page and try again.');

  const clean = cleanSubmission(form, args);

  await requireNewPerson(
    ctx,
    form.tournamentId,
    clean,
    `${clean.name} is already registered with this phone number.`,
    'phone',
  );
  if (clean.utr) {
    await requireUnusedUtr(
      ctx,
      form.tournamentId,
      clean.utr,
      'This UTR number has already been used. Check that you copied the right one.',
      'utr',
    );
  }

  const recent = await ctx.db
    .query('registrations')
    .withIndex('by_tournament', (q) => q.eq('tournamentId', form.tournamentId).gt('_creationTime', Date.now() - 60_000))
    .take(MAX_PER_MINUTE);
  if (recent.length >= MAX_PER_MINUTE) {
    fail('Too many people are registering right now. Wait a minute and submit again.');
  }

  return clean;
}

const DEAD_LINK = 'This registration link is no longer valid. Ask the organizer for a new one.';

/**
 * Runs the checks before any image is stored, so rejected submissions leave no
 * files behind. Returns which images the form asks for, or the name an earlier
 * try was saved under.
 */
export const precheck = internalQuery({
  args: checkedFields,
  handler: async (ctx, args) => {
    const form = (await getFormByToken(ctx, args.token)) ?? fail(DEAD_LINK);
    const received = await findReceived(ctx, form.tournamentId, args.submissionId);
    if (received) return { receivedAs: received.name };
    await checkSubmission(ctx, form, args);
    return { receivedAs: null, asked: imagesAsked(form) };
  },
});

/** Re-checks everything in one transaction, then saves the sign-up as pending. Returns the name it is saved under. */
export const record = internalMutation({
  args: {
    submission: v.object(submissionFields),
    photoStorageId: v.optional(v.id('_storage')),
    screenshotStorageId: v.optional(v.id('_storage')),
  },
  handler: async (ctx, { submission, photoStorageId, screenshotStorageId }) => {
    const form = (await getFormByToken(ctx, submission.token)) ?? fail(DEAD_LINK);
    const received = await findReceived(ctx, form.tournamentId, submission.submissionId);
    if (received) {
      if (photoStorageId) await ctx.storage.delete(photoStorageId);
      if (screenshotStorageId) await ctx.storage.delete(screenshotStorageId);
      return received.name;
    }
    // The organizer may have changed which images the form asks for since the
    // precheck, so go by the files that were stored, not by what was sent.
    const asked = imagesAsked(form);
    if (photoStorageId && !asked.photo) {
      await ctx.storage.delete(photoStorageId);
      photoStorageId = undefined;
    }
    if (screenshotStorageId && !asked.screenshot) {
      await ctx.storage.delete(screenshotStorageId);
      screenshotStorageId = undefined;
    }
    const clean = await checkSubmission(ctx, form, {
      ...submission,
      hasPhoto: photoStorageId !== undefined,
      hasScreenshot: screenshotStorageId !== undefined,
    });
    await ctx.db.insert('registrations', {
      tournamentId: form.tournamentId,
      submissionId: submission.submissionId,
      status: 'pending',
      ...clean,
      photoStorageId,
      screenshotStorageId,
    });
    await moveCount(ctx, form.tournamentId, null, 'pending');
    return clean.name;
  },
});

/**
 * Public: the name a submission was saved under, or null if it never arrived.
 * Lets a page that lost its reply find out. Only the browser that sent the
 * form knows its id.
 */
export const receivedAs = query({
  args: { token: v.string(), submissionId: v.string() },
  handler: async (ctx, args) => {
    const form = await getFormByToken(ctx, args.token);
    return (form && (await findReceived(ctx, form.tournamentId, args.submissionId))?.name) ?? null;
  },
});

/** The browser re-encodes every image as JPEG, so anything else didn't come from our form. */
function requireJpeg(bytes: ArrayBuffer, field: FieldKey) {
  const head = new Uint8Array(bytes.slice(0, 3));
  if (head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff)
    fail("That image couldn't be read. Try another one.", field);
  if (bytes.byteLength > LIMITS.imageBytes) fail('That image is too large. Try another one.', field);
}

/**
 * Public: submit the sign-up form. The images come through here instead of a
 * public upload URL, so nobody can use the form link as free file storage.
 * Returns the name the sign-up is saved under.
 */
export const submit = action({
  args: { ...submissionFields, photo: v.optional(v.bytes()), screenshot: v.optional(v.bytes()) },
  handler: async (ctx, { photo, screenshot, ...submission }): Promise<string> => {
    if (photo) requireJpeg(photo, 'photo');
    if (screenshot) requireJpeg(screenshot, 'screenshot');
    const check: { receivedAs: string } | { receivedAs: null; asked: ReturnType<typeof imagesAsked> } =
      await ctx.runQuery(internal.registrations.precheck, {
        ...submission,
        hasPhoto: !!photo,
        hasScreenshot: !!screenshot,
      });
    if (check.receivedAs !== null) return check.receivedAs;

    const stored: Id<'_storage'>[] = [];
    const store = async (bytes: ArrayBuffer | undefined) => {
      if (!bytes) return undefined;
      const id = await ctx.storage.store(new Blob([bytes], { type: 'image/jpeg' }));
      stored.push(id);
      return id;
    };
    try {
      const photoStorageId = await store(check.asked.photo ? photo : undefined);
      const screenshotStorageId = await store(check.asked.screenshot ? screenshot : undefined);
      return await ctx.runMutation(internal.registrations.record, { submission, photoStorageId, screenshotStorageId });
    } catch (error) {
      await Promise.all(stored.map((id) => ctx.storage.delete(id)));
      throw error;
    }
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
