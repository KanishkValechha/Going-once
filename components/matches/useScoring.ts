'use client';

import { useMutation } from 'convex/react';
import type { OptimisticLocalStore } from 'convex/browser';
import { api } from '@/convex/_generated/api';
import {
  addBall,
  battingSide,
  changeLastSet,
  clampScore,
  inningsOf,
  isInningsOver,
  undoBall,
  withInnings,
  type Innings,
} from '@/convex/lib/scoring';
import type { Match, Side } from '@/helpers/matches';
import type { Id } from '@/types';

/** Show a match change at once in whichever bracket queries are on screen. */
function patchMatch(store: OptimisticLocalStore, matchId: Id<'matches'>, change: (m: Match) => Partial<Match>) {
  const apply = (matches: Match[]) => matches.map((m) => (m._id === matchId ? { ...m, ...change(m) } : m));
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

function changeBatting(m: Match, change: (inn: Innings) => Innings | null): Partial<Match> {
  if (!m.cricket) return {};
  const side = battingSide(m.cricket);
  const next = change(inningsOf(m.cricket, side));
  return next ? { cricket: withInnings(m.cricket, side, next) } : {};
}

/** Every scoring mutation. Taps show straight away and settle when the server answers. */
export function useScoring() {
  return {
    start: useMutation(api.bracket.startMatch),
    cancel: useMutation(api.bracket.cancelMatchStart),
    record: useMutation(api.bracket.recordResult),
    adjust: useMutation(api.bracket.adjustLiveScore).withOptimisticUpdate((store, { matchId, side, delta }) =>
      patchMatch(store, matchId, (m) => changeScore(m, side, (n) => n + delta)),
    ),
    set: useMutation(api.bracket.setLiveScore).withOptimisticUpdate((store, { matchId, side, score }) =>
      patchMatch(store, matchId, (m) => changeScore(m, side, () => score)),
    ),
    endSet: useMutation(api.bracket.endSet),
    reopenSet: useMutation(api.bracket.reopenSet),
    ball: useMutation(api.bracket.bowlBall).withOptimisticUpdate((store, { matchId, code }) =>
      patchMatch(store, matchId, (m) =>
        m.cricket && isInningsOver(m.cricket) ? {} : changeBatting(m, (inn) => addBall(inn, code)),
      ),
    ),
    undoBall: useMutation(api.bracket.undoLastBall).withOptimisticUpdate((store, { matchId }) =>
      patchMatch(store, matchId, (m) => changeBatting(m, undoBall)),
    ),
    correct: useMutation(api.bracket.correctInnings),
    changeInnings: useMutation(api.bracket.changeInnings),
  };
}

export type Scoring = ReturnType<typeof useScoring>;
