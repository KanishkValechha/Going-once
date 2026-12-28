import type { Doc, Id } from '../_generated/dataModel';
import type { QueryCtx } from '../_generated/server';

type Player = Pick<Doc<'players'>, '_id' | 'name' | 'isCaptain' | 'status' | 'soldToTeamId'>;

/** The captain a team has, or null. Players still in the pool don't lead anybody yet. */
export function captainOf<P extends Player>(players: P[], teamId: string): P | null {
  return players.find((p) => p.isCaptain && p.status === 'sold' && p.soldToTeamId === teamId) ?? null;
}

/** The captain a team already has, if that is somebody other than this player. */
export function otherCaptain(players: Player[], teamId: string, playerId: Id<'players'>): Player | null {
  return captainOf(
    players.filter((p) => p._id !== playerId),
    teamId,
  );
}

/** Why nobody else can become a captain, or null if somebody can. With more captains than teams, one could never get a team. */
export function whyNoMoreCaptains({ captains, teams }: { captains: number; teams: number }): string | null {
  if (teams === 0) return 'Add a team first, then choose its captain.';
  if (captains < teams) return null;
  return 'There is already a captain for every team. To choose someone else, first untick one as captain in Squads.';
}

/** Why a team can't be removed, or null if its place isn't needed for a captain. */
export function whyCaptainsNeedTeam(name: string, { captains, teams }: { captains: number; teams: number }) {
  if (captains < teams) return null;
  return `${name} can’t be removed while there is a captain for every team. First untick one as captain in Squads`;
}

/** Every captain in a tournament, by index so that none is missed however many players there are. */
export async function listCaptains(ctx: QueryCtx, tournamentId: Id<'tournaments'>) {
  return await ctx.db
    .query('players')
    .withIndex('by_tournament_and_isCaptain', (q) => q.eq('tournamentId', tournamentId).eq('isCaptain', true))
    .take(1000);
}

/** The captain who keeps this player out of a team, or null. Only another captain is ever in the way. */
export async function captainInTheWay(ctx: QueryCtx, player: Doc<'players'>, teamId: Id<'teams'>) {
  if (!player.isCaptain) return null;
  return otherCaptain(await listCaptains(ctx, player.tournamentId), teamId, player._id);
}

export async function countCaptainsAndTeams(ctx: QueryCtx, tournamentId: Id<'tournaments'>) {
  const captains = await listCaptains(ctx, tournamentId);
  const teams = await ctx.db
    .query('teams')
    .withIndex('by_tournament', (q) => q.eq('tournamentId', tournamentId))
    .take(100);
  return { captains: captains.length, teams: teams.length };
}
