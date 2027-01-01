/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import type { FunctionArgs } from 'convex/server';
import { beforeEach, describe, expect, test } from 'vitest';
import { api, internal } from './_generated/api';
import { Id } from './_generated/dataModel';
import { DEFAULT_CONFIG, findProblems, FormConfig, normalizePhone, normalizeUtr } from './lib/registration';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).buffer;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer;
const FREE: FormConfig = { ...DEFAULT_CONFIG, photoMode: 'optional' };
const PAID: FormConfig = { ...FREE, feeAmount: 500, upiId: 'club@okaxis' };

let t: ReturnType<typeof convexTest>;
let tournamentId: Id<'tournaments'>;
let token: string;

const organizer = () => t.withIdentity({ tokenIdentifier: 'org' });
const outsider = () => t.withIdentity({ tokenIdentifier: 'other' });

async function save(config: FormConfig) {
  const replaces = (await form()).revision ?? 0;
  await organizer().mutation(api.registrationForms.save, { tournamentId, config, replaces });
}
let sent = 0;
const entry = (over: object = {}) => ({
  token,
  submissionId: `try-${sent++}`,
  name: 'Asha Rao',
  phone: '9876543210',
  answers: [],
  ...over,
});
const paid = (over: object = {}) => entry({ utr: '123456789012', screenshot: JPEG, ...over });
const submit = (args: FunctionArgs<typeof api.registrations.submit>) => t.action(api.registrations.submit, args);
const form = async () => (await organizer().query(api.registrationForms.get, { tournamentId }))!;
const players = () => organizer().query(api.players.listByTournament, { tournamentId });
async function listed(status: 'pending' | 'approved' | 'rejected') {
  const paginationOpts = { numItems: 50, cursor: null };
  return (await organizer().query(api.registrations.list, { tournamentId, status, paginationOpts })).page;
}
const fileCount = () => t.run(async (ctx) => (await ctx.db.system.query('_storage').collect()).length);

beforeEach(async () => {
  t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    await ctx.db.insert('users', { tokenIdentifier: 'org', email: 'org@example.com', role: 'member' });
    await ctx.db.insert('users', { tokenIdentifier: 'other', email: 'other@example.com', role: 'member' });
  });
  tournamentId = await organizer().mutation(api.tournaments.create, { name: 'Cup' });
  await organizer().mutation(api.registrationForms.create, { tournamentId });
  await organizer().mutation(api.registrationForms.setOpen, { tournamentId, isOpen: true });
  token = (await form()).token;
  await save(FREE);
});

test('normalizes phone numbers and UTRs', () => {
  expect(normalizePhone('+91 98765-43210')).toBe('9876543210');
  expect(normalizePhone('09876543210')).toBe('9876543210');
  expect(normalizePhone('9198765432')).toBe('9198765432');
  expect(normalizePhone('12345')).toBeNull();
  expect(normalizeUtr('1234 5678 9012')).toBe('123456789012');
  expect(normalizeUtr('T2412341234')).toBeNull();
});

