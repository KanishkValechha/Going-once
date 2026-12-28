import { v, type Infer } from 'convex/values';
import type { Rules } from './sports';

/**
 * Pure scoring maths. The mutations and the app's optimistic updates both use
 * it, so a tap shows the same score on the phone as it does on the server.
 */
export type Side = 'A' | 'B';
export const otherSide = (s: Side): Side => (s === 'A' ? 'B' : 'A');
export const sideValidator = v.union(v.literal('A'), v.literal('B'));

export const setValidator = v.object({ a: v.number(), b: v.number() });
export type SetScore = Infer<typeof setValidator>;

const inningsValidator = v.object({
  runs: v.number(),
  wickets: v.number(),
  /** Legal deliveries only. */
  balls: v.number(),
  /** The latest deliveries, newest last, for "this over" and undo. Capped at LOG_LIMIT. */
  log: v.array(v.string()),
});
export type Innings = Infer<typeof inningsValidator>;

export const cricketValidator = v.object({
  /** The side that batted first. */
  first: sideValidator,
  innings: v.union(v.literal(1), v.literal(2)),
  // Kept per match, so changing the settings later can't rewrite old run rates.
  overs: v.number(),
  wickets: v.number(),
  a: inningsValidator,
  b: inningsValidator,
});
export type Cricket = Infer<typeof cricketValidator>;

/** The set or innings in play, counting from 1. Nothing when a sport has neither, or before the match starts. */
export const currentPeriod = (match: { sets?: SetScore[]; cricket?: Cricket }): number | undefined =>
  match.cricket?.innings ?? match.sets?.length;

const MAX_SCORE = 9999;
export const clampScore = (n: number) => Math.min(MAX_SCORE, Math.max(0, Math.round(n)));

// ---- Sets -----------------------------------------------------------------

type SetRules = Extract<Rules, { kind: 'sets' }>;

/** Points needed in set `index`. Only the deciding set can be shorter. */
export function setTarget(rules: SetRules, index: number): number {
  return rules.bestOf > 1 && index === rules.bestOf - 1 ? rules.lastSetPoints : rules.setPoints;
}

export function isSetWon(set: SetScore, target: number): boolean {
  return Math.max(set.a, set.b) >= target && Math.abs(set.a - set.b) >= 2;
}

export function setsWon(sets: SetScore[]): { a: number; b: number } {
  return {
    a: sets.filter((s) => s.a > s.b).length,
    b: sets.filter((s) => s.b > s.a).length,
  };
}

/** Would ending the set in play, as it stands, also end the match? */
export function endsMatch(sets: SetScore[], rules: SetRules): boolean {
  const won = setsWon(sets);
  return Math.max(won.a, won.b) > rules.bestOf / 2;
}

export function changeLastSet(sets: SetScore[], side: Side, change: (n: number) => number): SetScore[] {
  const last = sets[sets.length - 1] ?? { a: 0, b: 0 };
  const key = side === 'A' ? 'a' : 'b';
  return [...sets.slice(0, -1), { ...last, [key]: clampScore(change(last[key])) }];
}

// ---- Cricket --------------------------------------------------------------

/** Enough for an over full of wides, plus a few balls to undo. */
const LOG_LIMIT = 30;
export const EMPTY_INNINGS: Innings = { runs: 0, wickets: 0, balls: 0, log: [] };

export const battingSide = (c: Cricket): Side => (c.innings === 1 ? c.first : otherSide(c.first));
export const inningsOf = (c: Cricket, side: Side): Innings => (side === 'A' ? c.a : c.b);

/**
 * One delivery: "0" to "6" for runs, "W" for a wicket, "wd" for a wide and
 * "nb0" to "nb6" for a no ball plus the runs scored off it.
 */
function readBall(code: string): { runs: number; wickets: number; balls: number } | null {
  if (/^[0-6]$/.test(code)) return { runs: Number(code), wickets: 0, balls: 1 };
  if (code === 'W') return { runs: 0, wickets: 1, balls: 1 };
  if (code === 'wd') return { runs: 1, wickets: 0, balls: 0 };
  if (/^nb[0-6]$/.test(code)) return { runs: 1 + Number(code[2]), wickets: 0, balls: 0 };
  return null;
}

/** Add a delivery, or null if the code means nothing. */
export function addBall(inn: Innings, code: string): Innings | null {
  const ball = readBall(code);
  if (!ball) return null;
  return {
    runs: inn.runs + ball.runs,
    wickets: inn.wickets + ball.wickets,
    balls: inn.balls + ball.balls,
    log: [...inn.log, code].slice(-LOG_LIMIT),
  };
}

/** Take back the latest delivery, or null when there is nothing left to undo. */
export function undoBall(inn: Innings): Innings | null {
  const ball = readBall(inn.log[inn.log.length - 1] ?? '');
  if (!ball) return null;
  return {
    runs: Math.max(0, inn.runs - ball.runs),
    wickets: Math.max(0, inn.wickets - ball.wickets),
    balls: Math.max(0, inn.balls - ball.balls),
    log: inn.log.slice(0, -1),
  };
}

/** Deliveries in the over being bowled. A finished over shows until the next ball. */
export function thisOver(inn: Innings): string[] {
  let legal = inn.balls === 0 ? 0 : inn.balls % 6 || 6;
  const over: string[] = [];
  for (let i = inn.log.length - 1; i >= 0; i--) {
    const counts = (readBall(inn.log[i])?.balls ?? 0) > 0;
    // A new over that has only had wides and no balls so far.
    if (counts && legal === 6 && over.length > 0) break;
    if (counts && legal === 0) break;
    if (counts) legal--;
    over.unshift(inn.log[i]);
  }
  return over;
}

/** Whole match state after a change to the side batting. */
export function withInnings(c: Cricket, side: Side, inn: Innings): Cricket {
  return side === 'A' ? { ...c, a: inn } : { ...c, b: inn };
}

export const isAllOut = (c: Cricket, side: Side) => inningsOf(c, side).wickets >= c.wickets;

/** All out, out of overs, or the target has been passed. */
export function isInningsOver(c: Cricket): boolean {
  const side = battingSide(c);
  const inn = inningsOf(c, side);
  if (isAllOut(c, side) || inn.balls >= c.overs * 6) return true;
  return c.innings === 2 && inn.runs > inningsOf(c, otherSide(side)).runs;
}

/** 56 balls reads as "9.2". */
export const formatOvers = (balls: number) => (balls % 6 ? `${Math.floor(balls / 6)}.${balls % 6}` : `${balls / 6}`);

/** "9.2" is 56 balls. Null for anything that isn't an overs figure. */
export function parseOvers(text: string): number | null {
  const m = text.trim().match(/^(\d{1,2})(?:\.([0-5]))?$/);
  return m ? Number(m[1]) * 6 + Number(m[2] ?? 0) : null;
}

/** Overs that count towards run rate: a side bowled out is charged its full quota. */
export const rateBalls = (c: Cricket, side: Side) => (isAllOut(c, side) ? c.overs * 6 : inningsOf(c, side).balls);
