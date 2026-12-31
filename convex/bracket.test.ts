/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { beforeEach, describe, expect, test } from 'vitest';
import { api } from './_generated/api';
import { Id } from './_generated/dataModel';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');

let t: ReturnType<typeof convexTest>;
let tournamentId: Id<'tournaments'>;
const organizer = () => t.withIdentity({ tokenIdentifier: 'org' });

const view = async () => (await organizer().query(api.bracket.view, { tournamentId }))!;
type Match = Awaited<ReturnType<typeof view>>['matches'][number];

const points = (a: number, b: number) => ({ kind: 'points' as const, a, b });
const record = (m: Match, a: number, b: number) =>
  organizer().mutation(api.bracket.recordResult, { matchId: m._id, result: points(a, b) });
const start = (m: Match) => organizer().mutation(api.bracket.startMatch, { matchId: m._id });

const knockout = async (round?: number) =>
  (await view()).matches.filter((m) => m.stage === 'knockout' && (round === undefined || m.round === round));
/** Every stored knockout match, to compare field by field. */
const stored = () =>
  t.run(async (ctx) => (await ctx.db.query('matches').collect()).filter((m) => m.stage === 'knockout'));
const seeds = async () => {
  const { standings } = await view();
  return (group: number, place: number) => standings[group].rows[place - 1].teamId;
};

beforeEach(async () => {
  t = convexTest(schema, modules);
  await t.run((ctx) => ctx.db.insert('users', { tokenIdentifier: 'org', email: 'org@example.com', role: 'member' }));
  tournamentId = await organizer().mutation(api.tournaments.create, { name: 'Cup', sport: 'football' });
});

/**
 * Plays every group match but the last, which then decides who goes through:
 * its two teams have lost to everyone above them in the group.
 */
async function playGroups(teams: number, groupCount: number, advancePerGroup: number): Promise<Match> {
  for (let i = 0; i < teams; i++) {
    await organizer().mutation(api.teams.create, { tournamentId, name: `Team ${i + 1}` });
  }
  await organizer().mutation(api.bracket.generate, {
    tournamentId,
    format: 'groups_knockout',
    groupCount,
    advancePerGroup,
  });
  const matches = (await view()).matches.filter((m) => m.stage === 'group');
  const last = matches.filter((m) => m.groupIndex === groupCount - 1).at(-1)!;
  const strength = (id?: Id<'teams'>) => (id === last.teamAId || id === last.teamBId ? 0 : 1);
  for (const m of matches) {
    if (m._id === last._id) continue;
    const aWins = strength(m.teamAId) >= strength(m.teamBId);
    await record(m, aWins ? 1 : 0, aWins ? 0 : 1);
  }
  return last;
}