describe('review', () => {
  test('a sign-up only reaches the auction pool once approved', async () => {
    await submit(entry({ role: 'Bowler', photo: JPEG }));
    expect(await players()).toHaveLength(0);
    const [pending] = await listed('pending');

    await organizer().mutation(api.registrations.approve, { registrationId: pending._id });
    await organizer().mutation(api.registrations.approve, { registrationId: pending._id });

    const pool = await players();
    expect(pool).toHaveLength(1);
    expect(pool[0]).toMatchObject({ name: 'Asha Rao', role: 'Bowler', status: 'available', isCaptain: false });
    expect(pool[0].imageStorageId).toBe(pending.photoStorageId);
    expect(await form()).toMatchObject({ pendingCount: 0, approvedCount: 1 });
  });

  test('removing the player frees the spot and allows re-approval', async () => {
    await save({ ...FREE, maxPlayers: 1 });
    await submit(entry());
    const [r] = await listed('pending');
    await organizer().mutation(api.registrations.approve, { registrationId: r._id });
    await expect(submit(entry({ name: 'Someone Else' }))).rejects.toThrow('All spots are taken');
    await expect(organizer().mutation(api.registrations.reject, { registrationId: r._id })).rejects.toThrow(
      'Players tab',
    );

    await organizer().mutation(api.players.remove, { playerId: (await players())[0]._id });
    expect(await form()).toMatchObject({ pendingCount: 0, approvedCount: 0 });
    await organizer().mutation(api.registrations.approve, { registrationId: r._id });
    expect(await players()).toHaveLength(1);
    expect(await form()).toMatchObject({ pendingCount: 0, approvedCount: 1 });
  });

  test('a rejected sign-up cannot come back once the same person has signed up again', async () => {
    await submit(entry());
    const [first] = await listed('pending');
    await organizer().mutation(api.registrations.reject, { registrationId: first._id });
    await submit(entry({ name: 'asha rao' }));
    const [second] = await listed('pending');

    const approveFirst = () => organizer().mutation(api.registrations.approve, { registrationId: first._id });
    await expect(approveFirst()).rejects.toThrow('signed up again');
    await organizer().mutation(api.registrations.approve, { registrationId: second._id });
    await expect(approveFirst()).rejects.toThrow('signed up again');
    expect(await players()).toHaveLength(1);
  });

  test('deleting needs a rejection first and removes the files', async () => {
    await save(PAID);
    await submit(paid({ photo: JPEG }));
    expect(await fileCount()).toBe(2);
    const [r] = await listed('pending');
    await expect(organizer().mutation(api.registrations.remove, { registrationId: r._id })).rejects.toThrow(
      'Reject this',
    );
    await organizer().mutation(api.registrations.reject, { registrationId: r._id });
    await organizer().mutation(api.registrations.remove, { registrationId: r._id });
    expect(await fileCount()).toBe(0);
    expect(await listed('rejected')).toHaveLength(0);
  });

  test('people without access to the tournament are kept out', async () => {
    await submit(entry());
    const [r] = await listed('pending');
    const paginationOpts = { numItems: 10, cursor: null };
    for (const caller of [t, outsider()]) {
      await expect(
        caller.query(api.registrations.list, { tournamentId, status: 'pending', paginationOpts }),
      ).rejects.toThrow('Forbidden');
      await expect(caller.mutation(api.registrations.approve, { registrationId: r._id })).rejects.toThrow('Forbidden');
      await expect(caller.mutation(api.registrations.reject, { registrationId: r._id })).rejects.toThrow('Forbidden');
      await expect(caller.mutation(api.registrations.remove, { registrationId: r._id })).rejects.toThrow('Forbidden');
      await expect(caller.query(api.registrationForms.get, { tournamentId })).rejects.toThrow('Forbidden');
      await expect(
        caller.mutation(api.registrationForms.save, { tournamentId, config: FREE, replaces: 1 }),
      ).rejects.toThrow('Forbidden');
    }
  });
});

describe('sending again after a lost connection', () => {
  const receivedAs = (submissionId: string) => t.query(api.registrations.receivedAs, { token, submissionId });

  test('keeps the sign-up that arrived, whatever has changed since', async () => {
    await save({ ...FREE, maxPlayers: 1 });
    const first = entry({ photo: JPEG });
    expect(await receivedAs(first.submissionId)).toBeNull();
    expect(await submit(first)).toBe('Asha Rao');
    expect(await receivedAs(first.submissionId)).toBe('Asha Rao');

    // The form is full, now costs money, and closes.
    await save({ ...PAID, maxPlayers: 1, utrMode: 'required' });
    await organizer().mutation(api.registrationForms.setOpen, { tournamentId, isOpen: false });
    expect(await submit({ ...first, name: 'Someone Else' })).toBe('Asha Rao');
    const [r] = await listed('pending');
    await organizer().mutation(api.registrations.approve, { registrationId: r._id });
    expect(await submit(first)).toBe('Asha Rao');

    expect(await listed('pending')).toHaveLength(0);
    expect(await players()).toHaveLength(1);
    expect(await form()).toMatchObject({ pendingCount: 0, approvedCount: 1 });
    expect(await fileCount()).toBe(1);
  });

  test('two copies sent at once save one sign-up', async () => {
    const twice = entry();
    expect(await Promise.all([submit(twice), submit(twice)])).toEqual(['Asha Rao', 'Asha Rao']);
    expect(await listed('pending')).toHaveLength(1);
  });

  test('does not bring back a rejected sign-up, but a new form still can', async () => {
    const first = entry();
    await submit(first);
    const [r] = await listed('pending');
    await organizer().mutation(api.registrations.reject, { registrationId: r._id });
    expect(await submit(first)).toBe('Asha Rao');
    expect(await listed('pending')).toHaveLength(0);
    await submit(entry());
    expect(await listed('pending')).toHaveLength(1);
  });
});

