import type { FunctionArgs, FunctionReturnType } from 'convex/server';
import type { api } from '@/convex/_generated/api';
import {
  battingSide,
  formatOvers,
  inningsOf,
  isAllOut,
  isInningsOver,
  otherSide,
  setsWon,
  type Cricket,
  type SetScore,
  type Side,
} from '@/convex/lib/scoring';
import { SPORTS, type Sport } from '@/convex/lib/sports';

export type BracketView = NonNullable<FunctionReturnType<typeof api.bracket.view>>;
export type Match = BracketView['matches'][number];
export type StandingGroup = BracketView['standings'][number];
export type { Side };

/**
 * What to show as up next: the rest of the round that starts next, so nothing
 * drops off the list just because another court finished. A nearly finished
 * round borrows from the one after it. A very big one is cut short, and `more`
 * says by how many.
 */
export function upNext(matches: Match[], limit = 4): { next: Match[]; more: number; round: string | null } {
  const rounds = groupByRound(matches.filter(isPlayable)).map((r) => r.matches.filter(isUpcoming));
  const waiting = rounds.flat();
  const size = rounds.find((r) => r.length > 0)?.length ?? 0;
  const next = waiting.slice(0, size > limit ? 3 : Math.max(2, size));
  const [group] = groupByRound(next);
  const sameRound = next.every((m) => m.round === next[0].round && m.stage === next[0].stage);
  return { next, more: Math.max(0, size - next.length), round: group && sameRound ? group.title : null };
}

/** "3 of 6 matches played." */
export function playedLine(done: number, total: number): string {
  if (total === 1) return done === 1 ? 'The match is over.' : 'Just one match.';
  return done === total ? `All ${total} matches played.` : `${done} of ${total} matches played.`;
}

/** A real fixture: byes are walkovers nobody plays. */
export const isPlayable = (m: Match) => !m.isBye;
export const isUpcoming = (m: Match) => m.status === 'ready' && !m.isLive;

/** How far through the matches we are, counting ones whose teams aren't known yet. */
export function matchTally(matches: Match[]) {
  const playable = matches.filter(isPlayable);
  const done = playable.filter((m) => m.status === 'done').length;
  return { total: playable.length, done, complete: playable.length > 0 && done === playable.length };
}

export type Champion = {
  id: string;
  name: string;
  /** How they won it: "Beat Strikers 2–1 in the final". `short` leaves out the score, for beside `figure`. */
  how: { full: string; short: string };
  /** The final's set scores or small print, when there is any. The champion's number comes first. */
  detail: string | null;
  /** The result as one big number, or two, for a wide screen. */
  figure: { label: string; main: string; against?: string; under: string | null };
};

/** Winner of the final, or the top of a league once every match is in. */
export function findChampion(data: BracketView): Champion | null {
  const knockout = data.matches.filter((m) => m.stage === 'knockout');
  if (knockout.length > 0) {
    const final = knockout.reduce((last, m) => (m.round > last.round ? m : last));
    if (final.status !== 'done' || !final.winnerTeamId || !final.winnerName) return null;
    const side: Side = final.winnerTeamId === final.teamAId ? 'A' : 'B';
    const other = otherSide(side);
    const loser = sideName(final, other, data.matches);
    const [won, lost] = [sideScore(final, side), sideScore(final, other)];
    // The sentence above it puts the champion first, so the set scores have to as well.
    const championSets =
      final.sets && final.sets.length > 1 && final.sets.map((s) => (side === 'A' ? s : { a: s.b, b: s.a }));
    // Level scores make no sense without how they were split: "after a super over".
    const decider = final.decidedFor && won.main.split('/')[0] === lost.main.split('/')[0];
    const how = decider ? `, ${SPORTS[data.sport].decider.how}` : '';
    const setsOrNote = championSets
      ? setLine(championSets)
      : decider
        ? null
        : scoreNote(final, data.matches, data.sport);
    return {
      id: final.winnerTeamId,
      name: final.winnerName,
      figure: final.cricket
        ? // Side by side, two cricket scores leave no room for the name.
          { label: 'Final', main: won.main, under: `to ${lost.main}` }
        : { label: 'Final', main: won.main, against: lost.main, under: setsOrNote },
      how: {
        full: `Beat ${loser} ${final.cricket ? '' : `${won.main}\u2060–\u2060${lost.main} `}in the final${how}`,
        short: `Beat ${loser} in the final${how}`,
      },
      detail: final.cricket ? `${won.main} to ${lost.main}` : setsOrNote,
    };
  }
  const top = data.standings[0]?.rows[0];
  return top && matchTally(data.matches).complete
    ? {
        id: top.teamId,
        name: top.name,
        how: { full: `Top of the table on ${top.points} points`, short: 'Top of the table' },
        detail: null,
        figure: { label: 'Points', main: String(top.points), under: null },
      }
    : null;
}

