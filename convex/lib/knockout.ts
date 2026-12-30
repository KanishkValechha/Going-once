import { ConvexError } from 'convex/values';
import { Doc, Id } from '../_generated/dataModel';
import { MutationCtx } from '../_generated/server';
import { nextPow2, seedSlots } from './seeding';
import { rulesOf } from './sports';
import { computeStandings } from './standings';

/**
 * Place an ordered list of teams into a freshly built knockout tree and resolve
 * any byes. `ordered` holds the teams in seed order (length = number of real
 * teams, m); the remaining `size - m` seeds are byes. A match with a single team
 * auto-advances that team to the next round.
 */
export async function seedKnockout(
  ctx: MutationCtx,
  round0: Id<'matches'>[],
  ordered: Id<'teams'>[],
  size: number,
  sourceLabels?: string[],
) {
  const slots = seedSlots(size); // slot -> 1-indexed seed
  const teamAtSlot: (Id<'teams'> | null)[] = slots.map((seed) => (seed <= ordered.length ? ordered[seed - 1] : null));
  const labelAtSlot: (string | undefined)[] = slots.map((seed) =>
    sourceLabels && seed <= sourceLabels.length ? sourceLabels[seed - 1] : undefined,
  );

  for (let j = 0; j < round0.length; j++) {
    const a = teamAtSlot[2 * j];
    const b = teamAtSlot[2 * j + 1];
    const matchId = round0[j];
    await ctx.db.patch('matches', matchId, {
      teamAId: a ?? undefined,
      teamBId: b ?? undefined,
      teamASource: a ? undefined : labelAtSlot[2 * j],
      teamBSource: b ? undefined : labelAtSlot[2 * j + 1],
    });
    if (a && b) {
      await ctx.db.patch('matches', matchId, { status: 'ready' });
    } else if (a || b) {
      // Bye: the lone team walks over to the next round.
      const match = await ctx.db.get('matches', matchId);
      if (match) await applyKnockoutResult(ctx, match, (a ?? b)!, true);
    }
  }
}

/**
 * Record a knockout winner and push them into their next match's slot. `isBye`
 * marks walkovers (no scores). The next match is ready once it has both teams.
 */
export async function applyKnockoutResult(
  ctx: MutationCtx,
  match: Doc<'matches'>,
  winnerId: Id<'teams'>,
  isBye: boolean,
) {
  await ctx.db.patch('matches', match._id, {
    winnerTeamId: winnerId,
    status: 'done',
    isBye: isBye ? true : undefined,
  });
  if (!match.nextMatchId) return;
  const next = await ctx.db.get('matches', match.nextMatchId);
  if (!next) return;
  const field = match.nextSlot === 0 ? 'teamAId' : 'teamBId';
  const sourceField = match.nextSlot === 0 ? 'teamASource' : 'teamBSource';
  await ctx.db.patch('matches', next._id, { [field]: winnerId, [sourceField]: undefined });
  const updated = await ctx.db.get('matches', next._id);
  if (!updated || updated.status === 'done') return;
  if (updated.teamAId && updated.teamBId) {
    await ctx.db.patch('matches', next._id, { status: 'ready' });
  }
}

/** Teams that got into the knockout, or dropped out of it, when the group tables changed. */
export type KnockoutChange = { through: Id<'teams'>[]; out: Id<'teams'>[] };

/**
 * Once every group match is done, fill the knockout from the group standings.
 * Correcting a group result or changing the points for a win after that fills it
 * again, and returns who changed if the pairings did. Throws once a knockout match
 * has started, which also undoes the change. `locked` ends that message.
 */
export async function fillKnockout(
  ctx: MutationCtx,
  bracket: Doc<'brackets'>,
  locked = 'group results are locked',
): Promise<KnockoutChange | null> {
  if (bracket.format !== 'groups_knockout') return null;
  const all = await ctx.db
    .query('matches')
    .withIndex('by_bracket', (q) => q.eq('bracketId', bracket._id))
    .take(2000);
  const groupMatches = all.filter((m) => m.stage === 'group');
  if (groupMatches.some((m) => m.status !== 'done')) return null; // group stage unfinished
  // Filling the knockout finishes its byes, so those don't count as played.
  if (all.some((m) => m.stage === 'knockout' && !m.isBye && (m.isLive || m.status === 'done'))) {
    throw new ConvexError(`A knockout match has already started, so ${locked}`);
  }

  const tournament = await ctx.db.get('tournaments', bracket.tournamentId);
  const scoring = rulesOf(tournament ?? {});
  const groupCount = bracket.groupCount ?? 2;
  const advancePerGroup = bracket.advancePerGroup ?? 2;
  // Qualifiers in the same order as the placeholder labels: winners first.
  const ordered: Id<'teams'>[] = [];
  for (let pos = 0; pos < advancePerGroup; pos++) {
    for (let g = 0; g < groupCount; g++) {
      const gm = groupMatches.filter((m) => m.groupIndex === g);
      const standing = computeStandings(gm, scoring);
      if (standing[pos]) ordered.push(standing[pos].teamId);
    }
  }
  const round0 = all.filter((m) => m.stage === 'knockout' && m.round === 0).sort((a, b) => a.slot - b.slot);
  const size = nextPow2(groupCount * advancePerGroup);
  const before = round0.flatMap((m) => [m.teamAId, m.teamBId]);
  const slots = seedSlots(size);
  // Two teams from one group can meet in their first knockout match. If they only
  // swapped places in the group, that is still the same match, so it keeps its sides.
  for (const m of all) {
    if (m.stage !== 'knockout' || m.status !== 'ready') continue;
    const [a, b] = [m.teamAId, m.teamBId].map((id) => slots[before.indexOf(id)] - 1);
    if (ordered[a] === m.teamBId && ordered[b] === m.teamAId) {
      [ordered[a], ordered[b]] = [ordered[b], ordered[a]];
    }
  }
  if (bracket.knockoutSeeded && slots.every((seed, i) => ordered[seed - 1] === before[i])) return null;

  // Nothing has been played and the byes stay in the same places, so this
  // replaces every team the last filling put in, including those a bye moved on.
  await seedKnockout(
    ctx,
    round0.map((m) => m._id),
    ordered,
    size,
  );
  if (!bracket.knockoutSeeded) {
    await ctx.db.patch('brackets', bracket._id, { knockoutSeeded: true });
    return null;
  }
  return {
    through: ordered.filter((id) => !before.includes(id)),
    out: before.filter((id) => id !== undefined).filter((id) => !ordered.includes(id)),
  };
}
