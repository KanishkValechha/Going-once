/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { beforeEach, describe, expect, test } from 'vitest';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import schema from '@/convex/schema';
import { knockoutChangeLine, lockReason, type Match } from '@/helpers/matches';

// These run the real backend functions, so what the screen says is checked against what the server does.
// They live here because the convex folder is type-checked without the `@/` paths this helper uses.
const modules = import.meta.glob('../convex/**/*.ts');

let t: ReturnType<typeof convexTest>;
let tournamentId: Id<'tournaments'>;
const organizer = () => t.withIdentity({ tokenIdentifier: 'org' });
const view = async () => (await organizer().query(api.bracket.view, { tournamentId }))!;
const record = (m: Match, a: number, b: number) =>
  organizer().mutation(api.bracket.recordResult, { matchId: m._id, result: { kind: 'points', a, b } });
const reason = async (m: Match) => {
  const data = await view();
  return lockReason(data.matches.find((x) => x._id === m._id)!, data);
};

beforeEach(async () => {
  t = convexTest(schema, modules);
  await t.run((ctx) => ctx.db.insert('users', { tokenIdentifier: 'org', email: 'org@example.com', role: 'member' }));
  tournamentId = await organizer().mutation(api.tournaments.create, { name: 'Cup', sport: 'football' });
});

/** Groups of two, so each has one match. Team A wins them all. Returns the last one. */
async function playGroups(groupCount: number, advancePerGroup: number): Promise<Match> {
  for (let i = 0; i < groupCount * 2; i++) {
    await organizer().mutation(api.teams.create, { tournamentId, name: `Team ${i + 1}` });
  }
  await organizer().mutation(api.bracket.generate, {
    tournamentId,
    format: 'groups_knockout',
    groupCount,
    advancePerGroup,
  });
  const matches = (await view()).matches.filter((m) => m.stage === 'group');
  for (const m of matches) expect(await record(m, 1, 0)).toBeNull();
  return matches.at(-1)!;
}

describe('what a corrected group result did to the knockout', () => {
  test('names who goes through instead of whom', async () => {
    const last = await playGroups(2, 1);
    const change = await record(last, 0, 1);
    expect(knockoutChangeLine(change!, await view())).toBe(
      `${last.teamBName} go through instead of ${last.teamAName}.`,
    );
  });

  test('says so when the same teams meet different opponents', async () => {
    const last = await playGroups(2, 2);
    const change = await record(last, 0, 1);
    expect(knockoutChangeLine(change!, await view())).toBe(
      'The same teams go through, but the knockout pairings have changed.',
    );
  });
});

describe('why a group result is locked', () => {
  let last: Match;
  let semi: Match;
  const locked = 'Group results are locked because a knockout match has already started.';

  beforeEach(async () => {
    // Three winners, so one of them has a bye.
    last = await playGroups(3, 1);
    const knockout = (await view()).matches.filter((m) => m.stage === 'knockout');
    expect(knockout.some((m) => m.isBye && m.status === 'done')).toBe(true);
    semi = knockout.find((m) => m.status === 'ready')!;
  });

  test('a bye does not lock it', async () => {
    expect(await reason(last)).toBeNull();
    expect(await record(last, 0, 1)).not.toBeNull();
  });

  test('a started knockout match does, until the start is undone', async () => {
    await organizer().mutation(api.bracket.startMatch, { matchId: semi._id });
    expect(await reason(last)).toBe(locked);
    await expect(record(last, 0, 1)).rejects.toThrow('A knockout match has already started');

    await organizer().mutation(api.bracket.cancelMatchStart, { matchId: semi._id });
    expect(await reason(last)).toBeNull();
    expect(await record(last, 0, 1)).not.toBeNull();
  });

  test('so does a finished one', async () => {
    await record(semi, 2, 0);
    expect(await reason(last)).toBe(locked);
    await expect(record(last, 0, 1)).rejects.toThrow('A knockout match has already started');
  });
});

test('a league result never locks', async () => {
  for (const name of ['A', 'B', 'C']) await organizer().mutation(api.teams.create, { tournamentId, name });
  await organizer().mutation(api.bracket.generate, { tournamentId, format: 'round_robin' });
  const { matches } = await view();
  for (const m of matches) await record(m, 1, 0);
  expect(await reason(matches[2])).toBeNull();
});