describe('payment', () => {
  test('the UTR is optional by default, but must be valid and unused when given', async () => {
    await save(PAID);
    await submit(paid({ utr: undefined }));
    await submit(paid({ name: 'Ravi', utr: ' ' }));
    await expect(submit(paid({ name: 'Meera', utr: '1234' }))).rejects.toThrow('12-digit UTR');
    const pending = await listed('pending');
    expect(pending.map((r) => r.utr)).toEqual([undefined, undefined]);
    await organizer().mutation(api.registrations.approve, { registrationId: pending[0]._id });
    expect(await players()).toHaveLength(1);
  });

  test('a UTR the form does not ask for is ignored', async () => {
    await save({ ...PAID, utrMode: 'off' });
    await submit(paid());
    expect((await listed('pending'))[0].utr).toBeUndefined();
  });

  test('images the form does not ask for are not stored', async () => {
    await save({ ...FREE, photoMode: 'off' });
    await submit(entry({ photo: JPEG, screenshot: JPEG }));
    expect((await listed('pending'))[0]).toMatchObject({ photoUrl: null, screenshotUrl: null });
    expect(await fileCount()).toBe(0);
  });

  test('goes by the images that were stored if the form changes while they upload', async () => {
    const storeImage = () => t.run((ctx) => ctx.storage.store(new Blob([JPEG])));
    const record = (images: { photoStorageId?: Id<'_storage'>; screenshotStorageId?: Id<'_storage'> }) =>
      t.mutation(internal.registrations.record, { submission: entry({ utr: '123456789012' }), ...images });

    // Turned on after the upload was skipped.
    await save({ ...FREE, photoMode: 'required' });
    await expect(record({})).rejects.toThrow('add your photo');
    await save({ ...PAID, screenshotMode: 'required' });
    await expect(record({})).rejects.toThrow('payment screenshot');

    // Turned off after the upload.
    await save({ ...PAID, photoMode: 'off', screenshotMode: 'off' });
    await record({ photoStorageId: await storeImage(), screenshotStorageId: await storeImage() });
    expect((await listed('pending'))[0]).toMatchObject({ photoUrl: null, screenshotUrl: null });
    expect(await fileCount()).toBe(0);
  });

  test('organizers can require a UTR and screenshot, and the current fee is recorded', async () => {
    await save({ ...PAID, utrMode: 'required' });
    await expect(submit(paid({ utr: undefined }))).rejects.toThrow('12-digit UTR');
    await expect(submit(paid({ screenshot: undefined }))).rejects.toThrow('payment screenshot');
    await submit(paid());
    expect((await listed('pending'))[0]).toMatchObject({ utr: '123456789012', feeAmount: 500 });
  });

  test('a UTR works once, unless its registration was rejected', async () => {
    await save(PAID);
    await submit(paid());
    const second = paid({ name: 'Ravi', phone: '9000000001', utr: '1234 5678 9012' });
    await expect(submit(second)).rejects.toThrow('already been used');
    expect(await fileCount()).toBe(1);

    const [first] = await listed('pending');
    await organizer().mutation(api.registrations.reject, { registrationId: first._id });
    await submit(second);
    await expect(organizer().mutation(api.registrations.approve, { registrationId: first._id })).rejects.toThrow(
      'now using this UTR',
    );
  });

  test('a fee needs somewhere to pay it, and what is given has to be right', async () => {
    await expect(save({ ...PAID, upiId: undefined })).rejects.toThrow('Add your QR code');
    await expect(save({ ...PAID, upiId: ' ', upiPhone: ' ' })).rejects.toThrow('Add your QR code');
    await expect(save({ ...PAID, upiId: 'nope' })).rejects.toThrow("doesn't look right");
    await expect(save({ ...PAID, upiPhone: '12345' })).rejects.toThrow('10-digit Indian mobile number');
    await expect(save({ ...FREE, upiPhone: '12345' })).rejects.toThrow('10-digit Indian mobile number');
    await expect(save({ ...PAID, feeAmount: -5 })).rejects.toThrow('entry fee');
  });

  test('a phone number is enough, and players see the one that was saved', async () => {
    await save({ ...PAID, upiId: undefined, upiPhone: '+91 90000 00000', payeeName: 'City Club' });
    const shown = await t.query(api.registrationForms.publicForm, { token });
    expect(shown).toMatchObject({ feeAmount: 500, upiPhone: '9000000000', payeeName: 'City Club' });
    expect(shown?.upiId).toBeUndefined();
    await submit(paid());
    expect(await listed('pending')).toHaveLength(1);

    // A page from before phone numbers leaves it out, which isn't the same as emptying it.
    await save(PAID);
    expect((await form()).upiPhone).toBe('9000000000');
    await save({ ...PAID, feeAmount: undefined });
    expect((await t.query(api.registrationForms.publicForm, { token }))?.upiPhone).toBeUndefined();
    await save({ ...PAID, upiPhone: '' });
    expect((await form()).upiPhone).toBeUndefined();
  });
});

