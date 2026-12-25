import { ConvexError, v } from 'convex/values';
import { mutation, query, MutationCtx, QueryCtx } from './_generated/server';
import { Doc, Id } from './_generated/dataModel';
import { hasTournamentAccess, requireTournamentAccess, requireUser } from './lib/auth';
import { MAX_ON_AIR } from './lib/limits';
import { SPORTS, rulesOf, rulesProblem, rulesValidator, sportValidator, type Rules } from './lib/sports';
import { upsertUserByEmail } from './users';

function newViewerToken(): string {
  // High-entropy capability token for the /live URL.
  return `tt_${crypto.randomUUID().replace(/-/g, '')}${crypto.randomUUID().replace(/-/g, '')}`;
}

/**
 * How many teams/players a tournament has versus the minimum needed to run a
 * fair auction: every team must be able to fill its full roster, so we need at
 * least `rosterSize * teamCount` players (and at least two competing teams).
 */
async function computeReadiness(ctx: QueryCtx | MutationCtx, tournamentId: Id<'tournaments'>) {
  const tournament = await ctx.db.get('tournaments', tournamentId);
  if (!tournament) throw new ConvexError('Tournament not found');
  const teams = await ctx.db
    .query('teams')
    .withIndex('by_tournament', (q) => q.eq('tournamentId', tournamentId))
    .take(100);
  const players = await ctx.db
    .query('players')
    .withIndex('by_tournament_and_sortOrder', (q) => q.eq('tournamentId', tournamentId))
    .take(1000);
  const teamCount = teams.length;
  const playerCount = players.length;
  const requiredPlayers = tournament.rosterSize * teamCount;
  const enoughTeams = teamCount >= 2;
  const enoughPlayers = playerCount >= requiredPlayers;
  return {
    teamCount,
    playerCount,
    requiredPlayers,
    rosterSize: tournament.rosterSize,
    enoughTeams,
    enoughPlayers,
    ready: enoughTeams && enoughPlayers,
  };
}

/** Ensure exactly one auctionState row exists for a tournament, in idle phase. */
async function ensureAuctionState(ctx: MutationCtx, tournamentId: Id<'tournaments'>) {
  const existing = await ctx.db
    .query('auctionState')
    .withIndex('by_tournament', (q) => q.eq('tournamentId', tournamentId))
    .unique();
  if (!existing) {
    await ctx.db.insert('auctionState', {
      tournamentId,
      bidCount: 0,
      call: undefined,
      phase: 'idle',
    });
  }
}

/**
 * Reset a tournament's auction to a clean idle slate (creating the row if it's
 * missing). Called when going live so a lot left mid-bid in a prior session
 * never carries over — sold players and team budgets, which live on their own
 * rows, are untouched.
 */
async function resetAuctionState(ctx: MutationCtx, tournamentId: Id<'tournaments'>) {
  const existing = await ctx.db
    .query('auctionState')
    .withIndex('by_tournament', (q) => q.eq('tournamentId', tournamentId))
    .unique();
  if (existing) {
    await ctx.db.patch('auctionState', existing._id, {
      activePlayerId: undefined,
      currentBid: undefined,
      leadingTeamId: undefined,
      bidCount: 0,
      call: undefined,
      phase: 'idle',
    });
  } else {
    await ctx.db.insert('auctionState', { tournamentId, bidCount: 0, phase: 'idle' });
  }
}

/**
 * List the tournaments the caller can manage: super-admins see all, members see
 * only the ones they belong to.
 */
export const list = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    if (user.role === 'admin') {
      return await ctx.db.query('tournaments').order('desc').take(100);
    }
    const memberships = await ctx.db
      .query('tournamentMembers')
      .withIndex('by_user_and_tournament', (q) => q.eq('userId', user._id))
      .take(100);
    const tournaments = await Promise.all(memberships.map((m) => ctx.db.get('tournaments', m.tournamentId)));
    return tournaments
      .filter((t): t is Doc<'tournaments'> => t !== null)
      .sort((a, b) => b._creationTime - a._creationTime);
  },
});

/**
 * The tournament behind a link. Null if the id is wrong, the tournament is gone
 * or the caller isn't in it. They all look the same, so a link never gives away
 * that a tournament exists.
 */
export const get = query({
  args: { tournamentId: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const id = ctx.db.normalizeId('tournaments', args.tournamentId);
    if (!id || !(await hasTournamentAccess(ctx, user, id))) return null;
    return await ctx.db.get('tournaments', id);
  },
});

