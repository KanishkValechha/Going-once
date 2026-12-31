import { bibFor } from '@/helpers/bibs';

/** Eight teams for the format pictures, so every format is shown with the same number. A team is its place in this list. */
export const TEAMS = ['R', 'H', 'S', 'T', 'K', 'P', 'L', 'W'].map((letter, i) => ({ letter, bib: bibFor(i) }));
export const ALL_TEAMS = TEAMS.map((_, i) => i);

/** Best first. The better team always wins, so the pictures play out the same every time. */
const RANKING = [2, 5, 0, 4, 7, 6, 1, 3];
const isBetter = (a: number, b: number) => RANKING.indexOf(a) - RANKING.indexOf(b);

const winnerOf = (a: number, b: number) => (isBetter(a, b) < 0 ? a : b);

/** The table after some matches, top first. */
export function tableAfter(teams: number[], matches: [number, number][], winPoints: number) {
  const wins = (team: number) => matches.filter(([a, b]) => winnerOf(a, b) === team).length;
  return teams
    .map((team) => ({ team, points: wins(team) * winPoints }))
    .sort((a, b) => b.points - a.points || isBetter(a.team, b.team));
}

/** Who plays in each round of a knockout, in the order of the draw, down to the winner. */
export function knockoutRounds(slots: number[]): number[][] {
  if (slots.length === 1) return [slots];
  const winners = slots.filter((_, i) => i % 2 === 0).map((team, i) => winnerOf(team, slots[i * 2 + 1]));
  return [slots, ...knockoutRounds(winners)];
}