export type MatchRound = { key: string; title: string; matches: Match[] };

/** Group rounds first, then knockout rounds, each in playing order. */
export function groupByRound(matches: Match[]): MatchRound[] {
  const rounds = new Map<string, MatchRound>();
  const ordered = [...matches].sort(
    (a, b) =>
      Number(a.stage === 'knockout') - Number(b.stage === 'knockout') ||
      a.round - b.round ||
      (a.groupIndex ?? 0) - (b.groupIndex ?? 0) ||
      a.slot - b.slot,
  );
  for (const m of ordered) {
    const key = `${m.stage}-${m.round}`;
    const round = rounds.get(key) ?? { key, title: '', matches: [] };
    round.matches.push(m);
    rounds.set(key, round);
  }
  return [...rounds.values()].map((r) => ({ ...r, title: roundTitle(r.matches) }));
}

function roundTitle(matches: Match[]): string {
  const first = matches[0];
  if (first.stage === 'group') return `Round ${first.round + 1}`;
  const label = first.label ?? `Round ${first.round + 1}`;
  return matches.length > 1 && label.endsWith('final') ? `${label}s` : label;
}

/** Short context line for one match, e.g. "Group A, round 2" or "Semifinal 1". */
export function matchLabel(m: Match, matches: Match[]): string {
  if (m.stage === 'group') {
    const inGroups = matches.some((x) => (x.groupIndex ?? 0) > 0);
    const round = `ound ${m.round + 1}`;
    return inGroups ? `Group ${String.fromCharCode(65 + (m.groupIndex ?? 0))}, r${round}` : `R${round}`;
  }
  const label = m.label ?? `Round ${m.round + 1}`;
  return label === 'Final' ? label : `${label}, match ${m.slot + 1}`;
}

const ORDINALS = ['1st', '2nd', '3rd'];

