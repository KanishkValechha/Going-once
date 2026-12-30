import { ConvexError, v } from 'convex/values';
import { mutation, query, MutationCtx } from './_generated/server';
import { Doc, Id } from './_generated/dataModel';
import { requireTournamentAccess } from './lib/auth';
import { buildBracketView } from './lib/bracketView';
import { buildKnockoutShells, buildRoundRobin, clearBracketInternal } from './lib/draw';
import { applyKnockoutResult, fillKnockout, seedKnockout, type KnockoutChange } from './lib/knockout';
import {
  EMPTY_INNINGS,
  addBall,
  battingSide,
  changeLastSet,
  clampScore,
  endsMatch,
  inningsOf,
  isInningsOver,
  otherSide,
  setsWon,
  sideValidator,
  undoBall,
  withInnings,
  type Cricket,
  type Side,
} from './lib/scoring';
import {
  checkPeriod,
  checkTeams,
  isCount,
  periodValidator,
  readResult,
  requireLiveCricket,
  requireLiveMatch,
  requireScorableMatch,
  resultValidator,
  teamsValidator,
} from './lib/scoringChecks';
import { groupName, nextPow2, orderedQualifierLabels, shuffle } from './lib/seeding';
import { rulesOf } from './lib/sports';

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
      const label = groupName(g);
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

/** Tear down the bracket so a fresh one can be drawn. */
export const reset = mutation({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    await clearBracketInternal(ctx, args.tournamentId);
    return null;
  },
});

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
