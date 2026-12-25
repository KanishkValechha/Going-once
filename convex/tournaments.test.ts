/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { expect, test } from 'vitest';
import { api } from './_generated/api';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');

test('a wrong link looks the same whether or not the tournament exists', async () => {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    await ctx.db.insert('users', { tokenIdentifier: 'boss', email: 'boss@example.com', role: 'admin' });
    await ctx.db.insert('users', { tokenIdentifier: 'org', email: 'org@example.com', role: 'member' });
    await ctx.db.insert('users', { tokenIdentifier: 'other', email: 'other@example.com', role: 'member' });
  });
  const boss = t.withIdentity({ tokenIdentifier: 'boss' });
  const organizer = t.withIdentity({ tokenIdentifier: 'org' });
  const other = t.withIdentity({ tokenIdentifier: 'other' });
  const tournamentId = await organizer.mutation(api.tournaments.create, { name: 'Cup' });
  const teamId = await organizer.mutation(api.teams.create, { tournamentId, name: 'Royals' });

  expect(await organizer.query(api.tournaments.get, { tournamentId })).toMatchObject({ name: 'Cup' });
  expect(await boss.query(api.tournaments.get, { tournamentId })).toMatchObject({ name: 'Cup' });

  expect(await other.query(api.tournaments.get, { tournamentId })).toBeNull();
  for (const wrong of ['abc123', '', teamId]) {
    expect(await other.query(api.tournaments.get, { tournamentId: wrong })).toBeNull();
    expect(await boss.query(api.tournaments.get, { tournamentId: wrong })).toBeNull();
  }
  // Someone who isn't on the list at all still gets an error, and everything else stays closed.
  await expect(t.query(api.tournaments.get, { tournamentId })).rejects.toThrow('no portal access');
  await expect(other.query(api.tournaments.progress, { tournamentId })).rejects.toThrow('Forbidden');

  await organizer.mutation(api.tournaments.addMember, { tournamentId, email: 'other@example.com' });
  expect(await other.query(api.tournaments.get, { tournamentId })).toMatchObject({ name: 'Cup' });
});
