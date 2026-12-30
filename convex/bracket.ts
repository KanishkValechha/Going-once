import { ConvexError, v, type Infer } from 'convex/values';
import { mutation, query, MutationCtx, QueryCtx } from './_generated/server';
import { Doc, Id } from './_generated/dataModel';
import { requireTournamentAccess } from './lib/auth';
import {
  EMPTY_INNINGS,
  addBall,
  battingSide,
  changeLastSet,
  clampScore,
  cricketValidator,
  currentPeriod,
  endsMatch,
  inningsOf,
  isInningsOver,
  otherSide,
  rateBalls,
  setValidator,
  setsWon,
  sideValidator,
  undoBall,
  withInnings,
  type Cricket,
  type SetScore,
  type Side,
} from './lib/scoring';
import { rulesOf } from './lib/sports';
import { REMOVED_TEAM } from './lib/teams';

// ---------------------------------------------------------------------------
// Pure bracket maths — no ctx, easy to reason about.
// ---------------------------------------------------------------------------

/** Fisher–Yates shuffle (in place), returning the same array. */
function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Smallest power of two >= n (min 2). */
function nextPow2(n: number): number {
  let p = 2;
  while (p < n) p *= 2;
  return p;
}

/**
 * Standard single-elimination seed order for a bracket of `size` slots.
 * Returns a length-`size` array where entry i is the 1-indexed seed that belongs
 * in slot i. This is the classic recursive pairing (1 plays the lowest seed,
 * etc.) so that, with byes assigned to the highest seed numbers, no two byes ever
 * land in the same opening match.
 */
function seedSlots(size: number): number[] {
  let slots = [1];
  while (slots.length < size) {
    const sum = slots.length * 2 + 1;
    const next: number[] = [];
    for (const s of slots) {
      next.push(s);
      next.push(sum - s);
    }
    slots = next;
  }
  return slots;
}

/** Knockout round name from the number of teams contesting that round. */
function knockoutRoundLabel(teamsInRound: number): string {
  if (teamsInRound === 2) return 'Final';
  if (teamsInRound === 4) return 'Semifinal';
  if (teamsInRound === 8) return 'Quarterfinal';
  return `Round of ${teamsInRound}`;
}

// ---------------------------------------------------------------------------
// Builders — create the match rows for each format.
// ---------------------------------------------------------------------------

/**
 * Create the empty match shells for a single-elimination tree of `size` slots
 * (a power of two). Links each match to where its winner advances. Returns the
 * round-0 match ids in slot order so teams can be placed afterwards.
 */