describe('correcting the last group result', () => {
  test('sends the right team through', async () => {
    const last = await playGroups(6, 2, 2);
    expect(await record(last, 1, 3)).toBeNull();
    const wrong = await knockout(0);
    expect(wrong.flatMap((m) => [m.teamAId, m.teamBId])).toContain(last.teamBId);

    const change = await record(last, 3, 1);

    expect(change).toEqual({ through: [last.teamAId], out: [last.teamBId] });
    const seed = await seeds();
    expect((await knockout(0)).map((m) => [m.teamAId, m.teamBId, m.status])).toEqual([
      [seed(0, 1), seed(1, 2), 'ready'],
      [seed(1, 1), seed(0, 2), 'ready'],
    ]);
  });

  test.each([
    { teams: 6, groups: 2, advance: 2, byes: 0 },
    { teams: 6, groups: 3, advance: 1, byes: 1 },
    { teams: 9, groups: 3, advance: 2, byes: 2 },
    { teams: 10, groups: 5, advance: 1, byes: 3 },
  ])('undoes the first filling completely with $byes byes', async ({ teams, groups, advance, byes }) => {
    const last = await playGroups(teams, groups, advance);
    await record(last, 3, 1);
    const right = await stored();
    expect(right.filter((m) => m.isBye)).toHaveLength(byes);

    await record(last, 1, 3);
    const wrong = await stored();
    expect(wrong).not.toEqual(right);
    // Nothing of the team that went out is left, in any round.
    expect(JSON.stringify(wrong)).not.toContain(last.teamAId);

    // The same matches with the same teams, statuses, winners and placeholders.
    await record(last, 3, 1);
    expect(await stored()).toEqual(right);
  });

  test('a corrected bye moves the right team on, and byes do not lock the groups', async () => {
    // Three groups of two, and the winner of the first one goes straight to the final.
    const last = await playGroups(6, 3, 1);
    await record(last, 1, 3);
    const first = (await view()).matches.find((m) => m.stage === 'group' && m.groupIndex === 0)!;
    const winner = first.scoreA! > first.scoreB! ? first.teamBId : first.teamAId;
    await record(first, first.scoreB!, first.scoreA!);

    const [bye] = (await knockout(0)).filter((m) => m.isBye);
    const [final] = await knockout(1);
    expect(bye).toMatchObject({ teamAId: winner, winnerTeamId: winner, status: 'done' });
    expect(final).toMatchObject({ teamAId: winner, status: 'pending' });
    expect(final.teamBId).toBeUndefined();
  });

  test('leaves the knockout alone when nobody new goes through', async () => {
    const last = await playGroups(9, 3, 2);
    await record(last, 3, 1);
    const before = await stored();
    expect(await record(last, 4, 1)).toBeNull();
    expect(await stored()).toEqual(before);
  });

  test('keeps anything else set on a match that gets a new team', async () => {
    const last = await playGroups(6, 2, 2);
    await record(last, 3, 1);
    const semi = (await knockout(0)).find((m) => [m.teamAId, m.teamBId].includes(last.teamAId))!;
    await t.run((ctx) => ctx.db.patch('matches', semi._id, { label: 'Centre court' }));
    await record(last, 1, 3);
    const now = (await knockout(0)).find((m) => m._id === semi._id)!;
    expect([now.teamAId, now.teamBId]).toContain(last.teamBId);
    expect(now.label).toBe('Centre court');
  });

  test.each([
    { teams: 9, advance: 2, round: 0 },
    // Here both of them have a bye first.
    { teams: 12, advance: 3, round: 1 },
  ])('two teams of one group who meet and swap places still have the same match: $teams teams', async (c) => {
    // First and second in Group C meet in their first knockout match.
    const last = await playGroups(c.teams, 3, c.advance);
    await record(last, 3, 1);
    const seed = await seeds();
    const [first, second] = [seed(2, 1), seed(2, 2)];
    const before = await stored();
    const match = before.find((m) => m.teamAId === first && m.teamBId === second);
    expect(match).toMatchObject({ round: c.round, status: 'ready' });

    const between = (await view()).matches.find(
      (m) => m.stage === 'group' && [m.teamAId, m.teamBId].every((id) => id === first || id === second),
    )!;
    const secondIsA = between.teamAId === second;
    const change = await record(between, secondIsA ? 9 : 0, secondIsA ? 0 : 9);

    expect((await seeds())(2, 1)).toBe(second);
    expect(change).toBeNull();
    expect(await stored()).toEqual(before);
  });

  test('reports a change when the same teams meet different opponents', async () => {
    const last = await playGroups(4, 2, 2);
    await record(last, 3, 1);
    const change = await record(last, 1, 3);
    expect(change).toEqual({ through: [], out: [] });
    const seed = await seeds();
    expect((await knockout(0)).map((m) => [m.teamAId, m.teamBId])).toEqual([
      [seed(0, 1), seed(1, 2)],
      [seed(1, 1), seed(0, 2)],
    ]);
  });

  test('any group result can be corrected, not only the last one', async () => {
    const last = await playGroups(6, 2, 2);
    await record(last, 3, 1);
    const first = (await view()).matches.find((m) => m.stage === 'group')!;
    await record(first, 5, 5);
    expect((await view()).matches.find((m) => m._id === first._id)).toMatchObject({ scoreA: 5, scoreB: 5 });
  });
});

describe('once a knockout match has started', () => {
  let last: Match;
  const locked = () => expect(record(last, 3, 1)).rejects.toThrow('A knockout match has already started');

  beforeEach(async () => {
    last = await playGroups(9, 3, 2);
    await record(last, 1, 3);
  });

  test('group results are locked and nothing changes', async () => {
    const [semi] = (await knockout(0)).filter((m) => m.status === 'ready');
    await start(semi);
    const before = await stored();
    await locked();
    expect((await view()).matches.find((m) => m._id === last._id)).toMatchObject({ scoreA: 1, scoreB: 3 });
    expect(await stored()).toEqual(before);
  });

  test('a start by mistake can be undone, which unlocks them', async () => {
    const [semi] = (await knockout(0)).filter((m) => m.status === 'ready');
    await start(semi);
    await organizer().mutation(api.bracket.cancelMatchStart, { matchId: semi._id });
    expect(await record(last, 3, 1)).toMatchObject({ through: [last.teamAId] });
  });

  test('a finished knockout match keeps them locked', async () => {
    const [semi] = (await knockout(0)).filter((m) => m.status === 'ready');
    await record(semi, 2, 0);
    await locked();
  });
});

