import { ConvexError, v } from 'convex/values';
import { mutation, query, QueryCtx, MutationCtx } from './_generated/server';
import { Doc, Id } from './_generated/dataModel';
import { requireTournamentAccess } from './lib/auth';
import { budgetStatus, canTeamAfford, isSquadFull, maxAffordableBid, playerMinBid } from './lib/budget';
import { captainInTheWay, listCaptains, otherCaptain } from './lib/captains';
import { nextBid } from './lib/increment';
import { refundTeam } from './lib/players';
import { resolveViewer } from './lib/viewer';

/**
 * The bids that still count on a player's current lot, newest first. Undone bids
 * don't, and neither do bids from a team that has since been removed.
 *
 * A player who was up before may still have bids from that lot. The current one
 * has exactly one bid for each number up to `bidCount`, and it is the newest.
 */
async function latestBids(ctx: QueryCtx | MutationCtx, playerId: Id<'players'>, bidCount: number, limit: number) {
  const bids: Doc<'bids'>[] = [];
  let seq: number | null = null;
  for await (const b of ctx.db
    .query('bids')
    .withIndex('by_player_and_seq', (q) => q.eq('playerId', playerId).lte('seq', bidCount))
    .order('desc')) {
    if (b.seq === seq) continue;
    seq = b.seq;
    if (b.undone || !(await ctx.db.get('teams', b.teamId))) continue;
    bids.push(b);
    if (bids.length === limit) break;
  }
  return bids;
}

/** The auction state, with the standing bid moved off a team that no longer exists. */
export async function getState(ctx: QueryCtx | MutationCtx, tournamentId: Id<'tournaments'>) {
  const state = await ctx.db
    .query('auctionState')
    .withIndex('by_tournament', (q) => q.eq('tournamentId', tournamentId))
    .unique();
  if (!state?.leadingTeamId || (await ctx.db.get('teams', state.leadingTeamId))) return state;
  // A removed team can't lead. `teams.remove` refuses to remove the leader, but
  // undo used to be able to bring one back.
  const [standing] = state.activePlayerId ? await latestBids(ctx, state.activePlayerId, state.bidCount, 1) : [];
  return { ...state, currentBid: standing?.amount, leadingTeamId: standing?.teamId, call: undefined };
}

async function requireState(ctx: MutationCtx, tournamentId: Id<'tournaments'>) {
  const state = await getState(ctx, tournamentId);
  if (!state) throw new ConvexError('Auction state not initialized for this tournament');
  return state;
}

type AuctionState = NonNullable<Awaited<ReturnType<typeof getState>>>;

/**
 * Resolve the player genuinely on the block. The invariant we enforce here is
 * `phase === 'bidding'` ⟺ a real, still-existing active player. If a lot was
 * left mid-bid in a prior session, or the active player was deleted out from
 * under the state, `activePlayerId` may dangle — in that case the auction is
 * treated as idle so a stale row can never strand the console or show a phantom
 * bid on the live screen.
 */
async function activeLot(ctx: QueryCtx | MutationCtx, state: AuctionState) {
  if (state.phase !== 'bidding' || !state.activePlayerId) return null;
  return await ctx.db.get('players', state.activePlayerId);
}

/**
 * The player currently shown on screen — either being bid on (`bidding`) or
 * just resolved and awaiting the auctioneer's "Next" (`result`). Returns null
 * (idle) if the active player dangles, mirroring `activeLot`'s safety, or if
 * their sale was reversed and they are back in the pool.
 */
async function displayedLot(ctx: QueryCtx | MutationCtx, state: AuctionState) {
  if ((state.phase !== 'bidding' && state.phase !== 'result') || !state.activePlayerId) return null;
  const player = await ctx.db.get('players', state.activePlayerId);
  return state.phase === 'result' && player?.status === 'available' ? null : player;
}

// ---------------------------------------------------------------------------
// Admin: auction control console
// ---------------------------------------------------------------------------