/** Roll up the headline counts for one tournament (teams, players, sold, spend, matches). */
async function tournamentProgress(ctx: QueryCtx, tournamentId: Id<'tournaments'>) {
  const teams = await ctx.db
    .query('teams')
    .withIndex('by_tournament', (q) => q.eq('tournamentId', tournamentId))
    .take(200);
  const players = await ctx.db
    .query('players')
    .withIndex('by_tournament_and_sortOrder', (q) => q.eq('tournamentId', tournamentId))
    .take(2000);
  const matches = await ctx.db
    .query('matches')
    .withIndex('by_tournament', (q) => q.eq('tournamentId', tournamentId))
    .take(2000);

  const sold = players.filter((p) => p.status === 'sold');
  const playable = matches.filter((m) => m.teamAId && m.teamBId);
  return {
    teamCount: teams.length,
    playerCount: players.length,
    soldCount: sold.length,
    poolCount: players.filter((p) => p.status === 'available').length,
    unsoldCount: players.filter((p) => p.status === 'unsold').length,
    spent: sold.reduce((s, p) => s + (p.soldPrice ?? 0), 0),
    matchCount: matches.length,
    playableCount: playable.length,
    finalsCount: playable.filter((m) => m.status === 'done').length,
    liveMatchCount: matches.filter((m) => m.isLive).length,
  };
}

/** The set of tournaments the caller manages, each with headline counts for the dashboard. */
export const dashboard = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    let tournaments: Doc<'tournaments'>[];
    if (user.role === 'admin') {
      tournaments = await ctx.db.query('tournaments').order('desc').take(100);
    } else {
      const memberships = await ctx.db
        .query('tournamentMembers')
        .withIndex('by_user_and_tournament', (q) => q.eq('userId', user._id))
        .take(100);
      const loaded = await Promise.all(memberships.map((m) => ctx.db.get('tournaments', m.tournamentId)));
      tournaments = loaded
        .filter((t): t is Doc<'tournaments'> => t !== null)
        .sort((a, b) => b._creationTime - a._creationTime);
    }
    return await Promise.all(
      tournaments.map(async (t) => ({
        ...t,
        ...(await tournamentProgress(ctx, t._id)),
      })),
    );
  },
});

/** Tournaments on air now. One more than the limit is enough to tell if it is full. */
async function loadOnAir(ctx: QueryCtx | MutationCtx) {
  return await ctx.db
    .query('tournaments')
    .withIndex('by_status', (q) => q.eq('status', 'live'))
    .take(MAX_ON_AIR + 1);
}

/** Throws when every place on air is taken. `except` is the one asking for a place. */
async function requirePlaceOnAir(ctx: MutationCtx, except?: Id<'tournaments'>) {
  const others = (await loadOnAir(ctx)).filter((t) => t._id !== except);
  if (others.length >= MAX_ON_AIR) {
    throw new ConvexError(`${MAX_ON_AIR} tournaments are already on air. Finish one of them first`);
  }
}

/**
 * Whether there is room for another tournament on air, and which ones the
 * caller could finish to make some. Tournaments they don't run are only
 * counted, since members can't see those.
 */
export const onAir = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const live = await loadOnAir(ctx);
    const mine = [];
    for (const t of live) {
      const membership =
        user.role === 'admin' ||
        (await ctx.db
          .query('tournamentMembers')
          .withIndex('by_user_and_tournament', (q) => q.eq('userId', user._id).eq('tournamentId', t._id))
          .unique());
      if (membership) mine.push({ _id: t._id, name: t.name, ...(await tournamentProgress(ctx, t._id)) });
    }
    return { full: live.length >= MAX_ON_AIR, mine, othersCount: live.length - mine.length };
  },
});

/** Headline counts for a single tournament workspace (caller must have access). */
export const progress = query({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    return await tournamentProgress(ctx, args.tournamentId);
  },
});

// Sensible starting points so a new tournament can be created from just a name,
// then fine-tuned in its setup screen.
const DEFAULTS = {
  defaultBudget: 10000,
  minBidIncrement: 100,
  minBid: 100,
} as const;

function checkScoring(rules: Rules | undefined, winPoints: number | undefined) {
  const problem = rules && rulesProblem(rules);
  if (problem) throw new ConvexError(problem);
  if (winPoints !== undefined && !(Number.isInteger(winPoints) && winPoints >= 1 && winPoints <= 10)) {
    throw new ConvexError('Points for a win must be a whole number from 1 to 10');
  }
}

const formatValidator = v.union(
  v.literal('single_elimination'),
  v.literal('round_robin'),
  v.literal('double_round_robin'),
  v.literal('groups_knockout'),
);