describe('changing the points for a win after the groups', () => {
  type Change = { winPoints?: number; sport?: 'football' | 'basketball' | 'kabaddi'; name?: string };
  const save = (change: Change) => organizer().mutation(api.tournaments.update, { tournamentId, ...change });
  const inKnockout = async () => (await knockout(0)).flatMap((m) => [m.teamAId, m.teamBId]);
  /** What the table promises: first of one group against second of the other. */
  const promised = async () => {
    const seed = await seeds();
    return [seed(0, 1), seed(1, 2), seed(1, 1), seed(0, 2)];
  };

  /**
   * Two groups of four. In the second, one team drew every match and another won
   * one, drew one and lost one. With 3 points for a win the winner is ahead, 4 to 3.
   * With 2 they are level on 3 and the score difference puts the other one ahead.
   */
  async function playCloseGroup() {
    for (let i = 0; i < 8; i++) await organizer().mutation(api.teams.create, { tournamentId, name: `Team ${i + 1}` });
    await organizer().mutation(api.bracket.generate, {
      tournamentId,
      format: 'groups_knockout',
      groupCount: 2,
      advancePerGroup: 2,
    });
    const matches = (await view()).matches.filter((m) => m.stage === 'group');
    const teamsOf = (group: number) => [
      ...new Set(matches.filter((m) => m.groupIndex === group).flatMap((m) => [m.teamAId!, m.teamBId!])),
    ];
    const [first, winner, drawer, last] = teamsOf(1);
    const order = [...teamsOf(0), first, winner, drawer, last];
    for (const m of matches) {
      const drawn = m.teamAId === drawer || m.teamBId === drawer;
      const aWins = order.indexOf(m.teamAId!) < order.indexOf(m.teamBId!);
      const goals = m.teamAId === first || m.teamBId === first ? 2 : 1;
      await record(m, drawn || !aWins ? 0 : goals, drawn || aWins ? 0 : goals);
    }
    return { winner, drawer };
  }

  let winner: Id<'teams'>;
  let drawer: Id<'teams'>;
  beforeEach(async () => {
    ({ winner, drawer } = await playCloseGroup());
    expect(await inKnockout()).toContain(winner);
    expect(await inKnockout()).not.toContain(drawer);
  });

  test.each<[string, Change]>([
    ['the points', { winPoints: 2 }],
    ['the sport, as the settings form sends it', { sport: 'basketball', winPoints: 2 }],
  ])('sends the right team through after changing %s, and back again', async (_, change) => {
    const before = await stored();

    expect(await save(change)).toEqual({ through: [drawer], out: [winner] });
    expect(await inKnockout()).toEqual(await promised());
    expect(JSON.stringify(await stored())).not.toContain(winner);

    expect(await save({ sport: 'football', winPoints: 3 })).toEqual({ through: [winner], out: [drawer] });
    expect(await stored()).toEqual(before);
  });

  test('leaves the knockout alone when nobody new goes through', async () => {
    const before = await stored();
    expect(await save({ winPoints: 4 })).toBeNull();
    expect((await view()).winPoints).toBe(4);
    expect(await stored()).toEqual(before);
  });

  test('notices new points that only come with the sport', async () => {
    // Tournaments made before sports existed have neither, and count 2 for a win.
    await save({ winPoints: 2 });
    await t.run((ctx) => ctx.db.patch('tournaments', tournamentId, { sport: undefined, winPoints: undefined }));
    expect(await save({ sport: 'football' })).toEqual({ through: [winner], out: [drawer] });
    expect(await inKnockout()).toEqual(await promised());
  });

  test('does nothing to the knockout while a group match is still to play', async () => {
    await organizer().mutation(api.bracket.generate, { tournamentId, format: 'groups_knockout' });
    const before = await stored();
    expect(await save({ winPoints: 2 })).toBeNull();
    expect(await stored()).toEqual(before);
  });

  describe('once a knockout match has started', () => {
    const locked = 'A knockout match has already started, so a win has to stay worth 3 points';
    let semi: Match;
    beforeEach(async () => {
      [semi] = await knockout(0);
      await start(semi);
    });

    test.each<[string, Change]>([
      ['the points', { winPoints: 2, name: 'Renamed' }],
      ['the sport and the points', { sport: 'basketball', winPoints: 2, name: 'Renamed' }],
    ])('refuses to change %s, and nothing changes', async (_, change) => {
      const before = await stored();
      const rows = (await view()).standings;
      await expect(save(change)).rejects.toThrow(locked);
      expect(await stored()).toEqual(before);
      expect((await view()).standings).toEqual(rows);
      const now = await organizer().query(api.tournaments.get, { tournamentId });
      expect(now).toMatchObject({ name: 'Cup', sport: 'football', winPoints: 3 });
    });

    test('everything else can still be saved, even the sport if a win is worth the same', async () => {
      expect(await save({ name: 'Renamed', sport: 'kabaddi', winPoints: 3 })).toBeNull();
      const now = await organizer().query(api.tournaments.get, { tournamentId });
      expect(now).toMatchObject({ name: 'Renamed', sport: 'kabaddi', winPoints: 3 });
    });

    test('a start by mistake can be undone, which unlocks the points', async () => {
      await organizer().mutation(api.bracket.cancelMatchStart, { matchId: semi._id });
      expect(await save({ winPoints: 2 })).toEqual({ through: [drawer], out: [winner] });
    });
  });
});