/**
 * Forget a player's bids from an earlier lot. Called whenever they come up, so
 * undo and reopen only ever see bids from the current lot. This happens at the
 * start of a lot, not the end, because `reopenLot` still needs the bids of one
 * that was just resolved. Bids are entered by hand, so there are only ever a
 * few per player.
 */
async function clearOldBids(ctx: MutationCtx, playerId: Id<'players'>) {
  for await (const b of ctx.db.query('bids').withIndex('by_player_and_seq', (q) => q.eq('playerId', playerId))) {
    await ctx.db.delete('bids', b._id);
  }
}

/** Put a player into active bidding. Rejected if a lot is already live. */
export const selectPlayer = mutation({
  args: { tournamentId: v.id('tournaments'), playerId: v.id('players') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const state = await requireState(ctx, args.tournamentId);
    if (await activeLot(ctx, state)) throw new ConvexError('Finish the current lot before selecting another');
    const player = await ctx.db.get('players', args.playerId);
    if (!player || player.tournamentId !== args.tournamentId) throw new ConvexError('Player not found');
    if (player.status === 'sold') throw new ConvexError('Player already sold');

    await clearOldBids(ctx, player._id);
    await ctx.db.patch('auctionState', state._id, {
      activePlayerId: args.playerId,
      currentBid: undefined,
      leadingTeamId: undefined,
      bidCount: 0,
      call: undefined,
      phase: 'bidding',
    });
    return null;
  },
});

/**
 * Reveal the next player to auction and put them straight on the block. Picks a
 * random player still in the pool; once a full pass is done (no `available`
 * players left) every `unsold` player is recycled into a fresh round
 * automatically, so the auctioneer just keeps pressing "Next" until nothing
 * remains. Returns `{ revealed: false }` and goes idle when the pool is empty.
 */
export const revealNextPlayer = mutation({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const state = await requireState(ctx, args.tournamentId);
    if (await activeLot(ctx, state)) throw new ConvexError('Finish the current lot before revealing the next');

    let pool = await ctx.db
      .query('players')
      .withIndex('by_tournament_and_status', (q) => q.eq('tournamentId', args.tournamentId).eq('status', 'available'))
      .take(1000);

    // End of the round: bring every unsold player back for another pass so they
    // come up again without the auctioneer hand-picking them.
    if (pool.length === 0) {
      const unsold = await ctx.db
        .query('players')
        .withIndex('by_tournament_and_status', (q) => q.eq('tournamentId', args.tournamentId).eq('status', 'unsold'))
        .take(1000);
      for (const p of unsold) {
        await ctx.db.patch('players', p._id, { status: 'available' });
      }
      pool = unsold;
    }

    if (pool.length === 0) {
      // Nothing left to auction — fall back to an idle slate.
      await ctx.db.patch('auctionState', state._id, {
        activePlayerId: undefined,
        currentBid: undefined,
        leadingTeamId: undefined,
        bidCount: 0,
        call: undefined,
        phase: 'idle',
      });
      return { revealed: false as const };
    }

    const pick = pool[Math.floor(Math.random() * pool.length)];
    await clearOldBids(ctx, pick._id);
    await ctx.db.patch('auctionState', state._id, {
      activePlayerId: pick._id,
      currentBid: undefined,
      leadingTeamId: undefined,
      bidCount: 0,
      call: undefined,
      phase: 'bidding',
    });
    return { revealed: true as const };
  },
});

/**
 * Register a bid for a team. The amount is computed server-side (never trusted
 * from the client). `expectedBidCount` guards against double-fired clicks: if it
 * doesn't match the current count, the call is a no-op. Only `auctionState` and
 * an appended `bids` row are written — the hot path never touches teams/players.
 */