test('a save cannot undo one the organizer never saw', async () => {
  const replaces = (await form()).revision!;
  const saveAs = (description: string) =>
    organizer().mutation(api.registrationForms.save, { tournamentId, config: { ...FREE, description }, replaces });
  const results = await Promise.allSettled([saveAs('Mine'), saveAs('Theirs')]);
  expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
  await expect(saveAs('Late')).rejects.toThrow('Someone else just saved');
  expect(await form()).toMatchObject({ revision: replaces + 1 });
  expect((await form()).description).not.toBe('Late');
});

describe('custom questions', () => {
  const withFields: FormConfig = {
    ...FREE,
    customFields: [
      { id: 'size', label: 'T-shirt size', type: 'select', required: true, options: ['M', 'L'] },
      { id: 'days', label: 'Days free', type: 'multiselect', required: false, options: ['Sat', 'Sun'] },
      { id: 'dob', label: 'Date of birth', type: 'date', required: false },
      { id: 'rules', label: 'I accept the rules', type: 'checkbox', required: true },
    ],
  };
  const good = [
    { fieldId: 'size', values: ['L'] },
    { fieldId: 'days', values: ['Sat', 'Sun'] },
    { fieldId: 'rules', values: ['yes'] },
  ];

  test('enforces required answers, options and types', async () => {
    await save(withFields);
    await expect(submit(entry())).rejects.toThrow('T-shirt size');
    await expect(submit(entry({ answers: good.slice(0, 2) }))).rejects.toThrow('Please tick');
    await expect(submit(entry({ answers: [{ fieldId: 'size', values: ['XXL'] }] }))).rejects.toThrow('listed options');
    await expect(submit(entry({ answers: [...good, { fieldId: 'dob', values: ['2020-02-31'] }] }))).rejects.toThrow(
      'must be a date',
    );
  });

  test('stored answers keep the question as it was asked', async () => {
    await save(withFields);
    await submit(entry({ answers: [...good, { fieldId: 'unknown', values: ['x'] }] }));
    await save(FREE);
    expect((await listed('pending'))[0].answers).toEqual([
      { fieldId: 'size', label: 'T-shirt size', value: 'L' },
      { fieldId: 'days', label: 'Days free', value: 'Sat\nSun' },
      { fieldId: 'rules', label: 'I accept the rules', value: 'Yes' },
    ]);
  });

  test('several picks stay separate even when an option has a comma', async () => {
    const options = ['Sat, morning', 'Sat', 'morning'];
    await save({
      ...FREE,
      customFields: [{ id: 'days', label: 'Days', type: 'multiselect', required: true, options }],
    });
    await submit(entry({ answers: [{ fieldId: 'days', values: ['Sat, morning'] }] }));
    await submit(entry({ name: 'Ravi', answers: [{ fieldId: 'days', values: ['Sat', 'morning'] }] }));
    const values = (await listed('pending')).map((r) => r.answers[0].value).sort();
    expect(values).toEqual(['Sat, morning', 'Sat\nmorning'].sort());
  });

  test('a dropdown must have options', async () => {
    await expect(
      save({ ...FREE, customFields: [{ id: 'a', label: 'Size', type: 'select', required: true, options: [' '] }] }),
    ).rejects.toThrow('at least one option');
  });
});