test('the points for a win can change in a league at any time', async () => {
  for (const name of ['A', 'B', 'C']) await organizer().mutation(api.teams.create, { tournamentId, name });
  await organizer().mutation(api.bracket.generate, { tournamentId, format: 'round_robin' });
  for (const m of (await view()).matches) await record(m, 1, 0);
  expect(await organizer().mutation(api.tournaments.update, { tournamentId, winPoints: 2 })).toBeNull();
  // Three matches with a winner each.
  expect((await view()).standings[0].rows.reduce((sum, r) => sum + r.points, 0)).toBe(6);
});

describe('two people at once', () => {
  test('a match is not started or scored for teams that have just been swapped out', async () => {
    const last = await playGroups(6, 2, 2);
    await record(last, 1, 3);
    const semi = (await knockout(0)).find((m) => [m.teamAId, m.teamBId].includes(last.teamBId))!;
    const teams = { a: semi.teamAId, b: semi.teamBId };
    await record(last, 3, 1);

    const changed = 'The teams in this match have changed';
    await expect(organizer().mutation(api.bracket.startMatch, { matchId: semi._id, teams })).rejects.toThrow(changed);
    await expect(
      organizer().mutation(api.bracket.recordResult, { matchId: semi._id, result: points(2, 0), teams }),
    ).rejects.toThrow(changed);

    const now = (await knockout(0)).find((m) => m._id === semi._id)!;
    await organizer().mutation(api.bracket.startMatch, {
      matchId: semi._id,
      teams: { a: now.teamAId, b: now.teamBId },
    });
    expect((await knockout(0)).find((m) => m._id === semi._id)).toMatchObject({ isLive: true });
  });

  test('a running score that arrives late does not replace a saved result, but an edit does', async () => {
    for (const name of ['A', 'B']) await organizer().mutation(api.teams.create, { tournamentId, name });
    await organizer().mutation(api.bracket.generate, { tournamentId, format: 'round_robin' });
    const [match] = (await view()).matches;
    const end = (a: number, b: number) =>
      organizer().mutation(api.bracket.recordResult, {
        matchId: match._id,
        result: points(a, b),
        fromRunningScore: true,
      });
    await start(match);
    await end(2, 1);
    await expect(end(0, 3)).rejects.toThrow('This match already has a result');
    expect((await view()).matches[0]).toMatchObject({ scoreA: 2, scoreB: 1, winnerTeamId: match.teamAId });
    await record(match, 0, 3);
    expect((await view()).matches[0]).toMatchObject({ scoreA: 0, scoreB: 3, winnerTeamId: match.teamBId });
  });
});