export const placeBid = mutation({
  args: {
    tournamentId: v.id('tournaments'),
    teamId: v.id('teams'),
    overrideAmount: v.optional(v.number()),
    expectedBidCount: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const state = await requireState(ctx, args.tournamentId);
    const player = await activeLot(ctx, state);
    if (!player) {
      throw new ConvexError('No active lot to bid on');
    }
    // Idempotency guard: a stale/duplicate click is silently ignored.
    if (args.expectedBidCount !== undefined && args.expectedBidCount !== state.bidCount) {
      return { ignored: true as const, currentBid: state.currentBid, bidCount: state.bidCount };
    }

    const tournament = await ctx.db.get('tournaments', args.tournamentId);
    if (!tournament) throw new ConvexError('Tournament missing');

    const openingBid = playerMinBid(tournament, player);
    let amount: number;
    if (args.overrideAmount !== undefined) {
      const floor = state.currentBid ?? openingBid;
      if (state.currentBid === undefined ? args.overrideAmount < floor : args.overrideAmount <= floor) {
        throw new ConvexError('Override must exceed the current bid');
      }
      amount = args.overrideAmount;
    } else {
      amount = nextBid(state.currentBid, openingBid, tournament.minBidIncrement);
    }

    // Hard limit: a team may not bid past what it can pay while still affording
    // the minimum for its remaining roster slots. Rejected before any write.
    const team = await ctx.db.get('teams', args.teamId);
    if (!team || team.tournamentId !== args.tournamentId) throw new ConvexError('Team not found');
    if (!canTeamAfford(team, tournament, amount)) {
      throw new ConvexError(
        isSquadFull(team, tournament)
          ? `${team.name} have no place left in their squad. Take a bid from another team.`
          : 'Team cannot afford this bid given its remaining roster slots',
      );
    }
    const captain = await captainInTheWay(ctx, player, team._id);
    if (captain) {
      throw new ConvexError(`${team.name} already have a captain, ${captain.name}. Take a bid from another team.`);
    }

    const newBidCount = state.bidCount + 1;
    await ctx.db.patch('auctionState', state._id, {
      currentBid: amount,
      leadingTeamId: args.teamId,
      bidCount: newBidCount,
      call: undefined,
    });
    await ctx.db.insert('bids', {
      tournamentId: args.tournamentId,
      playerId: player._id,
      teamId: args.teamId,
      amount,
      seq: newBidCount,
      undone: false,
    });
    return { ignored: false as const, currentBid: amount, bidCount: newBidCount };
  },
});

/** Undo the most recent bid that still counts on the active lot. */
export const undoBid = mutation({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const state = await requireState(ctx, args.tournamentId);
    const player = await activeLot(ctx, state);
    if (!player) return null;

    const [last, previous] = await latestBids(ctx, player._id, state.bidCount, 2);
    if (!last) return null;

    await ctx.db.patch('bids', last._id, { undone: true });
    await ctx.db.patch('auctionState', state._id, {
      currentBid: previous?.amount,
      leadingTeamId: previous?.teamId,
      call: undefined,
    });
    return null;
  },
});

/**
 * Announce "going once" (1) or "going twice" (2) on the standing bid, or clear
 * the announcement (null). The live screen mirrors it. `expectedBidCount` drops
 * a call that raced with a fresh bid, so a new leader is never called early.
 */
export const setCall = mutation({
  args: {
    tournamentId: v.id('tournaments'),
    call: v.union(v.literal(1), v.literal(2), v.null()),
    expectedBidCount: v.number(),
  },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const state = await requireState(ctx, args.tournamentId);
    if (!(await activeLot(ctx, state))) throw new ConvexError('No active lot');
    if (args.expectedBidCount !== state.bidCount) return null;
    if (args.call !== null && !state.leadingTeamId) throw new ConvexError('No bids placed yet');
    // Save the leader being called too: `getState` may have just replaced a removed one.
    await ctx.db.patch('auctionState', state._id, {
      currentBid: state.currentBid,
      leadingTeamId: state.leadingTeamId,
      call: args.call ?? undefined,
    });
    return null;
  },
});