describe('pointing at what is wrong', () => {
  const everything: FormConfig = {
    ...PAID,
    photoMode: 'required',
    utrMode: 'required',
    roleField: { mode: 'required', options: ['Bowler'] },
    customFields: [
      { id: 'size', label: 'Size', type: 'select', required: true, options: ['M'] },
      { id: 'age', label: 'Age', type: 'number', required: false },
    ],
  };
  const blank = { name: ' ', phone: '12345', answers: [], hasPhoto: false, hasScreenshot: false };
  const right = {
    name: 'Asha',
    phone: '9876543210',
    role: 'Bowler',
    utr: '123456789012',
    answers: [{ fieldId: 'size', values: ['M'] }],
    hasPhoto: true,
    hasScreenshot: true,
  };
  /** What the browser is told when the server turns a sign-up down. */
  const refusal = (args: ReturnType<typeof entry>) =>
    submit(args).then(
      () => null,
      (e: { data: unknown }) => e.data,
    );

  test('finds every mistake in one go, in the order of the form', () => {
    const answers = [{ fieldId: 'age', values: ['ten'] }];
    expect(findProblems(everything, { ...blank, answers }).map((p) => p.field)).toEqual([
      'name',
      'phone',
      'role',
      'photo',
      'answer:size',
      'answer:age',
      'utr',
      'screenshot',
    ]);
    expect(findProblems(everything, right)).toEqual([]);
  });

  test('does not complain about what the form does not ask for', () => {
    expect(findProblems(FREE, { ...blank, role: 'x'.repeat(5), utr: 'junk' }).map((p) => p.field)).toEqual([
      'name',
      'phone',
    ]);
  });

  test('the server stops at the first mistake and says which question it is', async () => {
    await save(everything);
    expect(await refusal(entry({ name: '', phone: '1' }))).toEqual({
      message: 'Please enter your name.',
      field: 'name',
    });
    expect(await refusal(entry({ role: 'Bowler', photo: JPEG }))).toEqual({
      message: 'Please pick an option for "Size".',
      field: 'answer:size',
    });
  });

  test('so do the checks only the server can do', async () => {
    await save(PAID);
    await submit(paid());
    expect(await refusal(paid({ utr: '222222222222' }))).toMatchObject({ field: 'phone' });
    expect(await refusal(paid({ name: 'Vikram' }))).toMatchObject({ field: 'utr' });
    expect(await refusal(paid({ photo: PNG }))).toMatchObject({ field: 'photo' });
    expect(await refusal(paid({ screenshot: PNG }))).toMatchObject({ field: 'screenshot' });
  });

  test('a problem with the whole form names no question', async () => {
    await organizer().mutation(api.registrationForms.setOpen, { tournamentId, isOpen: false });
    expect(await refusal(entry())).toMatch('Registration is closed');
  });
});

describe('public access', () => {
  test('the public form exposes no private data', async () => {
    await submit(entry());
    const view = await t.query(api.registrationForms.publicForm, { token });
    expect(view).toMatchObject({ tournamentName: 'Cup', isOpen: true, isFull: false });
    expect(JSON.stringify(view)).not.toMatch(/Asha|9876543210|token|Count/);
    expect(await t.query(api.registrationForms.publicForm, { token: 'wrong' })).toBeNull();
  });

  test('closed, expired and replaced links are refused', async () => {
    await save({ ...FREE, closesAt: Date.now() - 1000 });
    await expect(submit(entry())).rejects.toThrow('has closed');
    await save(FREE);
    await organizer().mutation(api.registrationForms.setOpen, { tournamentId, isOpen: false });
    await expect(submit(entry())).rejects.toThrow('Registration is closed');
    await organizer().mutation(api.registrationForms.regenerateToken, { tournamentId });
    await expect(submit(entry())).rejects.toThrow('no longer valid');
  });

  test('the page says it is full when too many sign-ups wait for review', async () => {
    const setPending = (pendingCount: number) =>
      t.run(async (ctx) => {
        const row = await ctx.db.query('registrationForms').first();
        await ctx.db.patch('registrationForms', row!._id, { pendingCount });
      });
    await setPending(1000);
    expect(await t.query(api.registrationForms.publicForm, { token })).toMatchObject({ isFull: true });
    await expect(submit(entry())).rejects.toThrow('All spots are taken');
    await setPending(999);
    expect(await t.query(api.registrationForms.publicForm, { token })).toMatchObject({ isFull: false });
    await submit(entry());
  });

  test('blocks repeats of one person but allows siblings on one phone', async () => {
    await submit(entry());
    await expect(submit(entry({ name: ' asha  RAO ', phone: '+91 9876543210' }))).rejects.toThrow('already registered');
    await submit(entry({ name: 'Vikram Rao' }));
    expect(await listed('pending')).toHaveLength(2);
  });

  test('refuses files that are not JPEG and slows down floods', async () => {
    await expect(submit(entry({ photo: PNG }))).rejects.toThrow("couldn't be read");
    for (let i = 0; i < 30; i++) await submit(entry({ name: `Player ${i}` }));
    await expect(submit(entry({ name: 'One more' }))).rejects.toThrow('Too many people');
  });
});

