import { Doc, Id } from '../_generated/dataModel';
import { rateBalls } from './scoring';

type Standing = {
  teamId: Id<'teams'>;
  played: number;
  win: number;
  draw: number;
  loss: number;
  /** Table points. */
  points: number;
  /** Sets won minus sets lost. Always 0 outside set sports. */
  setDiff: number;
  /** Points or goals scored minus conceded, or net run rate in cricket. */
  net: number;
};

/** Runs and balls for and against, summed so net run rate is worked out once at the end. */
type RunTally = { scored: number; faced: number; conceded: number; bowled: number };

const perOver = (runs: number, balls: number) => (balls > 0 ? (runs * 6) / balls : 0);

/**
 * League table for a set of group matches: `winPoints` for a win, 1 for a draw.
 * Level teams are split by set difference, then by the margin across all their
 * matches (a 25-21 set adds +4, and in cricket the margin is net run rate),
 * then by wins. What a match adds depends on how it was scored.
 */
export function computeStandings(matches: Doc<'matches'>[], { winPoints }: { winPoints: number }): Standing[] {
  const teamIds = new Set(matches.flatMap((m) => [m.teamAId, m.teamBId].filter((id) => id !== undefined)));
  const table = new Map<Id<'teams'>, Standing>();
  const runs = new Map<Id<'teams'>, RunTally>();
  for (const id of teamIds) {
    table.set(id, { teamId: id, played: 0, win: 0, draw: 0, loss: 0, points: 0, setDiff: 0, net: 0 });
  }
  for (const m of matches) {
    if (m.status !== 'done' || !m.teamAId || !m.teamBId) continue;
    const a = table.get(m.teamAId);
    const b = table.get(m.teamBId);
    if (!a || !b) continue;
    const sa = m.scoreA ?? 0;
    const sb = m.scoreB ?? 0;
    a.played++;
    b.played++;
    if (sa === sb) {
      a.draw++;
      b.draw++;
      a.points += 1;
      b.points += 1;
    } else {
      const [won, lost] = sa > sb ? [a, b] : [b, a];
      won.win++;
      won.points += winPoints;
      lost.loss++;
    }

    if (m.cricket) {
      const facedA = rateBalls(m.cricket, 'A');
      const facedB = rateBalls(m.cricket, 'B');
      for (const [id, scored, faced, conceded, bowled] of [
        [m.teamAId, sa, facedA, sb, facedB],
        [m.teamBId, sb, facedB, sa, facedA],
      ] as const) {
        const t = runs.get(id) ?? { scored: 0, faced: 0, conceded: 0, bowled: 0 };
        runs.set(id, {
          scored: t.scored + scored,
          faced: t.faced + faced,
          conceded: t.conceded + conceded,
          bowled: t.bowled + bowled,
        });
      }
      continue;
    }
    const margin = m.sets ? m.sets.reduce((sum, x) => sum + x.a - x.b, 0) : sa - sb;
    a.net += margin;
    b.net -= margin;
    if (m.sets) {
      a.setDiff += sa - sb;
      b.setDiff += sb - sa;
    }
  }
  for (const [id, t] of runs) {
    const row = table.get(id);
    if (row) row.net = perOver(t.scored, t.faced) - perOver(t.conceded, t.bowled);
  }
  return [...table.values()].sort(
    (x, y) => y.points - x.points || y.setDiff - x.setDiff || y.net - x.net || y.win - x.win,
  );
}