export const create = mutation({
  args: {
    name: v.string(),
    sport: v.optional(sportValidator),
    rules: v.optional(rulesValidator),
    format: v.optional(formatValidator),
    defaultBudget: v.optional(v.number()),
    rosterSize: v.optional(v.number()),
    minBidIncrement: v.optional(v.number()),
    minBid: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    checkScoring(args.rules, undefined);
    await requirePlaceOnAir(ctx);
    const sport = args.sport ?? 'other';
    const tournamentId = await ctx.db.insert('tournaments', {
      name: args.name,
      sport,
      rules: args.rules ?? SPORTS[sport].rules,
      winPoints: SPORTS[sport].winPoints,
      status: 'draft',
      format: args.format ?? 'round_robin',
      viewerToken: newViewerToken(),
      defaultBudget: args.defaultBudget ?? DEFAULTS.defaultBudget,
      rosterSize: args.rosterSize ?? SPORTS[sport].squad,
      minBidIncrement: args.minBidIncrement ?? DEFAULTS.minBidIncrement,
      minBid: args.minBid ?? DEFAULTS.minBid,
      createdBy: user._id,
    });
    await ensureAuctionState(ctx, tournamentId);
    // The creator becomes a member so they can see/edit what they created.
    await ctx.db.insert('tournamentMembers', {
      tournamentId,
      userId: user._id,
      addedBy: user._id,
    });
    return tournamentId;
  },
});

export const update = mutation({
  args: {
    tournamentId: v.id('tournaments'),
    name: v.optional(v.string()),
    sport: v.optional(sportValidator),
    rules: v.optional(rulesValidator),
    winPoints: v.optional(v.number()),
    format: v.optional(formatValidator),
    defaultBudget: v.optional(v.number()),
    rosterSize: v.optional(v.number()),
    minBidIncrement: v.optional(v.number()),
    minBid: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const tournament = await ctx.db.get('tournaments', args.tournamentId);
    if (!tournament) throw new ConvexError('Tournament not found');

    const { tournamentId, ...patch } = args;
    const fields = Object.fromEntries(Object.entries(patch).filter(([, val]) => val !== undefined));

    checkScoring(args.rules, args.winPoints);
    // Sets can't be turned into goals, so the kind of scoring is fixed once a
    // match has started. Limits such as overs or best-of can still change.
    const { rules } = rulesOf(tournament);
    const nextRules = rulesOf({ ...tournament, ...fields }).rules;
    if (nextRules.kind !== rules.kind) {
      const matches = await ctx.db
        .query('matches')
        .withIndex('by_tournament', (q) => q.eq('tournamentId', tournamentId))
        .take(2000);
      if (matches.some((m) => !m.isBye && (m.isLive || m.status === 'done'))) {
        throw new ConvexError('Scores are already in, so the scoring can’t change. Delete the matches first');
      }
    }

    // Changing the per-team budget shifts every existing team's current balance
    // by the same delta (raise it and everyone gains headroom; lower it and
    // everyone loses some). A decrease that would push any team's balance below
    // zero is rejected — we never silently drive a team negative.
    if (args.defaultBudget !== undefined && args.defaultBudget !== tournament.defaultBudget) {
      const delta = args.defaultBudget - tournament.defaultBudget;
      const teams = await ctx.db
        .query('teams')
        .withIndex('by_tournament', (q) => q.eq('tournamentId', tournamentId))
        .take(100);
      if (delta < 0) {
        const tightest = teams.reduce<Doc<'teams'> | null>(
          (min, t) => (min === null || t.remainingBudget < min.remainingBudget ? t : min),
          null,
        );
        if (tightest && tightest.remainingBudget + delta < 0) {
          throw new ConvexError(
            `Can't lower the budget by ${-delta}: ${tightest.name} only has ${tightest.remainingBudget} left. ` +
              `Reduce by at most ${tightest.remainingBudget}.`,
          );
        }
      }
      for (const t of teams) {
        await ctx.db.patch('teams', t._id, { remainingBudget: t.remainingBudget + delta });
      }
    }

    await ctx.db.patch('tournaments', tournamentId, fields);
    return null;
  },
});

/** Readiness check for going live: team/player counts vs the roster minimum. */
export const liveReadiness = query({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    return await computeReadiness(ctx, args.tournamentId);
  },
});