describe('a tap that arrives after somebody else has moved the match on', () => {
  let matchId: Id<'matches'>;
  const now = async () => (await view()).matches[0];

  async function startMatch(sport: 'volleyball' | 'cricket') {
    tournamentId = await organizer().mutation(api.tournaments.create, { name: 'Cup', sport });
    for (const name of ['A', 'B']) await organizer().mutation(api.teams.create, { tournamentId, name });
    await organizer().mutation(api.bracket.generate, { tournamentId, format: 'round_robin' });
    matchId = (await now())._id;
    await organizer().mutation(api.bracket.startMatch, { matchId, battingFirst: 'A' });
  }
  const setScore = (side: 'A' | 'B', score: number) =>
    organizer().mutation(api.bracket.setLiveScore, { matchId, side, score });
  const endSet = (setNumber: number) => organizer().mutation(api.bracket.endSet, { matchId, setNumber });
  const addPoint = (period?: number) =>
    organizer().mutation(api.bracket.adjustLiveScore, { matchId, side: 'B', delta: 1, period });

  async function expectRefused(taps: (() => Promise<unknown>)[], message: string) {
    const before = await now();
    for (const tap of taps) await expect(tap()).rejects.toThrow(message);
    expect(await now()).toEqual(before);
  }

  test('changes nothing in a later set', async () => {
    await startMatch('volleyball');
    await setScore('A', 25);
    await endSet(1);
    await expectRefused(
      [
        () => addPoint(1),
        () => organizer().mutation(api.bracket.setLiveScore, { matchId, side: 'A', score: 20, period: 1 }),
        () => organizer().mutation(api.bracket.cancelMatchStart, { matchId, period: 1 }),
      ],
      'This match is now in set 2, so your change to set 1 wasn’t saved',
    );
    await setScore('B', 25);
    await endSet(2);
    const result = {
      kind: 'sets' as const,
      sets: [
        { a: 25, b: 0 },
        { a: 25, b: 23 },
      ],
    };
    await expectRefused(
      [
        () => organizer().mutation(api.bracket.reopenSet, { matchId, period: 2 }),
        () => organizer().mutation(api.bracket.recordResult, { matchId, result, fromRunningScore: true, period: 2 }),
      ],
      'This match is now in set 3, so your change to set 2 wasn’t saved',
    );
  });

  test('changes nothing in a set that was opened again', async () => {
    await startMatch('volleyball');
    await setScore('A', 25);
    await endSet(1);
    await organizer().mutation(api.bracket.reopenSet, { matchId, period: 2 });
    await expectRefused([() => addPoint(2)], 'This match is now in set 1, so your change to set 2 wasn’t saved');
  });

  test('changes nothing in the other innings', async () => {
    await startMatch('cricket');
    const bowl = (code: string, period: number) =>
      organizer().mutation(api.bracket.bowlBall, { matchId, code, period });
    await bowl('4', 1);
    await organizer().mutation(api.bracket.changeInnings, { matchId, innings: 2 });
    await bowl('1', 2);
    await expectRefused(
      [
        () => bowl('W', 1),
        () => organizer().mutation(api.bracket.undoLastBall, { matchId, period: 1 }),
        () => organizer().mutation(api.bracket.correctInnings, { matchId, runs: 8, wickets: 0, balls: 1, period: 1 }),
      ],
      'This match is now in the second innings, so your change to the first innings wasn’t saved',
    );
  });

  test('does not finish a match whose start was undone', async () => {
    await startMatch('volleyball');
    await organizer().mutation(api.bracket.cancelMatchStart, { matchId, period: 1 });
    const result = { kind: 'sets' as const, sets: [{ a: 25, b: 0 }] };
    await expectRefused(
      [() => organizer().mutation(api.bracket.recordResult, { matchId, result, fromRunningScore: true, period: 1 })],
      'Somebody has undone the start of this match',
    );
  });

  test('two people scoring the same set both count, and so does a page that does not send the set', async () => {
    await startMatch('volleyball');
    await addPoint(1);
    await addPoint(1);
    await addPoint();
    expect((await now()).sets).toEqual([{ a: 0, b: 3 }]);
  });
});

test('a league has no knockout to lock its results', async () => {
  for (const name of ['A', 'B', 'C']) await organizer().mutation(api.teams.create, { tournamentId, name });
  await organizer().mutation(api.bracket.generate, { tournamentId, format: 'round_robin' });
  const { matches } = await view();
  for (const m of matches) await record(m, 1, 0);
  expect(await record(matches[2], 0, 1)).toBeNull();
});

test.each([4, 5])('a double league of %i has everyone at home to everyone once, one match a round', async (teams) => {
  for (let i = 0; i < teams; i++) {
    await organizer().mutation(api.teams.create, { tournamentId, name: `Team ${i + 1}` });
  }
  await organizer().mutation(api.bracket.generate, { tournamentId, format: 'double_round_robin' });
  const { matches } = await view();

  expect(new Set(matches.map((m) => `${m.teamAId} ${m.teamBId}`)).size).toBe(teams * (teams - 1));
  expect(matches).toHaveLength(teams * (teams - 1));
  const turns = matches.flatMap((m) => [`${m.round} ${m.teamAId}`, `${m.round} ${m.teamBId}`]);
  expect(new Set(turns).size).toBe(turns.length);
});
