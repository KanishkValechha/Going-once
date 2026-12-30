'use client';

import { useMutation } from 'convex/react';
import type { OptimisticLocalStore } from 'convex/browser';
import { api } from '@/convex/_generated/api';
import {
  addBall,
  battingSide,
  changeLastSet,
  clampScore,
  currentPeriod,
  inningsOf,
  isInningsOver,
  otherSide,
  setsWon,
  undoBall,
  withInnings,
  type Cricket,
  type Innings,
} from '@/convex/lib/scoring';
import type { Match, Side } from '@/helpers/matches';
import type { Id } from '@/types';

/**
 * Show a match change at once in whichever bracket queries are on screen. The server refuses it once the match is over,
 * or if it was meant for another set or innings.
 */
function patchMatch(
  store: OptimisticLocalStore,
  { matchId, period }: { matchId: Id<'matches'>; period?: number },
  change: (m: Match) => Partial<Match>,
) {
  const counts = (m: Match) => m._id === matchId && m.isLive && (period === undefined || period === currentPeriod(m));
  const apply = (matches: Match[]) => matches.map((m) => (counts(m) ? { ...m, ...change(m) } : m));
  for (const { args, value } of store.getAllQueries(api.bracket.view)) {
    if (value) store.setQuery(api.bracket.view, args, { ...value, matches: apply(value.matches) });
  }
  for (const { args, value } of store.getAllQueries(api.live.bracket)) {
    if (value?.valid && value.bracket) {
      store.setQuery(api.live.bracket, args, { ...value, matches: apply(value.matches) });
    }
  }
}

/** Mirrors `changeScore` on the server. */
function changeScore(m: Match, side: Side, change: (n: number) => number): Partial<Match> {
  if (m.sets) return { sets: changeLastSet(m.sets, side, change) };
  return side === 'A' ? { scoreA: clampScore(change(m.scoreA ?? 0)) } : { scoreB: clampScore(change(m.scoreB ?? 0)) };
}

/** Mirrors `saveCricket` on the server. */
function saveCricket(cricket: Cricket): Partial<Match> {
  return { cricket, scoreA: cricket.a.runs, scoreB: cricket.b.runs };
}

function changeBatting(m: Match, change: (inn: Innings) => Innings | null): Partial<Match> {
  if (!m.cricket) return {};
  const side = battingSide(m.cricket);
  const next = change(inningsOf(m.cricket, side));
  return next ? saveCricket(withInnings(m.cricket, side, next)) : {};
}

/** Mirrors `endSet` on the server. */
function endSet(m: Match, setNumber: number): Partial<Match> {
  const last = m.sets?.at(-1);
  if (!m.sets || !last || m.sets.length !== setNumber || last.a === last.b) return {};
  const won = setsWon(m.sets);
  return { sets: [...m.sets, { a: 0, b: 0 }], scoreA: won.a, scoreB: won.b };
}

/** Mirrors `reopenSet` on the server. */
function reopenSet(m: Match): Partial<Match> {
  const last = m.sets?.at(-1);
  if (!m.sets || !last || m.sets.length < 2 || last.a > 0 || last.b > 0) return {};
  const won = setsWon(m.sets.slice(0, -2));
  return { sets: m.sets.slice(0, -1), scoreA: won.a, scoreB: won.b };
}

/** Mirrors `changeInnings` on the server. */
function changeInnings(m: Match, innings: 1 | 2): Partial<Match> {
  if (!m.cricket) return {};
  const chase = inningsOf(m.cricket, otherSide(m.cricket.first));
  if (innings === 1 && (chase.balls > 0 || chase.runs > 0)) return {};
  return saveCricket({ ...m.cricket, innings });
}

/**
 * Every scoring mutation. Taps on the running score show straight away and settle when the server answers. That goes
 * for ending a set or an innings too: without a connection the next points would otherwise show in the wrong one.
 */
export function useScoring() {
  return {
    start: useMutation(api.bracket.startMatch),
    cancel: useMutation(api.bracket.cancelMatchStart),
    record: useMutation(api.bracket.recordResult),
    adjust: useMutation(api.bracket.adjustLiveScore).withOptimisticUpdate((store, args) =>
      patchMatch(store, args, (m) => changeScore(m, args.side, (n) => n + args.delta)),
    ),
    set: useMutation(api.bracket.setLiveScore).withOptimisticUpdate((store, args) =>
      patchMatch(store, args, (m) => changeScore(m, args.side, () => args.score)),
    ),
    endSet: useMutation(api.bracket.endSet).withOptimisticUpdate((store, args) =>
      patchMatch(store, args, (m) => endSet(m, args.setNumber)),
    ),
    reopenSet: useMutation(api.bracket.reopenSet).withOptimisticUpdate((store, args) =>
      patchMatch(store, args, reopenSet),
    ),
    ball: useMutation(api.bracket.bowlBall).withOptimisticUpdate((store, args) =>
      patchMatch(store, args, (m) =>
        m.cricket && isInningsOver(m.cricket) ? {} : changeBatting(m, (inn) => addBall(inn, args.code)),
      ),
    ),
    undoBall: useMutation(api.bracket.undoLastBall).withOptimisticUpdate((store, args) =>
      patchMatch(store, args, (m) => changeBatting(m, undoBall)),
    ),
    correct: useMutation(api.bracket.correctInnings).withOptimisticUpdate((store, args) =>
      patchMatch(store, args, (m) =>
        changeBatting(m, () => ({ runs: args.runs, wickets: args.wickets, balls: args.balls, log: [] })),
      ),
    ),
    changeInnings: useMutation(api.bracket.changeInnings).withOptimisticUpdate((store, args) =>
      patchMatch(store, args, (m) => changeInnings(m, args.innings)),
    ),
  };
}

export type Scoring = ReturnType<typeof useScoring>;
