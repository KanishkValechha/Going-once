/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { beforeEach, describe, expect, test } from 'vitest';
import { api } from './_generated/api';
import { Id } from './_generated/dataModel';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');

let t: ReturnType<typeof convexTest>;
let tournamentId: Id<'tournaments'>;
let token: string;
let hawks: Id<'teams'>;

const organizer = () => t.withIdentity({ tokenIdentifier: 'org' });
const addTeam = (name: string) => organizer().mutation(api.teams.create, { tournamentId, name });
const removeTeam = (teamId: Id<'teams'>) => organizer().mutation(api.teams.remove, { teamId });
const draw = (format: 'single_elimination' | 'round_robin' | 'groups_knockout') =>
  organizer().mutation(api.bracket.generate, { tournamentId, format });
const view = async () => (await organizer().query(api.bracket.view, { tournamentId }))!;
type Match = Awaited<ReturnType<typeof view>>['matches'][number];
const record = (m: Match, a: number, b: number) =>
  organizer().mutation(api.bracket.recordResult, { matchId: m._id, result: { kind: 'points', a, b } });
const stored = () =>
  t.run(async (ctx) => [await ctx.db.query('teams').collect(), await ctx.db.query('matches').collect()]);

/** Hawks win everything they can, and nobody else plays unless `all`. */
async function play(all = false) {
  for (const m of (await view()).matches) {
    if (!m.teamAId || !m.teamBId) continue;
    if (all || m.teamAId === hawks || m.teamBId === hawks)
      await record(m, m.teamBId === hawks ? 0 : 2, m.teamBId === hawks ? 2 : 0);
  }
}

beforeEach(async () => {
  t = convexTest(schema, modules);
  await t.run((ctx) => ctx.db.insert('users', { tokenIdentifier: 'org', email: 'org@example.com', role: 'member' }));
  tournamentId = await organizer().mutation(api.tournaments.create, { name: 'Cup', sport: 'football' });
  hawks = await addTeam('Hawks');
  for (const name of ['Royals', 'Strikers', 'Titans']) await addTeam(name);
  await t.run((ctx) => ctx.db.patch('tournaments', tournamentId, { status: 'live' }));
  token = (await organizer().query(api.tournaments.get, { tournamentId }))!.viewerToken;
});

describe('removing a team that has matches', () => {
  test.each(['single_elimination', 'round_robin', 'groups_knockout'] as const)(
    'is refused before any score, and changes nothing (%s)',
    async (format) => {
      await draw(format);
      const before = await stored();
      await expect(removeTeam(hawks)).rejects.toThrow('Delete the matches, remove Hawks, then draw again');
      expect(await stored()).toEqual(before);
    },
  );

  test('is refused once scores are in, with a way to keep them', async () => {
    await draw('round_robin');
    await play();
    const before = await stored();
    await expect(removeTeam(hawks)).rejects.toThrow(
      'enter a winning score for the other team in each match they have left',
    );
    expect(await stored()).toEqual(before);
  });

  test('is refused while a match is on', async () => {
    await draw('round_robin');
    await organizer().mutation(api.bracket.startMatch, { matchId: (await view()).matches[0]._id });
    await expect(removeTeam(hawks)).rejects.toThrow('Scores are already in');
  });

  test('is refused in the knockout, for the winner and for a team that is out', async () => {
    await draw('single_elimination');
    await play();
    const semi = (await view()).matches.find((m) => m.winnerTeamId === hawks)!;
    await expect(removeTeam(hawks)).rejects.toThrow('Scores are already in');
    await expect(removeTeam(semi.teamAId === hawks ? semi.teamBId! : semi.teamAId!)).rejects.toThrow(
      'Scores are already in',
    );
  });

  test('a bye alone is not a score', async () => {
    await removeTeam((await stored())[0].at(-1)!._id as Id<'teams'>);
    await draw('single_elimination');
    const bye = (await view()).matches.find((m) => m.isBye)!;
    await expect(removeTeam((bye.teamAId ?? bye.teamBId)!)).rejects.toThrow('then draw again');
  });

  test('works once the matches are deleted, and the next draw is without them', async () => {
    await draw('round_robin');
    await organizer().mutation(api.bracket.reset, { tournamentId });
    await removeTeam(hawks);
    await draw('round_robin');
    const { matches } = await view();
    expect(matches).toHaveLength(3);
    expect(matches.flatMap((m) => [m.teamAId, m.teamBId])).not.toContain(hawks);
  });

  test('a team added after the draw can still go', async () => {
    await draw('round_robin');
    await play();
    const late = await addTeam('Falcons');
    await removeTeam(late);
    expect((await stored())[0]).toHaveLength(4);
  });
});

// Can't happen any more, but there may be some from before.
describe('a tournament that a team was already removed from', () => {
  const vanish = () => t.run((ctx) => ctx.db.delete('teams', hawks));

  test('names them in the matches, the table and as champion', async () => {
    await draw('round_robin');
    await play(true);
    await vanish();
    const { matches, standings } = await view();
    expect(matches.flatMap((m) => [m.teamAName, m.teamBName])).not.toContain(null);
    expect(matches.filter((m) => m.winnerName === 'Removed team')).toHaveLength(3);
    expect(standings[0].rows[0]).toMatchObject({ name: 'Removed team', points: 9 });
    expect(await t.query(api.live.phase, { token })).toMatchObject({ phase: 'completed', champion: 'Removed team' });
    expect(await t.query(api.live.bracket, { token })).toMatchObject({ standings });
  });

  test('leaves a place nobody has reached yet without a name, and can be played on', async () => {
    await draw('single_elimination');
    await vanish();
    expect((await view()).matches.find((m) => m.round === 1)).toMatchObject({ teamAName: null, teamBName: null });
    await play(true);
    const final = (await view()).matches.find((m) => m.round === 1)!;
    expect([final.teamAName, final.teamBName]).toContain('Removed team');
  });

  test('sends them through by name, and the team they meet can be given the win', async () => {
    await draw('groups_knockout');
    await vanish();
    await play(true);
    const semi = (await view()).matches.find(
      (m) => m.stage === 'knockout' && (m.teamAId === hawks || m.teamBId === hawks),
    )!;
    const opponent = semi.teamAId === hawks ? semi.teamBName : semi.teamAName;
    expect([semi.teamAName, semi.teamBName]).toContain('Removed team');
    await record(semi, semi.teamAId === hawks ? 0 : 1, semi.teamAId === hawks ? 1 : 0);
    const final = (await view()).matches.find((m) => m.label === 'Final')!;
    expect([final.teamAName, final.teamBName]).toContain(opponent);
  });
});