/** Sell the active lot to the leading team. Atomically deducts budget and enforces the hard cap. */
export const markSold = mutation({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const state = await requireState(ctx, args.tournamentId);
    const player = await activeLot(ctx, state);
    if (!player) throw new ConvexError('No active lot');
    if (!state.leadingTeamId || state.currentBid === undefined) {
      throw new ConvexError('No bids placed — mark unsold instead');
    }

    // This sale replaces any team they already had, so only one team ever pays.
    // Refund before reading the winner, which may be that same team.
    await refundTeam(ctx, player);
    const team = await ctx.db.get('teams', state.leadingTeamId);
    const tournament = await ctx.db.get('tournaments', args.tournamentId);
    if (!team || !tournament) throw new ConvexError('Auction data missing');
    if (!canTeamAfford(team, tournament, state.currentBid)) {
      throw new ConvexError(
        (isSquadFull(team, tournament)
          ? `${team.name} have no place left in their squad. `
          : `${team.name} can’t pay ${state.currentBid.toLocaleString('en-US')} and still fill their squad. `) +
          'Undo the bid or mark the player unsold.',
      );
    }
    const captain = await captainInTheWay(ctx, player, team._id);
    if (captain) {
      throw new ConvexError(
        `${team.name} already have a captain, ${captain.name}. Undo the bid or mark the player unsold.`,
      );
    }

    await ctx.db.patch('players', player._id, {
      status: 'sold',
      soldToTeamId: team._id,
      soldPrice: state.currentBid,
    });
    await ctx.db.patch('teams', team._id, {
      remainingBudget: team.remainingBudget - state.currentBid,
      playersWon: team.playersWon + 1,
    });
    // Hold the resolved player on screen (sale info lives on the player doc)
    // until the auctioneer advances with `nextLot`.
    await ctx.db.patch('auctionState', state._id, {
      currentBid: undefined,
      leadingTeamId: undefined,
      bidCount: 0,
      call: undefined,
      phase: 'result',
    });
    return null;
  },
});

/** Mark the active lot unsold. The player stays on screen until the next lot. */
export const markUnsold = mutation({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const state = await requireState(ctx, args.tournamentId);
    const player = await activeLot(ctx, state);
    if (!player) throw new ConvexError('No active lot');
    // As in `markSold`: nobody pays for a player who went unsold.
    await refundTeam(ctx, player);
    await ctx.db.patch('players', player._id, { status: 'unsold', soldToTeamId: undefined, soldPrice: undefined });
    await ctx.db.patch('auctionState', state._id, {
      currentBid: undefined,
      leadingTeamId: undefined,
      bidCount: 0,
      call: undefined,
      phase: 'result',
    });
    return null;
  },
});

/**
 * Clear a resolved lot and return to the picker (idle). Called by the console's
 * "Next player" flow when the auctioneer wants to choose the next lot manually.
 */
export const nextLot = mutation({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const state = await requireState(ctx, args.tournamentId);
    if (state.phase !== 'result') return null;
    await ctx.db.patch('auctionState', state._id, {
      activePlayerId: undefined,
      currentBid: undefined,
      leadingTeamId: undefined,
      bidCount: 0,
      call: undefined,
      phase: 'idle',
    });
    return null;
  },
});

/**
 * Step a just-resolved lot (result phase) back into live bidding so the
 * auctioneer can correct the winning team or amount. A sale is reversed (team
 * refunded, player returned to the pool) and the bid state is rebuilt from the
 * surviving bid history, so the leader/amount and bid counter resume where they
 * left off (undo, override, then re-sell as needed).
 */
