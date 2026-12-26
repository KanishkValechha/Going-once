import type { Doc, Id } from '../_generated/dataModel';
import type { QueryCtx } from '../_generated/server';

type Player = Pick<Doc<'players'>, '_id' | 'name' | 'isCaptain' | 'status' | 'soldToTeamId'>;

/** The captain a team already has, if that is somebody other than this player. */
export function otherCaptain(players: Player[], teamId: string, playerId: Id<'players'>): Player | null {
  return (
    players.find((p) => p.isCaptain && p.status === 'sold' && p.soldToTeamId === teamId && p._id !== playerId) ?? null
  );
}

/** Why nobody else can become a captain, or null if somebody can. With more captains than teams, one could never get a team. */
export function whyNoMoreCaptains({ captains, teams }: { captains: number; teams: number }): string | null {
  if (teams === 0) return 'Add a team first, then choose its captain.';
  if (captains < teams) return null;
  return 'There is already a captain for every team. To choose someone else, first untick one in Squads, under Captains.';
}

/** Why a team can't be removed, or null if its place isn't needed for a captain. */
export function whyCaptainsNeedTeam(name: string, { captains, teams }: { captains: number; teams: number }) {
  if (captains < teams) return null;
  return `${name} can’t be removed while there is a captain for every team. First untick one in Squads, under Captains`;
}

/** The captain who keeps this player out of a team, or null. Only another captain is ever in the way. */
export async function captainInTheWay(ctx: QueryCtx, player: Doc<'players'>, teamId: Id<'teams'>) {
  if (!player.isCaptain) return null;
  const sold = await ctx.db
    .query('players')
    .withIndex('by_tournament_and_status', (q) => q.eq('tournamentId', player.tournamentId).eq('status', 'sold'))
    .take(1000);
  return otherCaptain(sold, teamId, player._id);
}

export async function countCaptainsAndTeams(ctx: QueryCtx, tournamentId: Id<'tournaments'>) {
  const players = await ctx.db
    .query('players')
    .withIndex('by_tournament_and_sortOrder', (q) => q.eq('tournamentId', tournamentId))
    .take(1000);
  const teams = await ctx.db
    .query('teams')
    .withIndex('by_tournament', (q) => q.eq('tournamentId', tournamentId))
    .take(100);
  return { captains: players.filter((p) => p.isCaptain).length, teams: teams.length };
}
