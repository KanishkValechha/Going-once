/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import type { FunctionArgs } from 'convex/server';
import { beforeEach, expect, test } from 'vitest';
import { api } from './_generated/api';
import { Id } from './_generated/dataModel';
import { IMAGE_BYTES } from './lib/images';
import { MAX_SPONSORS } from './lib/sponsors';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).buffer;
const LOGO = { bytes: JPEG, color: '#0f4cd6', ratio: 2 };

let t: ReturnType<typeof convexTest>;
let tournamentId: Id<'tournaments'>;

const organizer = () => t.withIdentity({ tokenIdentifier: 'org' });
const outsider = () => t.withIdentity({ tokenIdentifier: 'other' });
const save = (over: Partial<FunctionArgs<typeof api.sponsors.save>> = {}, as = organizer()) =>
  as.action(api.sponsors.save, { tournamentId, name: 'Kolam Steel', isTitle: false, ...over });
const list = () => organizer().query(api.sponsors.list, { tournamentId });
const names = async () => (await list()).map((s) => s.name);
const fileCount = () => t.run(async (ctx) => (await ctx.db.system.query('_storage').collect()).length);

beforeEach(async () => {
  t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    await ctx.db.insert('users', { tokenIdentifier: 'org', email: 'org@example.com', role: 'member' });
    await ctx.db.insert('users', { tokenIdentifier: 'other', email: 'other@example.com', role: 'member' });
  });
  tournamentId = await organizer().mutation(api.tournaments.create, { name: 'Cup' });
});

test('only people who run the tournament can see, change or remove its sponsors', async () => {
  await save();
  const [{ _id: sponsorId }] = await list();
  await expect(save({ logo: LOGO }, outsider())).rejects.toThrow();
  await expect(save({ sponsorId, name: 'Mine now' }, outsider())).rejects.toThrow();
  await expect(outsider().query(api.sponsors.list, { tournamentId })).rejects.toThrow();
  await expect(outsider().mutation(api.sponsors.remove, { sponsorId })).rejects.toThrow();
  expect(await names()).toEqual(['Kolam Steel']);
  expect(await fileCount()).toBe(0);
});

test("a sponsor of one tournament can't be changed through another", async () => {
  await save();
  const [{ _id: sponsorId }] = await list();
  const own = await outsider().mutation(api.tournaments.create, { name: 'Other cup' });
  await expect(save({ tournamentId: own, sponsorId, name: 'Mine now' }, outsider())).rejects.toThrow('removed');
  expect(await names()).toEqual(['Kolam Steel']);
});

test('spectators see the sponsors only while the public link is open', async () => {
  await save({ logo: LOGO });
  const { viewerToken: token } = (await organizer().query(api.tournaments.get, { tournamentId }))!;
  expect(await t.query(api.sponsors.live, { token })).toEqual([]);
  await t.run((ctx) => ctx.db.patch('tournaments', tournamentId, { status: 'live' }));
  expect(await t.query(api.sponsors.live, { token })).toMatchObject([
    { name: 'Kolam Steel', logoColor: '#0f4cd6', logoRatio: 2 },
  ]);
});

test('a new title sponsor takes the place of the one before, and comes first', async () => {
  await save({ name: 'First', isTitle: true });
  await save({ name: 'Second' });
  await save({ name: 'Third', isTitle: true });
  expect((await list()).map((s) => [s.name, s.isTitle])).toEqual([
    ['Third', true],
    ['First', false],
    ['Second', false],
  ]);
});

test('saving only a logo leaves a newer name and title sponsor alone', async () => {
  await save({ name: 'First', isTitle: true });
  await save({ name: 'Second' });
  const [{ _id: first }, { _id: second }] = await list();
  await save({ sponsorId: first, name: 'First renamed', isTitle: undefined });
  await save({ sponsorId: second, name: undefined, isTitle: true });
  await organizer().action(api.sponsors.save, { tournamentId, sponsorId: first, logo: LOGO });
  expect(await list()).toMatchObject([
    { name: 'Second', isTitle: true, logoUrl: null },
    { name: 'First renamed', isTitle: false, logoColor: '#0f4cd6' },
  ]);
});

test('a full list takes no more sponsors, but the ones on it can still change', async () => {
  for (let i = 0; i < MAX_SPONSORS; i++) await save({ name: `Sponsor ${i}` });
  await expect(save({ name: 'One too many', logo: LOGO })).rejects.toThrow('Remove one first');
  expect(await fileCount()).toBe(0);
  const [{ _id: sponsorId }] = await list();
  await save({ sponsorId, name: 'Renamed' });
  expect(await list()).toHaveLength(MAX_SPONSORS);
  expect((await names())[0]).toBe('Renamed');
});

test('a logo is deleted when it is replaced and when its sponsor is removed', async () => {
  await save({ logo: LOGO });
  const [{ _id: sponsorId, logoUrl }] = await list();
  await save({ sponsorId, name: 'Kolam' });
  expect((await list())[0].logoUrl).toBe(logoUrl);
  await save({ sponsorId, logo: LOGO });
  expect(await fileCount()).toBe(1);
  await organizer().mutation(api.sponsors.remove, { sponsorId });
  expect(await fileCount()).toBe(0);
});

test('refuses a bad name and anything that is not a small JPEG', async () => {
  const svg = new TextEncoder().encode('<svg onload="alert(1)"/>').buffer;
  const large = new Uint8Array(IMAGE_BYTES + 1);
  large.set(new Uint8Array(JPEG));
  await expect(save({ name: '  ' })).rejects.toThrow('Enter');
  await expect(save({ name: undefined })).rejects.toThrow('Enter');
  await expect(save({ name: 'x'.repeat(41) })).rejects.toThrow('Keep the name');
  await expect(save({ logo: { ...LOGO, bytes: svg } })).rejects.toThrow("couldn't be read");
  await expect(save({ logo: { ...LOGO, bytes: large.buffer } })).rejects.toThrow('too large');
  await expect(save({ logo: { ...LOGO, color: 'url(x)' } })).rejects.toThrow("couldn't be read");
  await expect(save({ logo: { ...LOGO, ratio: 0 } })).rejects.toThrow("couldn't be read");
  expect(await list()).toEqual([]);
  expect(await fileCount()).toBe(0);
});