export const reopenLot = mutation({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const state = await requireState(ctx, args.tournamentId);
    if (state.phase !== 'result' || !state.activePlayerId) {
      throw new ConvexError('No resolved lot to reopen');
    }
    const player = await ctx.db.get('players', state.activePlayerId);
    if (!player) throw new ConvexError('Player not found');

    // Reverse a completed sale: refund the buyer and free the roster slot.
    if (player.status === 'sold' && player.soldToTeamId && player.soldPrice !== undefined) {
      const team = await ctx.db.get('teams', player.soldToTeamId);
      if (team) {
        await ctx.db.patch('teams', team._id, {
          remainingBudget: team.remainingBudget + player.soldPrice,
          playersWon: Math.max(0, team.playersWon - 1),
        });
      }
    }
    await ctx.db.patch('players', player._id, {
      status: 'available',
      soldToTeamId: undefined,
      soldPrice: undefined,
    });

    // Rebuild the bidding state from the bid history. The counter resumes from
    // the newest bid of all, even one that no longer counts, so it never repeats.
    const newest = await ctx.db
      .query('bids')
      .withIndex('by_player_and_seq', (q) => q.eq('playerId', player._id))
      .order('desc')
      .first();
    const bidCount = newest?.seq ?? 0;
    const [standing] = await latestBids(ctx, player._id, bidCount, 1);

    await ctx.db.patch('auctionState', state._id, {
      activePlayerId: player._id,
      currentBid: standing?.amount,
      leadingTeamId: standing?.teamId,
      bidCount,
      call: undefined,
      phase: 'bidding',
    });
    return null;
  },
});

/** Reverse a completed sale: refund the team and return the player to the pool. */
export const undoSold = mutation({
  args: { tournamentId: v.id('tournaments'), playerId: v.id('players') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const player = await ctx.db.get('players', args.playerId);
    if (!player || player.tournamentId !== args.tournamentId) throw new ConvexError('Player not found');
    if (player.status !== 'sold' || !player.soldToTeamId || player.soldPrice === undefined) {
      throw new ConvexError('Player is not sold');
    }
    const team = await ctx.db.get('teams', player.soldToTeamId);
    if (team) {
      await ctx.db.patch('teams', team._id, {
        remainingBudget: team.remainingBudget + player.soldPrice,
        playersWon: Math.max(0, team.playersWon - 1),
      });
    }
    await ctx.db.patch('players', player._id, {
      status: 'available',
      soldToTeamId: undefined,
      soldPrice: undefined,
    });

    // If this player is the one currently held on screen (just sold, awaiting
    // "Next"), drop back to the picker so the console doesn't show a stale
    // result for a player that's now back in the pool.
    const state = await getState(ctx, args.tournamentId);
    if (state && state.activePlayerId === args.playerId) {
      await ctx.db.patch('auctionState', state._id, {
        activePlayerId: undefined,
        currentBid: undefined,
        leadingTeamId: undefined,
        bidCount: 0,
        call: undefined,
        phase: 'idle',
      });
    }
    return null;
  },
});

/**
 * Restart the auction from scratch: every player returns to `available`, each
 * team's spent budget is refunded and its roster count cleared, bid history is
 * wiped, and the live state goes idle. The teams and players themselves stay —
 * only their auction results are undone.
 */
export const resetAuction = mutation({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);

    // Return every player to the pool, tallying what each team had spent so we
    // can refund it — this restores custom per-team budgets, not just defaults.
    const players = await ctx.db
      .query('players')
      .withIndex('by_tournament_and_sortOrder', (q) => q.eq('tournamentId', args.tournamentId))
      .take(2000);
    const refundByTeam = new Map<Id<'teams'>, number>();
    for (const p of players) {
      if (p.status === 'sold' && p.soldToTeamId && p.soldPrice !== undefined) {
        refundByTeam.set(p.soldToTeamId, (refundByTeam.get(p.soldToTeamId) ?? 0) + p.soldPrice);
      }
      if (p.status !== 'available' || p.soldToTeamId || p.soldPrice !== undefined) {
        await ctx.db.patch('players', p._id, {
          status: 'available',
          soldToTeamId: undefined,
          soldPrice: undefined,
        });
      }
    }

    // Refund each team's spend and clear its roster count.
    const teams = await ctx.db
      .query('teams')
      .withIndex('by_tournament', (q) => q.eq('tournamentId', args.tournamentId))
      .take(200);
    for (const t of teams) {
      const refund = refundByTeam.get(t._id) ?? 0;
      if (refund !== 0 || t.playersWon !== 0) {
        await ctx.db.patch('teams', t._id, {
          remainingBudget: t.remainingBudget + refund,
          playersWon: 0,
        });
      }
    }

    // Wipe bid history for a clean slate.
    for await (const b of ctx.db
      .query('bids')
      .withIndex('by_tournament', (q) => q.eq('tournamentId', args.tournamentId))) {
      await ctx.db.delete('bids', b._id);
    }

    // Idle the live auction state.
    const state = await getState(ctx, args.tournamentId);
    if (state) {
      await ctx.db.patch('auctionState', state._id, {
        activePlayerId: undefined,
        currentBid: undefined,
        leadingTeamId: undefined,
        bidCount: 0,
        call: undefined,
        phase: 'idle',
      });
    } else {
      await ctx.db.insert('auctionState', {
        tournamentId: args.tournamentId,
        bidCount: 0,
        call: undefined,
        phase: 'idle',
      });
    }
    return null;
  },
});

