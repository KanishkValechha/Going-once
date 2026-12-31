import { Doc, Id } from '../_generated/dataModel';
import { MutationCtx, QueryCtx } from '../_generated/server';
import { cleanConfig, type FormConfig } from './registration';

type Status = Doc<'registrations'>['status'];

export async function getFormByTournament(ctx: QueryCtx | MutationCtx, tournamentId: Id<'tournaments'>) {
  return await ctx.db
    .query('registrationForms')
    .withIndex('by_tournament', (q) => q.eq('tournamentId', tournamentId))
    .unique();
}

export function newFormToken(): string {
  return `rf_${crypto.randomUUID().replace(/-/g, '')}`;
}

/** Make a tournament's sign-up form. It must not have one yet. */
export async function insertForm(
  ctx: MutationCtx,
  tournamentId: Id<'tournaments'>,
  { config, isOpen }: { config: FormConfig; isOpen: boolean },
) {
  return await ctx.db.insert('registrationForms', {
    tournamentId,
    token: newFormToken(),
    isOpen,
    ...cleanConfig(config),
    pendingCount: 0,
    approvedCount: 0,
  });
}

/** Move one registration between states in the form's counters. `null` means it doesn't exist. */
export async function moveCount(
  ctx: MutationCtx,
  tournamentId: Id<'tournaments'>,
  from: Status | null,
  to: Status | null,
) {
  const form = await getFormByTournament(ctx, tournamentId);
  if (!form) return;
  const delta = (status: Status) => (to === status ? 1 : 0) - (from === status ? 1 : 0);
  await ctx.db.patch('registrationForms', form._id, {
    pendingCount: form.pendingCount + delta('pending'),
    approvedCount: form.approvedCount + delta('approved'),
  });
}

/**
 * Removing a player from the tournament also drops their sign-up, so it stops
 * counting toward the player limit. It lands in Rejected, where the organizer
 * can approve it again if the removal was a mistake.
 */
export async function releaseRegistrationForPlayer(ctx: MutationCtx, playerId: Id<'players'>) {
  const registration = await ctx.db
    .query('registrations')
    .withIndex('by_playerId', (q) => q.eq('playerId', playerId))
    .unique();
  if (!registration) return;
  await ctx.db.patch('registrations', registration._id, { status: 'rejected', playerId: undefined });
  await moveCount(ctx, registration.tournamentId, registration.status, 'rejected');
}
