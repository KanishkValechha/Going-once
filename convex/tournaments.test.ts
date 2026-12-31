/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { describe, expect, test } from 'vitest';
import { api } from './_generated/api';
import { DEFAULT_CONFIG, type FormConfig } from './lib/registration';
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

describe('a sign-up form made with the tournament', () => {
  const FORM: FormConfig = { ...DEFAULT_CONFIG, photoMode: 'required', feeAmount: 200, upiId: 'club@okaxis' };

  async function asOrganizer() {
    const t = convexTest(schema, modules);
    await t.run((ctx) => ctx.db.insert('users', { tokenIdentifier: 'org', email: 'org@example.com', role: 'member' }));
    return t.withIdentity({ tokenIdentifier: 'org' });
  }

  test('is open and asks what was chosen', async () => {
    const organizer = await asOrganizer();
    const tournamentId = await organizer.mutation(api.tournaments.create, { name: 'Cup', signupForm: FORM });
    expect(await organizer.query(api.registrationForms.get, { tournamentId })).toMatchObject({ ...FORM, isOpen: true });
  });

  test('is not there unless it was asked for', async () => {
    const organizer = await asOrganizer();
    const tournamentId = await organizer.mutation(api.tournaments.create, { name: 'Cup' });
    expect(await organizer.query(api.registrationForms.get, { tournamentId })).toBeNull();
  });

  test('refuses a fee in fractions of a paisa', async () => {
    const organizer = await asOrganizer();
    const signupForm = { ...FORM, feeAmount: 1.234 };
    await expect(organizer.mutation(api.tournaments.create, { name: 'Cup', signupForm })).rejects.toThrow('entry fee');
  });

  test('leaves no tournament behind when it can’t be used', async () => {
    const organizer = await asOrganizer();
    const signupForm = { ...FORM, upiId: 'not a upi id' };
    await expect(organizer.mutation(api.tournaments.create, { name: 'Cup', signupForm })).rejects.toThrow('UPI ID');
    expect(await organizer.query(api.tournaments.dashboard, {})).toEqual([]);
  });

  test('made later asks what was chosen, and never replaces one that is there', async () => {
    const organizer = await asOrganizer();
    const tournamentId = await organizer.mutation(api.tournaments.create, { name: 'Cup' });
    await organizer.mutation(api.registrationForms.create, { tournamentId, open: true, config: FORM });
    await organizer.mutation(api.registrationForms.create, { tournamentId, open: true, config: DEFAULT_CONFIG });
    expect(await organizer.query(api.registrationForms.get, { tournamentId })).toMatchObject({ ...FORM, isOpen: true });
  });
});