/** A team's name, or a readable stand-in while its place is still being decided. */
export function sideName(m: Match, side: Side, matches: Match[]): string {
  const name = side === 'A' ? m.teamAName : m.teamBName;
  if (name) return name;
  const source = side === 'A' ? m.teamASource : m.teamBSource;
  const place = source?.match(/^(Group \w) #(\d+)$/);
  if (place) return `${ORDINALS[Number(place[2]) - 1] ?? `${place[2]}th`} in ${place[1]}`;
  if (source) return source;
  const feeder = matches.find((x) => x.nextMatchId === m._id && x.nextSlot === (side === 'A' ? 0 : 1));
  if (feeder?.label) return `Winner of ${feeder.label.toLowerCase()} ${feeder.slot + 1}`;
  return 'To be decided';
}

/** Both teams and their scores on one line: "Hawks 2–1 Royals" or "Hawks 84/3, Royals yet to bat". */
export function scoreLine(m: Match, matches: Match[]): string {
  const [nameA, nameB] = [sideName(m, 'A', matches), sideName(m, 'B', matches)];
  const [a, b] = [sideScore(m, 'A'), sideScore(m, 'B')];
  if (m.cricket) {
    const part = (name: string, main: string) => `${name} ${main === '–' ? 'yet to bat' : main}`;
    return `${part(nameA, a.main)}, ${part(nameB, b.main)}`;
  }
  // The word joiners keep the score on one line.
  return `${nameA} ${a.main}\u2060–\u2060${b.main} ${nameB}`;
}

/** A match in play as one line: "Hawks 12–14 Warriors, set 2". */
export function liveLine(m: Match, matches: Match[]): string {
  const set = m.sets && m.sets.length > 1 ? `, set ${m.sets.length}` : '';
  return `${scoreLine(m, matches)}${set}`;
}

/** Why a finished match can no longer be corrected, or null if it still can. */
export function lockReason(m: Match, data: BracketView): string | null {
  if (m.stage === 'group') {
    const started = data.matches.some(
      (x) => x.stage === 'knockout' && isPlayable(x) && (x.isLive || x.status === 'done'),
    );
    return started ? 'Group results are locked because a knockout match has already started.' : null;
  }
  const next = m.nextMatchId ? data.matches.find((x) => x._id === m.nextMatchId) : undefined;
  return next && (next.status === 'done' || next.isLive)
    ? 'This result is locked because the next match has already started.'
    : null;
}

/** What a corrected group result, or new points for a win, did to the knockout: "Titans go through instead of Hawks." */
export function knockoutChangeLine(
  change: NonNullable<FunctionReturnType<typeof api.bracket.recordResult>>,
  data: BracketView,
): string {
  const teams = data.standings.flatMap((g) => g.rows);
  const names = (ids: string[]) =>
    new Intl.ListFormat('en').format(ids.map((id) => teams.find((t) => t.teamId === id)?.name ?? 'Another team'));
  return change.through.length > 0
    ? `${names(change.through)} go through instead of ${names(change.out)}.`
    : 'The same teams go through, but the knockout pairings have changed.';
}

/** The scoring half of a match, saved or still being typed in. */
export type Scored = Pick<Match, 'scoreA' | 'scoreB' | 'sets' | 'cricket' | 'decidedFor'>;

/** What gets sent when a result is saved. */
export type Result = FunctionArgs<typeof api.bracket.recordResult>['result'];

/** The running score as a result. A set nobody has scored in doesn't count. */
export function resultOf(m: Match): Result {
  if (m.cricket) return { kind: 'innings', cricket: m.cricket };
  if (m.sets) return { kind: 'sets', sets: m.sets.filter((s) => s.a > 0 || s.b > 0) };
  return { kind: 'points', a: m.scoreA ?? 0, b: m.scoreB ?? 0 };
}

/** The match fields a result would leave behind, for showing it before it's saved. */
export function scoredFrom(r: Result, decidedFor?: Side): Scored {
  if (r.kind === 'innings') {
    return { scoreA: r.cricket.a.runs, scoreB: r.cricket.b.runs, cricket: r.cricket, decidedFor };
  }
  if (r.kind === 'sets') {
    const won = setsWon(r.sets);
    return { scoreA: won.a, scoreB: won.b, sets: r.sets };
  }
  return { scoreA: r.a, scoreB: r.b, decidedFor };
}

/** Who is ahead: by sets, runs or points, then by whatever broke the tie. */
export function winningSide(m: Scored): Side | null {
  const a = m.scoreA ?? 0;
  const b = m.scoreB ?? 0;
  return a > b ? 'A' : b > a ? 'B' : (m.decidedFor ?? null);
}

/** Which side to highlight during play: ahead in this set, batting, or in front. */
export function sideOnTop(m: Match): Side | null {
  if (m.cricket) return battingSide(m.cricket);
  const set = m.sets?.[m.sets.length - 1];
  const [a, b] = set ? [set.a, set.b] : [m.scoreA ?? 0, m.scoreB ?? 0];
  return a > b ? 'A' : b > a ? 'B' : null;
}

/** One side's score as people say it, with the small print beside it. */
export function sideScore(m: Match, side: Side): { main: string; note: string | null } {
  if (m.cricket) {
    const c = m.cricket;
    if (m.isLive && c.innings === 1 && side !== c.first) return { main: '–', note: 'Yet to bat' };
    const inn = inningsOf(c, side);
    const overs = `${formatOvers(inn.balls)} ov`;
    return isAllOut(c, side)
      ? { main: String(inn.runs), note: `All out, ${overs}` }
      : { main: `${inn.runs}/${inn.wickets}`, note: overs };
  }
  if (m.sets) {
    const key = side === 'A' ? 'a' : 'b';
    // During play the points matter most. Afterwards it's the sets, unless there was only one.
    if (m.isLive || m.sets.length === 1) return { main: String(m.sets[m.sets.length - 1][key]), note: null };
    return { main: String(setsWon(m.sets)[key]), note: null };
  }
  return { main: String((side === 'A' ? m.scoreA : m.scoreB) ?? 0), note: null };
}

/** The word joiners keep each score on one line. */
const setLine = (sets: SetScore[]) => sets.map((s) => `${s.a}\u2060–\u2060${s.b}`).join(', ');

/** The line under a score: set scores, a run chase, or how a tie was broken. */
export function scoreNote(m: Match, matches: Match[], sport: Sport): string | null {
  if (m.isLive && m.sets) {
    const before = m.sets.slice(0, -1);
    if (before.length === 0) return null;
    // Names the winner of each set, since the team in front now may have lost the last one.
    // The word joiners keep 25–21 on one line.
    const last = before[before.length - 1];
    const winner = sideName(m, last.a > last.b ? 'A' : 'B', matches);
    return `${winner} won set ${before.length}, ${Math.max(last.a, last.b)}\u2060–\u2060${Math.min(last.a, last.b)}`;
  }
  if (m.isLive && m.cricket) {
    // On a card nothing else says who is batting.
    const line = chaseLine(m.cricket);
    return line.startsWith('Need') ? `${sideName(m, battingSide(m.cricket), matches)} n${line.slice(1)}` : line;
  }
  if (m.status !== 'done') return null;
  if (m.cricket || m.decidedFor) {
    return resultLine(sideName(m, 'A', matches), sideName(m, 'B', matches), m, sport);
  }
  return m.sets && m.sets.length > 1 ? setLine(m.sets) : null;
}

/** "Need 41 from 28 balls", or how the first innings stands. */
export function chaseLine(c: Cricket): string {
  const chasing = otherSide(c.first);
  const first = inningsOf(c, c.first);
  if (c.innings === 1) return isInningsOver(c) ? `Target ${first.runs + 1}` : `First innings, ${c.overs} overs`;
  const chase = inningsOf(c, chasing);
  const need = first.runs + 1 - chase.runs;
  if (need <= 0) return 'Target passed';
  if (isInningsOver(c)) return need === 1 ? 'Scores level' : `${need - 1} short of level`;
  const balls = c.overs * 6 - chase.balls;
  return `Need ${need} from ${balls} ${balls === 1 ? 'ball' : 'balls'}`;
}

/** "Royals win by 12 runs" or "Hawks win 2 sets to 1", for confirming and announcing results. */
export function resultLine(nameA: string, nameB: string, m: Scored, sport: Sport = 'other'): string {
  const a = m.scoreA ?? 0;
  const b = m.scoreB ?? 0;
  const side = winningSide(m);
  if (!side) return m.cricket ? `A tie on ${a}` : `A draw, ${a} each`;
  const name = side === 'A' ? nameA : nameB;
  if (a === b) return `${name} ${(m.cricket ? SPORTS.cricket : SPORTS[sport]).decider.result}`;
  if (m.cricket) {
    const by =
      side === m.cricket.first
        ? ([Math.abs(a - b), 'run'] as const)
        : ([m.cricket.wickets - inningsOf(m.cricket, side).wickets, 'wicket'] as const);
    return `${name} win by ${by[0]} ${by[1]}${by[0] === 1 ? '' : 's'}`;
  }
  if (m.sets && m.sets.length === 1) {
    const { a: x, b: y } = m.sets[0];
    return `${name} win ${Math.max(x, y)}–${Math.min(x, y)}`;
  }
  if (m.sets) return `${name} win ${Math.max(a, b)} ${Math.max(a, b) === 1 ? 'set' : 'sets'} to ${Math.min(a, b)}`;
  return `${name} win ${Math.max(a, b)}–${Math.min(a, b)}`;
}
