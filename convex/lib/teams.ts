import type { Doc } from '../_generated/dataModel';

/** The name for a team that was removed while it still had matches. That can't happen any more, but it used to. */
export const REMOVED_TEAM = 'Removed team';

/** Why a team can't be removed and what to do instead, or null if it can. */
export function whyTeamStays(
  { _id, name }: Pick<Doc<'teams'>, '_id' | 'name'>,
  matches: Pick<Doc<'matches'>, 'teamAId' | 'teamBId' | 'isBye' | 'isLive' | 'status'>[],
): string | null {
  if (!matches.some((m) => m.teamAId === _id || m.teamBId === _id)) return null;
  return matches.some((m) => !m.isBye && (m.isLive || m.status === 'done'))
    ? `Scores are already in, so ${name} can’t be removed. If they dropped out, give the win to each team they still have to play. To start over, delete the matches first`
    : `${name} can’t be removed while they have matches to play. Delete the matches first, then draw again without them`;
}