describe('with the auction', () => {
  test('removing a sold player refunds the team, so re-approval starts clean', async () => {
    await submit(entry());
    const [r] = await listed('pending');
    await organizer().mutation(api.registrations.approve, { registrationId: r._id });
    const teamId = await organizer().mutation(api.teams.create, { tournamentId, name: 'Lions' });
    const [player] = await players();
    await organizer().mutation(api.players.directAssign, { playerId: player._id, teamId, price: 700 });

    await organizer().mutation(api.players.remove, { playerId: player._id });
    const [team] = await organizer().query(api.teams.listByTournament, { tournamentId });
    expect(team).toMatchObject({ remainingBudget: 10000, playersWon: 0 });
  });

  test('the player list reaches as far as the player limit', async () => {
    await t.run(async (ctx) => {
      for (let i = 0; i < 510; i++) {
        await ctx.db.insert('players', {
          tournamentId,
          name: `Player ${i}`,
          isCaptain: false,
          status: 'available',
          sortOrder: i,
        });
      }
    });
    expect(await players()).toHaveLength(510);
    const summary = await organizer().query(api.exports.auctionSummary, { tournamentId });
    expect(summary.unsold).toHaveLength(510);
  });

  test('only approved people count toward going live and get drawn', async () => {
    await organizer().mutation(api.tournaments.update, { tournamentId, rosterSize: 1 });
    for (const name of ['Lions', 'Tigers']) await organizer().mutation(api.teams.create, { tournamentId, name });
    for (const name of ['One', 'Two', 'Three']) await submit(entry({ name }));
    await expect(organizer().mutation(api.tournaments.setLive, { tournamentId })).rejects.toThrow('Add players');
    const waiting = await listed('pending');
    for (const r of waiting.slice(0, 2))
      await organizer().mutation(api.registrations.approve, { registrationId: r._id });
    await organizer().mutation(api.tournaments.setLive, { tournamentId });
    const names = (await players()).map((p) => p.name).sort();
    expect(names).toEqual(['One', 'Two']);
  });

  test('one tap opens a new form, but never one that was closed', async () => {
    const cup = await organizer().mutation(api.tournaments.create, { name: 'Second Cup' });
    const makeOpen = () => organizer().mutation(api.registrationForms.create, { tournamentId: cup, open: true });
    const isOpen = async () => (await organizer().query(api.registrationForms.get, { tournamentId: cup }))!.isOpen;
    await expect(
      outsider().mutation(api.registrationForms.create, { tournamentId: cup, open: true }),
    ).rejects.toThrow();
    await makeOpen();
    expect(await isOpen()).toBe(true);
    await organizer().mutation(api.registrationForms.setOpen, { tournamentId: cup, isOpen: false });
    await makeOpen();
    expect(await isOpen()).toBe(false);
  });

  test('one tap does not open sign-ups for a finished tournament', async () => {
    const cup = await organizer().mutation(api.tournaments.create, { name: 'Second Cup' });
    await organizer().mutation(api.tournaments.complete, { tournamentId: cup });
    await organizer().mutation(api.registrationForms.create, { tournamentId: cup, open: true });
    const form = await organizer().query(api.registrationForms.get, { tournamentId: cup });
    expect(form!.isOpen).toBe(false);
  });

  test('a completed tournament stops taking sign-ups', async () => {
    await organizer().mutation(api.tournaments.complete, { tournamentId });
    await expect(submit(entry())).rejects.toThrow('Registration is closed');
    expect(await t.query(api.registrationForms.publicForm, { token })).toMatchObject({ isOpen: false });
  });
});

test('accepts numbers pasted from contacts, with hidden characters and long prefixes', () => {
  expect(normalizePhone('\u202a+91 98765 43210\u202c')).toBe('9876543210');
  expect(normalizePhone('0091 98765\u201343210')).toBe('9876543210');
  expect(normalizePhone('98765x43210')).toBeNull();
  expect(normalizeUtr('\u200e123456789012')).toBe('123456789012');
});