/** Admin console state: active lot, leading team, and per-team affordability. */
export const consoleState = query({
  args: { tournamentId: v.id('tournaments') },
  handler: async (ctx, args) => {
    await requireTournamentAccess(ctx, args.tournamentId);
    const tournament = await ctx.db.get('tournaments', args.tournamentId);
    if (!tournament) return null;
    const state = await getState(ctx, args.tournamentId);

    const teams = await ctx.db
      .query('teams')
      .withIndex('by_tournament', (q) => q.eq('tournamentId', args.tournamentId))
      .take(100);

    // Roster contents: the players each team has already won.
    const soldPlayers = await ctx.db
      .query('players')
      .withIndex('by_tournament_and_status', (q) => q.eq('tournamentId', args.tournamentId).eq('status', 'sold'))
      .take(1000);
    const rosterByTeam = new Map<string, { _id: Id<'players'>; name: string; soldPrice: number }[]>();
    for (const p of soldPlayers) {
      if (!p.soldToTeamId) continue;
      const list = rosterByTeam.get(p.soldToTeamId) ?? [];
      list.push({ _id: p._id, name: p.name, soldPrice: p.soldPrice ?? 0 });
      rosterByTeam.set(p.soldToTeamId, list);
    }

    // Trust the displayed lot, not the raw phase: if the active player dangles
    // (left over from a prior session or deleted mid-lot), the console treats
    // the auction as idle so it falls back to the picker instead of hanging.
    const displayed = state ? await displayedLot(ctx, state) : null;
    const isBidding = displayed !== null && state?.phase === 'bidding';
    const isResult = displayed !== null && state?.phase === 'result';
    const activePlayer = displayed
      ? {
          ...displayed,
          minBid: playerMinBid(tournament, displayed),
          imageUrl: displayed.imageStorageId ? await ctx.storage.getUrl(displayed.imageStorageId) : null,
        }
      : null;

    const captains = displayed?.isCaptain ? await listCaptains(ctx, args.tournamentId) : [];
    const teamsFull = teams.filter((t) => t.playersWon >= tournament.rosterSize).length;
    const availableCount = await ctx.db
      .query('players')
      .withIndex('by_tournament_and_status', (q) => q.eq('tournamentId', args.tournamentId).eq('status', 'available'))
      .take(1000);

    return {
      tournament,
      phase: isBidding ? ('bidding' as const) : isResult ? ('result' as const) : ('idle' as const),
      currentBid: isBidding ? (state?.currentBid ?? null) : null,
      leadingTeamId: isBidding ? (state?.leadingTeamId ?? null) : null,
      bidCount: isBidding ? (state?.bidCount ?? 0) : 0,
      call: isBidding ? (state?.call ?? null) : null,
      activePlayer,
      teamsFull,
      teamCount: teams.length,
      rostersComplete: teams.length > 0 && teamsFull === teams.length,
      availablePlayers: availableCount.length,
      teams: teams.map((t) => ({
        ...t,
        maxBid: maxAffordableBid(t, tournament),
        budgetStatus: budgetStatus(t, tournament),
        // The player who is up is a captain, and this team already has one.
        captainTaken: displayed !== null && otherCaptain(captains, t._id, displayed._id) !== null,
        roster: rosterByTeam.get(t._id) ?? [],
      })),
    };
  },
});

