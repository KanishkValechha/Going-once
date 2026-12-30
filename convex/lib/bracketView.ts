import { Id } from '../_generated/dataModel';
import { QueryCtx } from '../_generated/server';
import { groupName } from './seeding';
import { rulesOf } from './sports';
import { computeStandings } from './standings';
import { REMOVED_TEAM } from './teams';

/**
 * Build the full bracket payload for rendering: meta, matches enriched with team
 * names/logos, and computed group standings. Returns null when no bracket exists
 * yet. Shared by the admin `view` query and the public `live.bracket` query so
 * both render identically — only the access check differs at the call site.
 */
export async function buildBracketView(ctx: QueryCtx, tournamentId: Id<'tournaments'>) {
  const bracket = await ctx.db
    .query('brackets')
    .withIndex('by_tournament', (q) => q.eq('tournamentId', tournamentId))
    .unique();
  if (!bracket) return null;

  const tournament = await ctx.db.get('tournaments', tournamentId);
  const scoring = rulesOf(tournament ?? {});
  const teams = await ctx.db
    .query('teams')
    .withIndex('by_tournament', (q) => q.eq('tournamentId', tournamentId))
    .take(100);
  const teamById = new Map(teams.map((t) => [t._id, t]));
  const nameOf = (id: Id<'teams'> | undefined) => (id ? (teamById.get(id)?.name ?? REMOVED_TEAM) : null);
  const logoOf = async (id: Id<'teams'> | undefined) => {
    const logoStorageId = id ? teamById.get(id)?.logoStorageId : undefined;
    return logoStorageId ? await ctx.storage.getUrl(logoStorageId) : null;
  };

  const matches = await ctx.db
    .query('matches')
    .withIndex('by_bracket', (q) => q.eq('bracketId', bracket._id))
    .take(2000);

  const enriched = (
    await Promise.all(
      matches.map(async (m) => ({
        ...m,
        teamAName: nameOf(m.teamAId),
        teamBName: nameOf(m.teamBId),
        winnerName: nameOf(m.winnerTeamId),
        teamALogo: await logoOf(m.teamAId),
        teamBLogo: await logoOf(m.teamBId),
      })),
    )
  ).sort((a, b) => a.round - b.round || a.slot - b.slot);

  // Group standings (round robin = one group at index 0).
  const groupIndexes = [...new Set(matches.filter((m) => m.stage === 'group').map((m) => m.groupIndex ?? 0))].sort(
    (a, b) => a - b,
  );
  const standings = groupIndexes.map((gi) => {
    const gm = matches.filter((m) => m.stage === 'group' && (m.groupIndex ?? 0) === gi);
    const rows = computeStandings(gm, scoring).map((s) => ({
      ...s,
      name: nameOf(s.teamId) ?? '—',
    }));
    return {
      groupIndex: gi,
      label: groupName(gi),
      rows,
    };
  });

  return {
    bracket: {
      _id: bracket._id,
      format: bracket.format,
      groupCount: bracket.groupCount ?? null,
      advancePerGroup: bracket.advancePerGroup ?? null,
      knockoutSeeded: bracket.knockoutSeeded ?? false,
    },
    ...scoring,
    matches: enriched,
    standings,
    teamCount: teams.length,
  };
}
