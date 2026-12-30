import { ConvexError, v, type Infer } from 'convex/values';
import { Doc, Id } from '../_generated/dataModel';
import { MutationCtx } from '../_generated/server';
import { requireTournamentAccess } from './auth';
import { cricketValidator, currentPeriod, setValidator, setsWon, type Cricket, type SetScore } from './scoring';

/** The teams somebody saw when they acted, in case a change to the group tables has swapped them since. */
export const teamsValidator = v.object({ a: v.optional(v.id('teams')), b: v.optional(v.id('teams')) });

export function checkTeams(match: Doc<'matches'>, seen: Infer<typeof teamsValidator> | undefined) {
  if (seen && (seen.a !== match.teamAId || seen.b !== match.teamBId)) {
    throw new ConvexError('The teams in this match have changed. Check who is playing and try again');
  }
}

/**
 * The set or innings somebody saw when they tapped. A tap can arrive after somebody else has moved the match on.
 * Pages opened before this existed don't send it.
 */
export const periodValidator = v.optional(v.number());

export function checkPeriod(match: Doc<'matches'>, seen: number | undefined) {
  const current = currentPeriod(match);
  if (seen === undefined || current === undefined || seen === current) return;
  const nameOf = (period: number) => {
    if (!match.cricket) return `set ${period}`;
    return period === 1 ? 'the first innings' : 'the second innings';
  };
  throw new ConvexError(`This match is now in ${nameOf(current)}, so your change to ${nameOf(seen)} wasn’t saved`);
}

export const isCount = (n: number, max = 9999) => Number.isInteger(n) && n >= 0 && n <= max;

export const resultValidator = v.union(
  v.object({ kind: v.literal('points'), a: v.number(), b: v.number() }),
  v.object({ kind: v.literal('sets'), sets: v.array(setValidator) }),
  v.object({ kind: v.literal('innings'), cricket: cricketValidator }),
);

/** Check a result and turn it into the fields stored on the match. */
export function readResult(result: Infer<typeof resultValidator>): {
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

type Tap = { matchId: Id<'matches'>; period?: number };

/** Load a match the caller may score, rejecting ones that can't be played now or have moved on since the tap. */
export async function requireScorableMatch(ctx: MutationCtx, args: Tap) {
  const match = await ctx.db.get('matches', args.matchId);
  if (!match) throw new ConvexError('Match not found');
  await requireTournamentAccess(ctx, match.tournamentId);
  if (!match.teamAId || !match.teamBId) throw new ConvexError('Both teams must be decided first');
  if (match.status === 'done') throw new ConvexError('This match is already finished');
  checkPeriod(match, args.period);
  return match;
}

export async function requireLiveMatch(ctx: MutationCtx, args: Tap) {
  const match = await requireScorableMatch(ctx, args);
  if (!match.isLive) throw new ConvexError('Start the match first');
  return match;
}

export async function requireLiveCricket(ctx: MutationCtx, args: Tap) {
  const match = await requireLiveMatch(ctx, args);
  if (!match.cricket) throw new ConvexError('This match is not being scored in overs');
  return { match, cricket: match.cricket };
}