// ---------------------------------------------------------------------------
// Public viewer queries (token-gated, no WorkOS auth)
// ---------------------------------------------------------------------------

/**
 * Tiny, high-frequency subscription for the live screen's active panel. Only
 * this query re-fires on every bid, keeping the per-click payload small.
 */
export const liveTicker = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const tournament = await resolveViewer(ctx, args.token);
    if (!tournament) return { phase: 'invalid' as const };
    const state = await getState(ctx, tournament._id);
    const player = state ? await displayedLot(ctx, state) : null;
    if (!state || !player) {
      return { phase: 'idle' as const };
    }
    const playerPayload = {
      name: player.name,
      role: player.role ?? null,
      minBid: playerMinBid(tournament, player),
      imageUrl: player.imageStorageId ? await ctx.storage.getUrl(player.imageStorageId) : null,
    };

    // Resolved lot held on screen: show the sold/unsold outcome until the
    // auctioneer advances to the next player.
    if (state.phase === 'result') {
      const soldTeam =
        player.status === 'sold' && player.soldToTeamId ? await ctx.db.get('teams', player.soldToTeamId) : null;
      return {
        phase: 'result' as const,
        player: playerPayload,
        sold: player.status === 'sold',
        soldPrice: player.soldPrice ?? null,
        soldTeam: soldTeam
          ? {
              name: soldTeam.name,
              logoUrl: soldTeam.logoStorageId ? await ctx.storage.getUrl(soldTeam.logoStorageId) : null,
            }
          : null,
      };
    }

    const leadingTeam = state.leadingTeamId ? await ctx.db.get('teams', state.leadingTeamId) : null;
    return {
      phase: 'bidding' as const,
      currentBid: state.currentBid ?? null,
      call: state.call ?? null,
      player: playerPayload,
      leadingTeam: leadingTeam
        ? {
            name: leadingTeam.name,
            logoUrl: leadingTeam.logoStorageId ? await ctx.storage.getUrl(leadingTeam.logoStorageId) : null,
          }
        : null,
    };
  },
});

/**
 * Team standings board. Re-fires only when teams/players change (Sold/Unsold),
 * not on every bid.
 */
export const liveBoard = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const tournament = await resolveViewer(ctx, args.token);
    if (!tournament) return { valid: false as const };
    const teams = await ctx.db
      .query('teams')
      .withIndex('by_tournament', (q) => q.eq('tournamentId', tournament._id))
      .take(100);
    const soldPlayers = await ctx.db
      .query('players')
      .withIndex('by_tournament_and_status', (q) => q.eq('tournamentId', tournament._id).eq('status', 'sold'))
      .take(1000);
    const rosterByTeam = new Map<string, { name: string; soldPrice: number }[]>();
    for (const p of soldPlayers) {
      if (!p.soldToTeamId) continue;
      const list = rosterByTeam.get(p.soldToTeamId) ?? [];
      list.push({ name: p.name, soldPrice: p.soldPrice ?? 0 });
      rosterByTeam.set(p.soldToTeamId, list);
    }
    return {
      valid: true as const,
      tournamentName: tournament.name,
      rosterSize: tournament.rosterSize,
      teams: await Promise.all(
        teams.map(async (t) => ({
          _id: t._id,
          name: t.name,
          remainingBudget: t.remainingBudget,
          playersWon: t.playersWon,
          logoUrl: t.logoStorageId ? await ctx.storage.getUrl(t.logoStorageId) : null,
          budgetStatus: budgetStatus(t, tournament),
          roster: rosterByTeam.get(t._id) ?? [],
        })),
      ),
    };
  },
});
