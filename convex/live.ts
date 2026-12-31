import { v } from 'convex/values';
import { query, QueryCtx } from './_generated/server';
import { Doc, Id } from './_generated/dataModel';
import { resolveViewer } from './lib/viewer';
import { getCurrentUser } from './lib/auth';
import { buildBracketView } from './lib/bracketView';
import { rulesOf } from './lib/sports';
import { computeStandings } from './lib/standings';
import { REMOVED_TEAM } from './lib/teams';

/**
 * Public, token-gated lifecycle for the live client. Derives which stage a
 * tournament is in so the viewer screen can switch between the auction, the
 * matches/leaderboard, and the final champion — and keep showing results until
 * the event is closed. Mirrors the admin-side derivation; no auth required.
 */

type Phase = 'auction' | 'matches' | 'completed' | 'invalid';

/** Champion name once a tournament is complete, else null. */
function computeChampion(
  format: Doc<'brackets'>['format'],
  matches: Doc<'matches'>[],
  teamById: Map<Id<'teams'>, Doc<'teams'>>,
  winPoints: number,
): string | null {
  const nameOf = (id?: Id<'teams'>) => (id ? (teamById.get(id)?.name ?? REMOVED_TEAM) : null);
  if (format === 'round_robin' || format === 'double_round_robin') {
    const group = matches.filter((m) => m.stage === 'group');
    const table = computeStandings(group, { winPoints });
    return table.length > 0 && table[0].played > 0 ? nameOf(table[0].teamId) : null;
  }
  // Knockout & groups+knockout: the final is the highest-round knockout match.
  const knockout = matches.filter((m) => m.stage === 'knockout');
  if (knockout.length === 0) return null;
  const maxRound = Math.max(...knockout.map((m) => m.round));
  const final = knockout.find((m) => m.round === maxRound);
  return final?.status === 'done' ? nameOf(final.winnerTeamId) : null;
}

/**
 * A bracket whose playable matches are all done is `completed`; any matches at
 * all is `matches`; otherwise `auction`.
 */
function phaseOf(matches: Pick<Doc<'matches'>, 'teamAId' | 'teamBId' | 'status'>[]): Phase {
  const playable = matches.filter((m) => m.teamAId && m.teamBId);
  if (playable.length > 0 && playable.every((m) => m.status === 'done')) return 'completed';
  return matches.length > 0 ? 'matches' : 'auction';
}

async function loadMatches(ctx: QueryCtx, tournamentId: Id<'tournaments'>) {
  return await ctx.db
    .query('matches')
    .withIndex('by_tournament', (q) => q.eq('tournamentId', tournamentId))
    .take(2000);
}

/**
 * The stage, the tournament name and (when finished) the champion, for the link's
 * preview. An open page takes the stage from `bracket`: following this as well
 * would run twice as much for every viewer on every point. Pages opened before
 * the deploy still do.
 */
export const phase = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const tournament = await resolveViewer(ctx, args.token);
    if (!tournament) return { phase: 'invalid' as Phase };

    const matches = await loadMatches(ctx, tournament._id);
    const phase = phaseOf(matches);

    let champion: string | null = null;
    if (phase === 'completed') {
      const bracket = await ctx.db
        .query('brackets')
        .withIndex('by_tournament', (q) => q.eq('tournamentId', tournament._id))
        .unique();
      if (bracket) {
        const teams = await ctx.db
          .query('teams')
          .withIndex('by_tournament', (q) => q.eq('tournamentId', tournament._id))
          .take(100);
        champion = computeChampion(
          bracket.format,
          matches,
          new Map(teams.map((t) => [t._id, t])),
          rulesOf(tournament).winPoints,
        );
      }
    }

    return {
      phase,
      tournamentName: tournament.name,
      sport: rulesOf(tournament).sport,
      status: tournament.status,
      champion,
    };
  },
});

/**
 * Token-gated equivalent of `bracket.view` — enriched matches and league/group
 * standings for the live client's Matches and Table tabs — with the stage and
 * the tournament's own details, which are there before any matches are drawn.
 */
export const bracket = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const tournament = await resolveViewer(ctx, args.token);
    if (!tournament) return { valid: false as const };
    const data = await buildBracketView(ctx, tournament._id);
    const info = {
      valid: true as const,
      phase: phaseOf(data?.matches ?? []),
      tournamentName: tournament.name,
      sport: rulesOf(tournament).sport,
      status: tournament.status,
    };
    return data ? { ...info, ...data } : { ...info, bracket: null };
  },
});

/**
 * If the person watching a live link is signed in and may edit this tournament,
 * return its id so the live screen can offer scoring controls. Everyone else —
 * including signed-out viewers — gets null. The mutations enforce access again.
 */
export const scorerAccess = query({
  args: { token: v.string() },
  handler: async (ctx, args): Promise<Id<'tournaments'> | null> => {
    const tournament = await resolveViewer(ctx, args.token);
    if (!tournament) return null;
    const user = await getCurrentUser(ctx);
    if (!user) return null;
    if (user.role === 'admin') return tournament._id;
    const membership = await ctx.db
      .query('tournamentMembers')
      .withIndex('by_user_and_tournament', (q) => q.eq('userId', user._id).eq('tournamentId', tournament._id))
      .unique();
    return membership ? tournament._id : null;
  },
});
