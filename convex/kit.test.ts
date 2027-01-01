/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { beforeEach, expect, test } from 'vitest';
import { api } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { LIMITS } from './lib/registration';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');
const WEBP = new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 ').buffer;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]).buffer;
const GREEN = { ratio: 1.5, color: '#0a7a4f', trim: '#ff8a3c' };

let t: ReturnType<typeof convexTest>;
let tournamentId: Id<'tournaments'>;

const organizer = () => t.withIdentity({ tokenIdentifier: 'org' });
const outsider = () => t.withIdentity({ tokenIdentifier: 'other' });
const save = (as = organizer(), change: object = {}) =>
  as.action(api.kit.saveLogo, { tournamentId, image: WEBP, ...GREEN, ...change });
const kit = () => organizer().query(api.kit.get, { tournamentId });
const fileCount = () => t.run(async (ctx) => (await ctx.db.system.query('_storage').collect()).length);

beforeEach(async () => {
  t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    await ctx.db.insert('users', { tokenIdentifier: 'org', email: 'org@example.com', role: 'member' });
    await ctx.db.insert('users', { tokenIdentifier: 'other', email: 'other@example.com', role: 'member' });
  });
  tournamentId = await organizer().mutation(api.tournaments.create, { name: 'Cup' });
});

test('everybody with a link sees the logo and the shirt', async () => {
  await save();
  await organizer().mutation(api.kit.choosePattern, { tournamentId, pattern: 'hoops' });
  await organizer().mutation(api.registrationForms.create, { tournamentId, open: true });
  const worn = { logo: { ...GREEN, url: expect.any(String) }, pattern: 'hoops' };

  const form = (await organizer().query(api.registrationForms.get, { tournamentId }))!;
  expect(await t.query(api.registrationForms.publicForm, { token: form.token })).toMatchObject({ kit: worn });

  const token = await t.run(async (ctx) => (await ctx.db.get('tournaments', tournamentId))!.viewerToken);
  // Off air, the live link shows nothing at all.
  expect(await t.query(api.kit.live, { token })).toBeNull();
  await t.run((ctx) => ctx.db.patch('tournaments', tournamentId, { status: 'live' }));
  expect(await t.query(api.kit.live, { token })).toEqual(worn);
});

test('only the tournament’s own organizers can change it', async () => {
  await save();
  const before = await kit();
  for (const stranger of [t, outsider()]) {
    await expect(save(stranger as ReturnType<typeof outsider>)).rejects.toThrow('Forbidden');
    await expect(stranger.mutation(api.kit.removeLogo, { tournamentId })).rejects.toThrow('Forbidden');
    await expect(stranger.mutation(api.kit.choosePattern, { tournamentId, pattern: 'sash' })).rejects.toThrow(
      'Forbidden',
    );
    await expect(stranger.query(api.kit.get, { tournamentId })).rejects.toThrow('Forbidden');
  }
  expect(await kit()).toEqual(before);
  expect(await fileCount()).toBe(1);
});

test('a replaced or removed logo leaves no file behind', async () => {
  await save();
  await save(organizer(), { image: PNG, color: undefined, trim: undefined });
  expect((await kit())!.logo).toEqual({ url: expect.any(String), ratio: 1.5 });
  expect(await fileCount()).toBe(1);

  await organizer().mutation(api.kit.removeLogo, { tournamentId });
  expect(await kit()).toEqual({ logo: null, pattern: null });
  expect(await fileCount()).toBe(0);
});

test.each([
  ['a file that isn’t a picture', { image: new TextEncoder().encode('<svg onload="alert(1)">').buffer }],
  ['a colour that is something else', { color: 'red;background:url(//example.com)' }],
  ['an impossible shape', { ratio: 0 }],
])('refuses %s', async (_, change) => {
  await expect(save(organizer(), change)).rejects.toThrow('couldn’t be read');
  expect(await fileCount()).toBe(0);
});

test('refuses a picture that is too large', async () => {
  const image = new Uint8Array(LIMITS.imageBytes + 1);
  image.set(new Uint8Array(PNG));
  await expect(save(organizer(), { image: image.buffer })).rejects.toThrow('too large');
  expect(await fileCount()).toBe(0);
});
