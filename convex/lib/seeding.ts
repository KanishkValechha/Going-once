/**
 * Who goes where in a draw, without touching the database: the random order, the
 * places in a knockout, and the names of its rounds and groups.
 */

/** Fisher–Yates shuffle (in place), returning the same array. */
export function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Everyone against everyone once, round by round, via the circle method. If the team count is odd a virtual bye rotates
 * through, giving each team one rest round. The first of each pair is at home.
 */
export function roundRobinRounds<T>(teams: T[]): [T, T][][] {
  let order: (T | null)[] = teams.length % 2 === 1 ? [...teams, null] : [...teams];
  const n = order.length;
  const rounds: [T, T][][] = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs: [T, T][] = [];
    for (let i = 0; i < n / 2; i++) {
      const [home, away] = [order[i], order[n - 1 - i]];
      if (home !== null && away !== null) pairs.push([home, away]);
    }
    rounds.push(pairs);
    // Rotate: keep index 0 fixed, move the last into position 1.
    order = [order[0], order[n - 1], ...order.slice(1, n - 1)];
  }
  return rounds;
}

/** Smallest power of two >= n (min 2). */
export function nextPow2(n: number): number {
  let p = 2;
  while (p < n) p *= 2;
  return p;
}

/**
 * Standard single-elimination seed order for a bracket of `size` slots.
 * Returns a length-`size` array where entry i is the 1-indexed seed that belongs
 * in slot i. This is the classic recursive pairing (1 plays the lowest seed,
 * etc.) so that, with byes assigned to the highest seed numbers, no two byes ever
 * land in the same opening match.
 */
export function seedSlots(size: number): number[] {
  let slots = [1];
  while (slots.length < size) {
    const sum = slots.length * 2 + 1;
    const next: number[] = [];
    for (const s of slots) {
      next.push(s);
      next.push(sum - s);
    }
    slots = next;
  }
  return slots;
}

/** Knockout round name from the number of teams contesting that round. */
export function knockoutRoundLabel(teamsInRound: number): string {
  if (teamsInRound === 2) return 'Final';
  if (teamsInRound === 4) return 'Semifinal';
  if (teamsInRound === 8) return 'Quarterfinal';
  return `Round of ${teamsInRound}`;
}

/** "Group A" for the first group. */
export const groupName = (index: number) => `Group ${String.fromCharCode(65 + index)}`;

/** Qualifier seed labels in the order they fill the knockout (winners, then runners-up …). */
export function orderedQualifierLabels(groupCount: number, advancePerGroup: number): string[] {
  const labels: string[] = [];
  for (let pos = 0; pos < advancePerGroup; pos++) {
    for (let g = 0; g < groupCount; g++) {
      labels.push(`${groupName(g)} #${pos + 1}`);
    }
  }
  return labels;
}
