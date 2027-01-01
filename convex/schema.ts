import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';
import { logoDetails, patternValidator } from './lib/kit';
import { formConfigFields, storedAnswerValidator } from './lib/registration';
import { cricketValidator, setValidator, sideValidator } from './lib/scoring';
import { rulesValidator, sportValidator } from './lib/sports';

// Going Once — offline sports-auction backend.
// Up to MAX_ON_AIR tournaments are `live` at once; teams, players, the live auction state,
// and the viewer token all scope under a `tournaments` row.
export default defineSchema({
  // Identity synced from WorkOS on login. `tokenIdentifier` is the canonical,
  // stable WorkOS identity (issuer|subject) — never trust a client-supplied id.
  // A row may be pre-created by email (an invite) before that person's first
  // login, so `tokenIdentifier` is absent until they sign in and get linked.
  users: defineTable({
    tokenIdentifier: v.optional(v.string()),
    email: v.string(),
    name: v.optional(v.string()),
    role: v.union(v.literal('admin'), v.literal('member')),
    invitedBy: v.optional(v.id('users')),
  })
    .index('by_tokenIdentifier', ['tokenIdentifier'])
    .index('by_email', ['email']),

  // Stable per-event config. The secret `viewerToken` gates the public /live screen.
  tournaments: defineTable({
    name: v.string(),
    status: v.union(v.literal('draft'), v.literal('live'), v.literal('completed')),
    // The intended competition format, chosen at creation. Drives the default
    // when fixtures are generated and the format shown on dashboard cards.
    // Optional so tournaments created before it existed still validate.
    format: v.optional(
      v.union(
        v.literal('single_elimination'),
        v.literal('round_robin'),
        v.literal('double_round_robin'),
        v.literal('groups_knockout'),
      ),
    ),
    // What is being played and how a match is scored. Optional so tournaments
    // created before sports existed still validate; read them with `rulesOf`.
    sport: v.optional(sportValidator),
    rules: v.optional(rulesValidator),
    // Table points for a win. A draw is always worth 1.
    winPoints: v.optional(v.number()),
    viewerToken: v.string(),
    defaultBudget: v.number(),
    rosterSize: v.number(),
    minBidIncrement: v.number(),
    // Tournament-wide opening/minimum bid that applies to every non-captain
    // player. Optional so tournaments created before it existed still validate;
    // reads fall back to a default.
    minBid: v.optional(v.number()),
    // Legacy: superseded by the per-captain `players.captainMinBid`. Kept
    // optional so older tournament docs that set it still validate. Unused.
    captainMinBid: v.optional(v.number()),
    // What the public pages wear. Without a logo, or a pattern somebody picked, they get theirs from the name.
    logo: v.optional(v.object({ storageId: v.id('_storage'), ...logoDetails })),
    pattern: v.optional(patternValidator),
    createdBy: v.id('users'),
  })
    .index('by_status', ['status'])
    .index('by_viewerToken', ['viewerToken']),

  // Per-tournament edit access. A `member` can only see/edit tournaments they
  // have a row here for (the creator is added automatically on create).
  // Super-admins (`users.role === 'admin'`) bypass this and access everything.
  tournamentMembers: defineTable({
    tournamentId: v.id('tournaments'),
    userId: v.id('users'),
    addedBy: v.id('users'),
  })
    .index('by_tournament', ['tournamentId'])
    .index('by_user_and_tournament', ['userId', 'tournamentId']),

  // Teams: slow-churn. `remainingBudget`/`playersWon` only change on Sold (or undo).
  teams: defineTable({
    tournamentId: v.id('tournaments'),
    name: v.string(),
    logoStorageId: v.optional(v.id('_storage')),
    remainingBudget: v.number(),
    playersWon: v.number(),
  }).index('by_tournament', ['tournamentId']),

  // Businesses whose logos show wherever the tournament does. Few and rarely changed (see lib/sponsors).
  sponsors: defineTable({
    tournamentId: v.id('tournaments'),
    name: v.string(),
    logoStorageId: v.optional(v.id('_storage')),
    // The logo's own background, as #rrggbb. It fills the rest of the sponsor's board.
    logoColor: v.optional(v.string()),
    // Its width divided by its height, so it can be sized before it loads.
    logoRatio: v.optional(v.number()),
    isTitle: v.boolean(),
  }).index('by_tournament', ['tournamentId']),

  // Players are the auction lots.
  players: defineTable({
    tournamentId: v.id('tournaments'),
    name: v.string(),
    role: v.optional(v.string()),
    // Per-player base price is no longer used — a regular player's opening bid
    // comes from the tournament's `minBid`. Kept optional for legacy rows.
    basePrice: v.optional(v.number()),
    // A captain's own minimum/opening bid. Only meaningful when `isCaptain`;
    // falls back to the tournament `minBid` if unset.
    captainMinBid: v.optional(v.number()),
    imageStorageId: v.optional(v.id('_storage')),
    isCaptain: v.boolean(),
    status: v.union(v.literal('available'), v.literal('sold'), v.literal('unsold')),
    soldToTeamId: v.optional(v.id('teams')),
    soldPrice: v.optional(v.number()),
    sortOrder: v.number(),
  })
    .index('by_tournament_and_status', ['tournamentId', 'status'])
    .index('by_tournament_and_isCaptain', ['tournamentId', 'isCaptain'])
    .index('by_tournament_and_sortOrder', ['tournamentId', 'sortOrder']),

  // The public sign-up form for a tournament (at most one each). The secret
  // `token` gates the /register page and is separate from the viewer token, so
  // sharing one link never gives away the other.
  registrationForms: defineTable({
    tournamentId: v.id('tournaments'),
    token: v.string(),
    // The organizer's on/off switch. `closesAt` and `maxPlayers` can also stop sign-ups.
    isOpen: v.boolean(),
    ...formConfigFields,
    // Goes up with every save of the settings above. Absent means never saved.
    revision: v.optional(v.number()),
    // Kept in step by lib/registrationStore so enforcing `maxPlayers` never
    // means counting rows.
    pendingCount: v.number(),
    approvedCount: v.number(),
  })
    .index('by_tournament', ['tournamentId'])
    .index('by_token', ['token']),

  // Sign-ups from the public form. These stay out of `players` until an
  // organizer approves them, because the auction draws from every available player.
  registrations: defineTable({
    tournamentId: v.id('tournaments'),
    // Made up by the player's browser, so a form sent again after a dropped
    // connection is recognised instead of refused or saved twice.
    submissionId: v.optional(v.string()),
    status: v.union(v.literal('pending'), v.literal('approved'), v.literal('rejected')),
    name: v.string(),
    phone: v.string(),
    role: v.optional(v.string()),
    photoStorageId: v.optional(v.id('_storage')),
    answers: v.array(storedAnswerValidator),
    // The fee at the time of sign-up, in rupees, and the player's claimed proof of it.
    feeAmount: v.optional(v.number()),
    utr: v.optional(v.string()),
    screenshotStorageId: v.optional(v.id('_storage')),
    // Set while approved: the auction player created from this sign-up.
    playerId: v.optional(v.id('players')),
    reviewedBy: v.optional(v.id('users')),
    reviewedAt: v.optional(v.number()),
  })
    .index('by_tournament', ['tournamentId'])
    .index('by_tournament_and_submissionId', ['tournamentId', 'submissionId'])
    .index('by_tournament_and_status', ['tournamentId', 'status'])
    .index('by_tournament_and_phone', ['tournamentId', 'phone'])
    .index('by_tournament_and_utr', ['tournamentId', 'utr'])
    .index('by_playerId', ['playerId']),

  // HIGH-CHURN: the live auction state (one row per tournament). Split from
  // `tournaments` so a bid click only contends with this tiny row, never with
  // stable config reads.
  auctionState: defineTable({
    tournamentId: v.id('tournaments'),
    activePlayerId: v.optional(v.id('players')),
    currentBid: v.optional(v.number()),
    leadingTeamId: v.optional(v.id('teams')),
    bidCount: v.number(),
    // 'result' keeps a just-sold/unsold player on screen (console + live) until
    // the auctioneer advances to the next lot.
    phase: v.union(v.literal('idle'), v.literal('bidding'), v.literal('result')),
    // The auctioneer's closing call on the standing bid: 1 = "going once",
    // 2 = "going twice". Any new bid, undo or lot change clears it.
    call: v.optional(v.union(v.literal(1), v.literal(2))),
  }).index('by_tournament', ['tournamentId']),

  // Bids from each player's latest lot (a child table, never an array on a doc).
  // Undo and reopen read them. They are cleared when the player comes up again.
  bids: defineTable({
    tournamentId: v.id('tournaments'),
    playerId: v.id('players'),
    teamId: v.id('teams'),
    amount: v.number(),
    seq: v.number(),
    undone: v.boolean(),
  })
    .index('by_player_and_seq', ['playerId', 'seq'])
    .index('by_tournament', ['tournamentId']),

  // The post-auction tournament fixture. One bracket per tournament (regenerating
  // wipes and recreates it). `seed` is the random draw order of team ids — small
  // and bounded by team count, so an inline array is fine here.
  brackets: defineTable({
    tournamentId: v.id('tournaments'),
    format: v.union(
      v.literal('single_elimination'),
      v.literal('round_robin'),
      v.literal('double_round_robin'),
      v.literal('groups_knockout'),
    ),
    seed: v.array(v.id('teams')),
    // groups_knockout only: how many random groups, and how many advance per group.
    groupCount: v.optional(v.number()),
    advancePerGroup: v.optional(v.number()),
    // groups_knockout: flips true once the group stage finishes and the knockout
    // round has been filled from the group standings. Correcting a group result
    // or changing the points for a win fills it again, until a knockout match starts.
    knockoutSeeded: v.optional(v.boolean()),
  }).index('by_tournament', ['tournamentId']),

  // Individual fixtures within a bracket (a child table, never an array on a doc).
  matches: defineTable({
    tournamentId: v.id('tournaments'),
    bracketId: v.id('brackets'),
    // 'group' = round-robin fixture (pure round robin or a groups_knockout group);
    // 'knockout' = single-elimination match (incl. the groups_knockout finals).
    stage: v.union(v.literal('group'), v.literal('knockout')),
    // Which group (groups_knockout); 0 for pure round robin; undefined for knockout.
    groupIndex: v.optional(v.number()),
    round: v.number(),
    // Position of this match within its round, for stable rendering order.
    slot: v.number(),
    label: v.optional(v.string()),
    teamAId: v.optional(v.id('teams')),
    teamBId: v.optional(v.id('teams')),
    // Human hint shown before a knockout slot's feeder is decided ("Winner of QF1",
    // "Group A #1"). Cleared once the real team lands.
    teamASource: v.optional(v.string()),
    teamBSource: v.optional(v.string()),
    // Knockout advancement: the winner flows into this match's given slot
    // (0 => teamA, 1 => teamB). Absent on the final and on group matches.
    nextMatchId: v.optional(v.id('matches')),
    nextSlot: v.optional(v.number()),
    // Goals or points; sets won when `sets` is present; runs when `cricket` is.
    scoreA: v.optional(v.number()),
    scoreB: v.optional(v.number()),
    // Every set in order (at most 5). While live, the last one is in play.
    sets: v.optional(v.array(setValidator)),
    cricket: v.optional(cricketValidator),
    // Who won a knockout match that finished level: penalties, a super over.
    decidedFor: v.optional(sideValidator),
    winnerTeamId: v.optional(v.id('teams')),
    // 'pending' = waiting on a team to be decided; 'ready' = both teams known,
    // playable; 'done' = result recorded. Byes are auto-resolved to 'done'.
    status: v.union(v.literal('pending'), v.literal('ready'), v.literal('done')),
    isBye: v.optional(v.boolean()),
    // True while the match is being played: scoreA/scoreB are the running score
    // and `status` stays 'ready'. Cleared when the result is recorded, so a live
    // score never counts towards the standings.
    isLive: v.optional(v.boolean()),
  })
    .index('by_bracket', ['bracketId'])
    .index('by_tournament', ['tournamentId']),
});