async function buildKnockoutShells(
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

/**
 * Place an ordered list of teams into a freshly built knockout tree and resolve
 * any byes. `ordered` holds the teams in seed order (length = number of real
 * teams, m); the remaining `size - m` seeds are byes. A match with a single team
 * auto-advances that team to the next round.
 */
async function seedKnockout(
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
 * Round-robin fixtures via the circle method. If the team count is odd a virtual
 * bye rotates through, giving each team one rest round. With `legs = 2` it builds
 * a double round robin: every pairing is played twice, the second leg reversing
 * home/away. Rounds are numbered continuously across both legs.
 */
async function buildRoundRobin(
  ctx: MutationCtx,
  tournamentId: Id<'tournaments'>,
  bracketId: Id<'brackets'>,
  teams: Id<'teams'>[],
  groupIndex: number,
  groupLabel: string,
  legs: number = 1,
) {
  const ids: (Id<'teams'> | null)[] = [...teams];
  if (ids.length % 2 === 1) ids.push(null); // bye marker
  const n = ids.length;
  const roundsPerLeg = n - 1;
  const half = n / 2;
  let round = 0;
  for (let leg = 0; leg < legs; leg++) {
    // Restart the rotation each leg so the same pairings recur; the second leg
    // swaps which side is "home".
    let order = [...ids];
    for (let r = 0; r < roundsPerLeg; r++) {
      let slot = 0;
      for (let i = 0; i < half; i++) {
        let a = order[i];
        let b = order[n - 1 - i];
        if (leg % 2 === 1) [a, b] = [b, a];
        if (a && b) {
          await ctx.db.insert('matches', {
            tournamentId,
            bracketId,
            stage: 'group',
            groupIndex,
            round,
            slot: slot++,
            label: groupLabel ? `${groupLabel} · Round ${round + 1}` : `Round ${round + 1}`,
            teamAId: a,
            teamBId: b,
            status: 'ready',
          });
        }
      }
      round++;
      // Rotate: keep index 0 fixed, move the last into position 1.
      order = [order[0], order[n - 1], ...order.slice(1, n - 1)];
    }
  }
}

// ---------------------------------------------------------------------------
// Advancement.
// ---------------------------------------------------------------------------

/**
 * Record a knockout winner and push them into their next match's slot. `isBye`
 * marks walkovers (no scores). Recomputes the next match's readiness and chains
 * further walkovers if the next match also becomes a single-team bye.
 */
async function applyKnockoutResult(ctx: MutationCtx, match: Doc<'matches'>, winnerId: Id<'teams'>, isBye: boolean) {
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

// ---------------------------------------------------------------------------
// Standings (for round robin & group stages).
// ---------------------------------------------------------------------------

type Standing = {
  teamId: Id<'teams'>;
  played: number;
  win: number;
  draw: number;
  loss: number;
  /** Table points. */
  points: number;
  /** Sets won minus sets lost. Always 0 outside set sports. */
  setDiff: number;
  /** Points or goals scored minus conceded, or net run rate in cricket. */
  net: number;
};

/** Runs and balls for and against, summed so net run rate is worked out once at the end. */
type RunTally = { scored: number; faced: number; conceded: number; bowled: number };

const perOver = (runs: number, balls: number) => (balls > 0 ? (runs * 6) / balls : 0);

/**
 * League table for a set of group matches: `winPoints` for a win, 1 for a draw.
 * Level teams are split by set difference, then by the margin across all their
 * matches (a 25-21 set adds +4, and in cricket the margin is net run rate),
 * then by wins. What a match adds depends on how it was scored.
 */
export function computeStandings(
  teamIds: Id<'teams'>[],
  matches: Doc<'matches'>[],
  { winPoints }: { winPoints: number },
): Standing[] {
  const table = new Map<Id<'teams'>, Standing>();
  const runs = new Map<Id<'teams'>, RunTally>();
  for (const id of teamIds) {
    table.set(id, { teamId: id, played: 0, win: 0, draw: 0, loss: 0, points: 0, setDiff: 0, net: 0 });
  }
  for (const m of matches) {
    if (m.status !== 'done' || !m.teamAId || !m.teamBId) continue;
    const a = table.get(m.teamAId);
    const b = table.get(m.teamBId);
    if (!a || !b) continue;
    const sa = m.scoreA ?? 0;
    const sb = m.scoreB ?? 0;
    a.played++;
    b.played++;
    if (sa === sb) {
      a.draw++;
      b.draw++;
      a.points += 1;
      b.points += 1;
    } else {
      const [won, lost] = sa > sb ? [a, b] : [b, a];
      won.win++;
      won.points += winPoints;
      lost.loss++;
    }

    if (m.cricket) {
      const facedA = rateBalls(m.cricket, 'A');
      const facedB = rateBalls(m.cricket, 'B');
      for (const [id, scored, faced, conceded, bowled] of [
        [m.teamAId, sa, facedA, sb, facedB],
        [m.teamBId, sb, facedB, sa, facedA],
      ] as const) {
        const t = runs.get(id) ?? { scored: 0, faced: 0, conceded: 0, bowled: 0 };
        runs.set(id, {
          scored: t.scored + scored,
          faced: t.faced + faced,
          conceded: t.conceded + conceded,
          bowled: t.bowled + bowled,
        });
      }
      continue;
    }
    const margin = m.sets ? m.sets.reduce((sum, x) => sum + x.a - x.b, 0) : sa - sb;
    a.net += margin;
    b.net -= margin;
    if (m.sets) {
      a.setDiff += sa - sb;
      b.setDiff += sb - sa;
    }
  }
  for (const [id, t] of runs) {
    const row = table.get(id);
    if (row) row.net = perOver(t.scored, t.faced) - perOver(t.conceded, t.bowled);
  }
  return [...table.values()].sort(
    (x, y) => y.points - x.points || y.setDiff - x.setDiff || y.net - x.net || y.win - x.win,
  );
}

// ---------------------------------------------------------------------------
// Mutations.
// ---------------------------------------------------------------------------

/** Delete a tournament's bracket and all its matches, if any. */
async function clearBracketInternal(ctx: MutationCtx, tournamentId: Id<'tournaments'>) {
  const bracket = await ctx.db
    .query('brackets')
    .withIndex('by_tournament', (q) => q.eq('tournamentId', tournamentId))
    .unique();
  if (!bracket) return;
  // Batch-delete matches to stay within transaction limits.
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
 * Generate (or regenerate) the tournament fixture from the current teams with a
 * fresh random draw. Wipes any prior bracket first.
 */
export const generate = mutation({
  args: {
    tournamentId: v.id('tournaments'),
    format: v.union(
      v.literal('single_elimination'),
      v.literal('round_robin'),
      v.literal('double_round_robin'),
      v.literal('groups_knockout'),
    ),
    groupCount: v.optional(v.number()),
    advancePerGroup: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const teams = await ctx.db
      .query('teams')
      .withIndex('by_tournament', (q) => q.eq('tournamentId', args.tournamentId))
      .take(100);
    if (teams.length < 2) throw new ConvexError('Need at least 2 teams to generate matches');

    const seed = shuffle(teams.map((t) => t._id));
    await clearBracketInternal(ctx, args.tournamentId);

    if (args.format === 'single_elimination') {
      const bracketId = await ctx.db.insert('brackets', {
        tournamentId: args.tournamentId,
        format: 'single_elimination',
        seed,
      });
      const size = nextPow2(seed.length);
      const round0 = await buildKnockoutShells(ctx, args.tournamentId, bracketId, size);
      await seedKnockout(ctx, round0, seed, size);
      return bracketId;
    }

    if (args.format === 'round_robin' || args.format === 'double_round_robin') {
      const bracketId = await ctx.db.insert('brackets', {
        tournamentId: args.tournamentId,
        format: args.format,
        seed,
      });
      const legs = args.format === 'double_round_robin' ? 2 : 1;
      await buildRoundRobin(ctx, args.tournamentId, bracketId, seed, 0, '', legs);
      return bracketId;
    }

    // groups_knockout
    const groupCount = Math.max(2, Math.min(args.groupCount ?? 2, Math.floor(seed.length / 2)));
    const advancePerGroup = Math.max(1, args.advancePerGroup ?? 2);
    const bracketId = await ctx.db.insert('brackets', {
      tournamentId: args.tournamentId,
      format: 'groups_knockout',
      seed,
      groupCount,
      advancePerGroup,
      knockoutSeeded: false,
    });
    // Snake-free simple split: deal teams round-robin into groups for even sizes.
    const groups: Id<'teams'>[][] = Array.from({ length: groupCount }, () => []);
    seed.forEach((id, i) => groups[i % groupCount].push(id));
    for (let g = 0; g < groupCount; g++) {
      const label = `Group ${String.fromCharCode(65 + g)}`;
      await buildRoundRobin(ctx, args.tournamentId, bracketId, groups[g], g, label);
    }
    // Pre-build the knockout shells with "Group X #n" placeholders; teams land
    // once the group stage finishes (see fillKnockout).
    const qualifiers = groupCount * advancePerGroup;
    const size = nextPow2(qualifiers);
    const round0 = await buildKnockoutShells(ctx, args.tournamentId, bracketId, size);
    const labels = orderedQualifierLabels(groupCount, advancePerGroup);
    // Stash the placeholder labels on round-0 slots so the UI reads sensibly
    // before any group result is in.
    await seedKnockout(ctx, round0, [], size, labels);
    return bracketId;
  },
});

/** Qualifier seed labels in the order they fill the knockout (winners, then runners-up …). */
function orderedQualifierLabels(groupCount: number, advancePerGroup: number): string[] {
  const labels: string[] = [];
  for (let pos = 0; pos < advancePerGroup; pos++) {
    for (let g = 0; g < groupCount; g++) {
      labels.push(`Group ${String.fromCharCode(65 + g)} #${pos + 1}`);
    }
  }
  return labels;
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
      const teamIds = [...new Set(gm.flatMap((m) => [m.teamAId, m.teamBId].filter(Boolean) as Id<'teams'>[]))];
      const standing = computeStandings(teamIds, gm, scoring);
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

/** The teams somebody saw when they acted, in case a change to the group tables has swapped them since. */
const teamsValidator = v.object({ a: v.optional(v.id('teams')), b: v.optional(v.id('teams')) });

function checkTeams(match: Doc<'matches'>, seen: Infer<typeof teamsValidator> | undefined) {
  if (seen && (seen.a !== match.teamAId || seen.b !== match.teamBId)) {
    throw new ConvexError('The teams in this match have changed. Check who is playing and try again');
  }
}

/**
 * The set or innings somebody saw when they tapped. A tap can arrive after somebody else has moved the match on.
 * Pages opened before this existed don't send it.
 */
const periodValidator = v.optional(v.number());

function checkPeriod(match: Doc<'matches'>, seen: number | undefined) {
  const current = currentPeriod(match);
  if (seen === undefined || current === undefined || seen === current) return;
  const nameOf = (period: number) => {
    if (!match.cricket) return `set ${period}`;
    return period === 1 ? 'the first innings' : 'the second innings';
  };
  throw new ConvexError(`This match is now in ${nameOf(current)}, so your change to ${nameOf(seen)} wasn’t saved`);
}

const isCount = (n: number, max = 9999) => Number.isInteger(n) && n >= 0 && n <= max;

const resultValidator = v.union(
  v.object({ kind: v.literal('points'), a: v.number(), b: v.number() }),
  v.object({ kind: v.literal('sets'), sets: v.array(setValidator) }),
  v.object({ kind: v.literal('innings'), cricket: cricketValidator }),
);

/** Check a result and turn it into the fields stored on the match. */
function readResult(result: Infer<typeof resultValidator>): {
  scoreA: number;
  scoreB: number;
  sets?: SetScore[];
  cricket?: Cricket;
} {
  if (result.kind === 'points') {
    if (!isCount(result.a) || !isCount(result.b)) throw new ConvexError('Scores must be whole numbers, zero or more');
    return { scoreA: result.a, scoreB: result.b };
  }
  if (result.kind === 'sets') {
    const { sets } = result;
    if (sets.length < 1 || sets.length > 5) throw new ConvexError('Enter between one and five sets');
    if (sets.some((x) => !isCount(x.a, 999) || !isCount(x.b, 999) || x.a === x.b)) {
      throw new ConvexError('Every set needs a winner');
    }
    const won = setsWon(sets);
    if (won.a === won.b) throw new ConvexError('One team has to win more sets than the other');
    return { scoreA: won.a, scoreB: won.b, sets };
  }
  const { cricket } = result;
  for (const inn of [cricket.a, cricket.b]) {
    if (!isCount(inn.runs) || !isCount(inn.wickets, cricket.wickets) || !isCount(inn.balls, cricket.overs * 6)) {
      throw new ConvexError('Check the runs, wickets and overs');
    }
  }
  return {
    scoreA: cricket.a.runs,
    scoreB: cricket.b.runs,
    cricket: {
      ...cricket,
      innings: 2,
      a: { ...cricket.a, log: cricket.a.log.slice(-30) },
      b: { ...cricket.b, log: cricket.b.log.slice(-30) },
    },
  };
}

/**
 * Record (or correct) a match result. Knockout matches must have a winner, so a
 * level one also needs `decidedFor`. Group matches may be drawn. A knockout
 * result advances the winner; the last group result fills the knockout. Returns
 * who changed if a corrected group result changed the knockout, otherwise null.
 */
export const recordResult = mutation({
  args: {
    matchId: v.id('matches'),
    result: resultValidator,
    decidedFor: v.optional(sideValidator),
    teams: v.optional(teamsValidator),
    /** A first result, scored here or typed in. It can arrive late, so it never replaces one somebody else has saved. */
    fromRunningScore: v.optional(v.boolean()),
    period: periodValidator,
  },
  handler: async (ctx, args): Promise<KnockoutChange | null> => {
    const match = await ctx.db.get('matches', args.matchId);
    if (!match) throw new ConvexError('Match not found');
    await requireTournamentAccess(ctx, match.tournamentId);
    if (args.fromRunningScore && match.status === 'done') {
      throw new ConvexError('This match already has a result. Edit that one if it is wrong');
    }
    if (!match.teamAId || !match.teamBId) throw new ConvexError('Both teams must be decided first');
    checkTeams(match, args.teams);
    if (args.period !== undefined && !match.isLive) {
      throw new ConvexError('Somebody has undone the start of this match, so your result wasn’t saved');
    }
    checkPeriod(match, args.period);
    const tournament = await ctx.db.get('tournaments', match.tournamentId);
    if (rulesOf(tournament ?? {}).rules.kind !== args.result.kind) {
      throw new ConvexError('The scoring for this tournament has changed. Reload the page and try again');
    }
    const fields = readResult(args.result);
    const { scoreA, scoreB } = fields;

    const bracket = await ctx.db.get('brackets', match.bracketId);
    if (!bracket) throw new ConvexError('Bracket not found');

    if (match.stage === 'knockout') {
      const winner: Side | undefined = scoreA > scoreB ? 'A' : scoreB > scoreA ? 'B' : args.decidedFor;
      if (!winner) throw new ConvexError('A knockout match needs a winner');
      // Block correcting a result whose winner has already played on.
      if (match.nextMatchId) {
        const next = await ctx.db.get('matches', match.nextMatchId);
        if (next && (next.status === 'done' || next.isLive)) {
          throw new ConvexError('The next match has already started, so this result is locked');
        }
      }
      await ctx.db.patch('matches', match._id, {
        ...fields,
        decidedFor: scoreA === scoreB ? winner : undefined,
        isLive: undefined,
      });
      const fresh = await ctx.db.get('matches', match._id);
      if (fresh) await applyKnockoutResult(ctx, fresh, winner === 'A' ? match.teamAId : match.teamBId, false);
      return null;
    }

    // Group / round-robin match.
    await ctx.db.patch('matches', match._id, {
      ...fields,
      winnerTeamId: scoreA > scoreB ? match.teamAId : scoreB > scoreA ? match.teamBId : undefined,
      status: 'done',
      isLive: undefined,
    });
    return await fillKnockout(ctx, bracket);
  },
});

// ---------------------------------------------------------------------------
// Live scoring — the running score while a match is being played.
// ---------------------------------------------------------------------------

type Tap = { matchId: Id<'matches'>; period?: number };

/** Load a match the caller may score, rejecting ones that can't be played now or have moved on since the tap. */
async function requireScorableMatch(ctx: MutationCtx, args: Tap) {
  const match = await ctx.db.get('matches', args.matchId);
  if (!match) throw new ConvexError('Match not found');
  await requireTournamentAccess(ctx, match.tournamentId);
  if (!match.teamAId || !match.teamBId) throw new ConvexError('Both teams must be decided first');
  if (match.status === 'done') throw new ConvexError('This match is already finished');
  checkPeriod(match, args.period);
  return match;
}

async function requireLiveMatch(ctx: MutationCtx, args: Tap) {
  const match = await requireScorableMatch(ctx, args);
  if (!match.isLive) throw new ConvexError('Start the match first');
  return match;
}

async function requireLiveCricket(ctx: MutationCtx, args: Tap) {
  const match = await requireLiveMatch(ctx, args);
  if (!match.cricket) throw new ConvexError('This match is not being scored in overs');
  return { match, cricket: match.cricket };
}

/** Save cricket state, keeping the headline scores in step with the runs. */
async function saveCricket(ctx: MutationCtx, matchId: Id<'matches'>, cricket: Cricket) {
  await ctx.db.patch('matches', matchId, { cricket, scoreA: cricket.a.runs, scoreB: cricket.b.runs });
}

/** Kick off a match so its running score shows on the live screen. */
export const startMatch = mutation({
  args: {
    matchId: v.id('matches'),
    /** Cricket only: who bats first. */
    battingFirst: v.optional(sideValidator),
    teams: v.optional(teamsValidator),
  },
  handler: async (ctx, args) => {
    const match = await requireScorableMatch(ctx, args);
    checkTeams(match, args.teams);
    if (match.isLive) return null;
    const tournament = await ctx.db.get('tournaments', match.tournamentId);
    const { rules } = rulesOf(tournament ?? {});
    if (rules.kind === 'innings' && !args.battingFirst) throw new ConvexError('Choose who bats first');
    await ctx.db.patch('matches', match._id, {
      isLive: true,
      scoreA: 0,
      scoreB: 0,
      decidedFor: undefined,
      sets: rules.kind === 'sets' ? [{ a: 0, b: 0 }] : undefined,
      cricket:
        rules.kind === 'innings' && args.battingFirst
          ? {
              first: args.battingFirst,
              innings: 1,
              overs: rules.overs,
              wickets: rules.wickets,
              a: EMPTY_INNINGS,
              b: EMPTY_INNINGS,
            }
          : undefined,
    });
    return null;
  },
});

/** Put a match that was started by mistake back to "not started". */
export const cancelMatchStart = mutation({
  args: { matchId: v.id('matches'), period: periodValidator },
  handler: async (ctx, args) => {
    const match = await requireScorableMatch(ctx, args);
    await ctx.db.patch('matches', match._id, {
      isLive: undefined,
      scoreA: undefined,
      scoreB: undefined,
      sets: undefined,
      cricket: undefined,
    });
    return null;
  },
});

/** Change one side's running number: the set in play for set sports, else the score. */
async function changeScore(ctx: MutationCtx, match: Doc<'matches'>, side: Side, change: (n: number) => number) {
  if (match.cricket) throw new ConvexError('Score this match ball by ball');
  if (match.sets) {
    await ctx.db.patch('matches', match._id, { sets: changeLastSet(match.sets, side, change) });
  } else if (side === 'A') {
    await ctx.db.patch('matches', match._id, { scoreA: clampScore(change(match.scoreA ?? 0)) });
  } else {
    await ctx.db.patch('matches', match._id, { scoreB: clampScore(change(match.scoreB ?? 0)) });
  }
}

/**
 * Add (or take back) points on a running score. Sent as a delta rather than a
 * total so two people scoring the same match never overwrite each other.
 */
export const adjustLiveScore = mutation({
  args: { matchId: v.id('matches'), side: sideValidator, delta: v.number(), period: periodValidator },
  handler: async (ctx, args) => {
    const match = await requireLiveMatch(ctx, args);
    if (!Number.isFinite(args.delta)) throw new ConvexError('Invalid score');
    await changeScore(ctx, match, args.side, (n) => n + args.delta);
    return null;
  },
});

/** Type in one side's running score directly. */
export const setLiveScore = mutation({
  args: { matchId: v.id('matches'), side: sideValidator, score: v.number(), period: periodValidator },
  handler: async (ctx, args) => {
    const match = await requireLiveMatch(ctx, args);
    if (!Number.isFinite(args.score)) throw new ConvexError('Invalid score');
    await changeScore(ctx, match, args.side, () => args.score);
    return null;
  },
});

/**
 * Close the set in play and start the next at 0-0. `setNumber` is the one the
 * scorer was looking at, so a double tap can't skip a set.
 */
export const endSet = mutation({
  args: { matchId: v.id('matches'), setNumber: v.number() },
  handler: async (ctx, args) => {
    const match = await requireLiveMatch(ctx, args);
    const sets = match.sets ?? [];
    if (sets.length !== args.setNumber) return null;
    const last = sets[sets.length - 1];
    if (!last || last.a === last.b) throw new ConvexError('A set needs a winner');
    const tournament = await ctx.db.get('tournaments', match.tournamentId);
    const { rules } = rulesOf(tournament ?? {});
    if (rules.kind !== 'sets' || endsMatch(sets, rules) || sets.length >= rules.bestOf) {
      throw new ConvexError('That was the last set. End the match instead');
    }
    const won = setsWon(sets);
    await ctx.db.patch('matches', match._id, { sets: [...sets, { a: 0, b: 0 }], scoreA: won.a, scoreB: won.b });
    return null;
  },
});

/** Go back to the previous set, as long as nobody has scored in this one. */
export const reopenSet = mutation({
  args: { matchId: v.id('matches'), period: periodValidator },
  handler: async (ctx, args) => {
    const match = await requireLiveMatch(ctx, args);
    const sets = match.sets ?? [];
    const last = sets[sets.length - 1];
    if (sets.length < 2 || last.a > 0 || last.b > 0) throw new ConvexError('This set has already started');
    const won = setsWon(sets.slice(0, -2));
    await ctx.db.patch('matches', match._id, { sets: sets.slice(0, -1), scoreA: won.a, scoreB: won.b });
    return null;
  },
});

/** Record one delivery for the side batting. See `addBall` for the codes. */
export const bowlBall = mutation({
  args: { matchId: v.id('matches'), code: v.string(), period: periodValidator },
  handler: async (ctx, args) => {
    const { match, cricket } = await requireLiveCricket(ctx, args);
    if (isInningsOver(cricket)) throw new ConvexError('This innings is over');
    const side = battingSide(cricket);
    const next = addBall(inningsOf(cricket, side), args.code);
    if (!next) throw new ConvexError('Invalid delivery');
    await saveCricket(ctx, match._id, withInnings(cricket, side, next));
    return null;
  },
});

export const undoLastBall = mutation({
  args: { matchId: v.id('matches'), period: periodValidator },
  handler: async (ctx, args) => {
    const { match, cricket } = await requireLiveCricket(ctx, args);
    const side = battingSide(cricket);
    const next = undoBall(inningsOf(cricket, side));
    if (!next) throw new ConvexError('There is no ball to undo. Correct the score instead');
    await saveCricket(ctx, match._id, withInnings(cricket, side, next));
    return null;
  },
});

/** Type in the batting side's score. Clears the ball log, which no longer adds up. */
export const correctInnings = mutation({
  args: { matchId: v.id('matches'), runs: v.number(), wickets: v.number(), balls: v.number(), period: periodValidator },
  handler: async (ctx, args) => {
    const { match, cricket } = await requireLiveCricket(ctx, args);
    const { runs, wickets, balls } = args;
    if (!isCount(runs) || !isCount(wickets, cricket.wickets) || !isCount(balls, cricket.overs * 6)) {
      throw new ConvexError(`An innings has at most ${cricket.wickets} wickets and ${cricket.overs} overs`);
    }
    const side = battingSide(cricket);
    await saveCricket(ctx, match._id, withInnings(cricket, side, { runs, wickets, balls, log: [] }));
    return null;
  },
});

/** Send the other side in to bat, or go back if that was a mistake. */
export const changeInnings = mutation({
  args: { matchId: v.id('matches'), innings: v.union(v.literal(1), v.literal(2)) },
  handler: async (ctx, args) => {
    const { match, cricket } = await requireLiveCricket(ctx, args);
    if (cricket.innings === args.innings) return null;
    if (args.innings === 1) {
      const chase = inningsOf(cricket, otherSide(cricket.first));
      if (chase.balls > 0 || chase.runs > 0) throw new ConvexError('The second innings has already started');
    }
    await saveCricket(ctx, match._id, { ...cricket, innings: args.innings });
    return null;
  },
});

/** Tear down the bracket so a fresh one can be drawn. */
export const reset = mutation({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    await clearBracketInternal(ctx, args.tournamentId);
    return null;
  },
});

// ---------------------------------------------------------------------------
// Query.
// ---------------------------------------------------------------------------

/**
 * Build the full bracket payload for rendering: meta, matches enriched with team
 * names/logos, and computed group standings. Returns null when no bracket exists
 * yet. Shared by the admin `view` query and the public `live.bracket` query so
 * both render identically — only the access check differs at the call site.
 */
export async function buildBracketView(ctx: QueryCtx, tournamentId: Id<'tournaments'>) {
  const bracket = await ctx.db
    .query('brackets')
    .withIndex('by_tournament', (q) => q.eq('tournamentId', tournamentId))
    .unique();
  if (!bracket) return null;

  const tournament = await ctx.db.get('tournaments', tournamentId);
  const scoring = rulesOf(tournament ?? {});
  const teams = await ctx.db
    .query('teams')
    .withIndex('by_tournament', (q) => q.eq('tournamentId', tournamentId))
    .take(100);
  const teamById = new Map(teams.map((t) => [t._id, t]));
  const nameOf = (id: Id<'teams'> | undefined) => (id ? (teamById.get(id)?.name ?? REMOVED_TEAM) : null);
  const logoOf = async (id: Id<'teams'> | undefined) => {
    const logoStorageId = id ? teamById.get(id)?.logoStorageId : undefined;
    return logoStorageId ? await ctx.storage.getUrl(logoStorageId) : null;
  };

  const matches = await ctx.db
    .query('matches')
    .withIndex('by_bracket', (q) => q.eq('bracketId', bracket._id))
    .take(2000);

  const enriched = (
    await Promise.all(
      matches.map(async (m) => ({
        ...m,
        teamAName: nameOf(m.teamAId),
        teamBName: nameOf(m.teamBId),
        winnerName: nameOf(m.winnerTeamId),
        teamALogo: await logoOf(m.teamAId),
        teamBLogo: await logoOf(m.teamBId),
      })),
    )
  ).sort((a, b) => a.round - b.round || a.slot - b.slot);

  // Group standings (round robin = one group at index 0).
  const groupIndexes = [...new Set(matches.filter((m) => m.stage === 'group').map((m) => m.groupIndex ?? 0))].sort(
    (a, b) => a - b,
  );
  const standings = groupIndexes.map((gi) => {
    const gm = matches.filter((m) => m.stage === 'group' && (m.groupIndex ?? 0) === gi);
    const teamIds = [...new Set(gm.flatMap((m) => [m.teamAId, m.teamBId].filter(Boolean) as Id<'teams'>[]))];
    const rows = computeStandings(teamIds, gm, scoring).map((s) => ({
      ...s,
      name: nameOf(s.teamId) ?? '—',
    }));
    return {
      groupIndex: gi,
      label: `Group ${String.fromCharCode(65 + gi)}`,
      rows,
    };
  });

  return {
    bracket: {
      _id: bracket._id,
      format: bracket.format,
      groupCount: bracket.groupCount ?? null,
      advancePerGroup: bracket.advancePerGroup ?? null,
      knockoutSeeded: bracket.knockoutSeeded ?? false,
    },
    ...scoring,
    matches: enriched,
    standings,
    teamCount: teams.length,
  };
}

/**
 * The full bracket for rendering (admin). Returns null when no bracket exists yet.
 */
export const view = query({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    return await buildBracketView(ctx, args.tournamentId);
  },
});
