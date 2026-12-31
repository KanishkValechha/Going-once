/**
 * What has to be there before the public link opens, or null. It only stops a page with nothing on it: squads don't have
 * to be full, and nobody needs an auction to play matches.
 */
export function whyNotOnAir(counts: { teamCount: number; playerCount: number; matchCount: number }): string | null {
  if (counts.teamCount === 0) return 'Add at least two teams before you go on air';
  if (counts.teamCount === 1) return 'Add one more team before you go on air';
  if (counts.playerCount === 0 && counts.matchCount === 0) {
    return 'Add players to auction, or draw the matches, before you go on air';
  }
  return null;
}
