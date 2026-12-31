import { Id } from '../_generated/dataModel';
import { MutationCtx } from '../_generated/server';
import { knockoutRoundLabel, roundRobinRounds } from './seeding';

/** Delete a tournament's bracket and all its matches, if any. */
export async function clearBracketInternal(ctx: MutationCtx, tournamentId: Id<'tournaments'>) {
  const bracket = await ctx.db
    .query('brackets')
    .withIndex('by_tournament', (q) => q.eq('tournamentId', tournamentId))
    .unique();
  if (!bracket) return;
  for (;;) {
    const batch = await ctx.db
      .query('matches')
      .withIndex('by_bracket', (q) => q.eq('bracketId', bracket._id))
      .take(256);
    if (batch.length === 0) break;
    for (const m of batch) await ctx.db.delete('matches', m._id);
    if (batch.length < 256) break;
  }
  await ctx.db.delete('brackets', bracket._id);
}

/**
 * Round-robin fixtures. With `legs = 2` it builds a double round robin: every
 * pairing is played twice, the second leg reversing home/away. Rounds are
 * numbered continuously across both legs.
 */
export async function buildRoundRobin(
  ctx: MutationCtx,
  tournamentId: Id<'tournaments'>,
  bracketId: Id<'brackets'>,
  teams: Id<'teams'>[],
  groupIndex: number,
  groupLabel: string,
  legs: number = 1,
) {
  const firstLeg = roundRobinRounds(teams);
  for (let leg = 0; leg < legs; leg++) {
    for (const [r, pairs] of firstLeg.entries()) {
      const round = leg * firstLeg.length + r;
      for (const [slot, [home, away]] of pairs.entries()) {
        const [a, b] = leg % 2 === 1 ? [away, home] : [home, away];
        await ctx.db.insert('matches', {
          tournamentId,
          bracketId,
          stage: 'group',
          groupIndex,
          round,
          slot,
          label: groupLabel ? `${groupLabel} · Round ${round + 1}` : `Round ${round + 1}`,
          teamAId: a,
          teamBId: b,
          status: 'ready',
        });
      }
    }
  }
}

/**
 * Create the empty match shells for a single-elimination tree of `size` slots
 * (a power of two). Links each match to where its winner advances. Returns the
 * round-0 match ids in slot order so teams can be placed afterwards.
 */
export async function buildKnockoutShells(
  ctx: MutationCtx,
  tournamentId: Id<'tournaments'>,
  bracketId: Id<'brackets'>,
  size: number,
): Promise<Id<'matches'>[]> {
  const totalRounds = Math.log2(size);
  // Build from the final backwards so a match knows its `nextMatchId` at insert.
  let nextRoundIds: Id<'matches'>[] = [];
  const round0: Id<'matches'>[] = [];
  for (let r = totalRounds - 1; r >= 0; r--) {
    const count = size / Math.pow(2, r + 1);
    const teamsInRound = count * 2;
    const thisRoundIds: Id<'matches'>[] = [];
    for (let j = 0; j < count; j++) {
      const id = await ctx.db.insert('matches', {
        tournamentId,
        bracketId,
        stage: 'knockout',
        round: r,
        slot: j,
        label: knockoutRoundLabel(teamsInRound),
        nextMatchId: r === totalRounds - 1 ? undefined : nextRoundIds[Math.floor(j / 2)],
        nextSlot: r === totalRounds - 1 ? undefined : j % 2,
        status: 'pending',
      });
      thisRoundIds.push(id);
    }
    if (r === 0) round0.push(...thisRoundIds);
    nextRoundIds = thisRoundIds;
  }
  return round0;
}