/** Put this tournament on air, if there is a place. See `MAX_ON_AIR`. */
export const setLive = mutation({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const readiness = await computeReadiness(ctx, args.tournamentId);
    if (!readiness.enoughTeams) {
      throw new ConvexError('Add at least two teams before going live');
    }
    if (!readiness.enoughPlayers) {
      throw new ConvexError(
        `Not enough players: ${readiness.playerCount}/${readiness.requiredPlayers} needed ` +
          `(roster ${readiness.rosterSize} × ${readiness.teamCount} teams)`,
      );
    }
    await requirePlaceOnAir(ctx, args.tournamentId);
    await ctx.db.patch('tournaments', args.tournamentId, { status: 'live' });
    // Resuming from a pause keeps the auction exactly as it was; only a genuine
    // first go-live (nothing sold yet) clears out any stale mid-bid lot.
    const anySold = await ctx.db
      .query('players')
      .withIndex('by_tournament_and_status', (q) => q.eq('tournamentId', args.tournamentId).eq('status', 'sold'))
      .first();
    if (anySold) {
      await ensureAuctionState(ctx, args.tournamentId);
    } else {
      await resetAuctionState(ctx, args.tournamentId);
    }
    return null;
  },
});

/**
 * Take a live tournament off air without ending it. Status drops back to
 * `draft` so the public live screen stops showing it, but every sold player,
 * team budget and match result stays put — pressing "Go live" again resumes
 * exactly where things left off.
 */
export const pause = mutation({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const tournament = await ctx.db.get('tournaments', args.tournamentId);
    if (!tournament) throw new ConvexError('Tournament not found');
    if (tournament.status === 'live') {
      await ctx.db.patch('tournaments', args.tournamentId, { status: 'draft' });
    }
    return null;
  },
});

export const complete = mutation({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    await ctx.db.patch('tournaments', args.tournamentId, { status: 'completed' });
    return null;
  },
});

export const regenerateViewerToken = mutation({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const token = newViewerToken();
    await ctx.db.patch('tournaments', args.tournamentId, { viewerToken: token });
    return token;
  },
});

// ---------------------------------------------------------------------------
// Tournament membership — who can see/edit this tournament
// ---------------------------------------------------------------------------

/** List the members of a tournament (caller must have access). */
export const listMembers = query({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const memberships = await ctx.db
      .query('tournamentMembers')
      .withIndex('by_tournament', (q) => q.eq('tournamentId', args.tournamentId))
      .take(200);
    const tournament = await ctx.db.get('tournaments', args.tournamentId);
    return await Promise.all(
      memberships.map(async (m) => {
        const user = await ctx.db.get('users', m.userId);
        return {
          membershipId: m._id,
          userId: m.userId,
          email: user?.email ?? '(removed)',
          name: user?.name ?? null,
          role: user?.role ?? 'member',
          pending: user ? !user.tokenIdentifier : false,
          isCreator: tournament?.createdBy === m.userId,
        };
      }),
    );
  },
});

/**
 * Add a member to a tournament by email so they can edit it. Anyone with access
 * to the tournament (super-admin or an existing member) may add others. If the
 * email isn't a portal user yet it's invited as a `member` (granting login).
 */
export const addMember = mutation({
  args: { tournamentId: v.id('tournaments'), email: v.string() },
  handler: async (ctx, args) => {
    const caller = await requireTournamentAccess(ctx, args.tournamentId);
    // Someone who already has an account keeps their role: adding an admin here
    // must not turn them into a member.
    const user = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', args.email.trim().toLowerCase()))
      .unique();
    const userId = user?._id ?? (await upsertUserByEmail(ctx, args.email, 'member', caller._id));
    const existing = await ctx.db
      .query('tournamentMembers')
      .withIndex('by_user_and_tournament', (q) => q.eq('userId', userId).eq('tournamentId', args.tournamentId))
      .unique();
    if (existing) return existing._id;
    return await ctx.db.insert('tournamentMembers', {
      tournamentId: args.tournamentId,
      userId,
      addedBy: caller._id,
    });
  },
});

/** Remove a member from a tournament (caller must have access). */
export const removeMember = mutation({
  args: { tournamentId: v.id('tournaments'), userId: v.id('users') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const tournament = await ctx.db.get('tournaments', args.tournamentId);
    if (tournament?.createdBy === args.userId) {
      throw new ConvexError('The tournament creator cannot be removed');
    }
    const membership = await ctx.db
      .query('tournamentMembers')
      .withIndex('by_user_and_tournament', (q) => q.eq('userId', args.userId).eq('tournamentId', args.tournamentId))
      .unique();
    if (membership) await ctx.db.delete('tournamentMembers', membership._id);
    return null;
  },
});
