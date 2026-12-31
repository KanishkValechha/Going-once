/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { api, internal } from './_generated/api';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');
const workos = vi.fn<typeof fetch>();
let t: ReturnType<typeof convexTest>;

const admin = () => t.withIdentity({ tokenIdentifier: 'admin' });
/** Signed in to WorkOS as user_sam. The email in the token is one they don't own. */
const sam = () => t.withIdentity({ tokenIdentifier: 'sam', subject: 'user_sam', email: 'admin@example.com' });
const invite = (email: string) => admin().mutation(api.users.invite, { email, role: 'member' });
const people = () => t.run((ctx) => ctx.db.query('users').collect());

beforeEach(async () => {
  vi.stubEnv('WORKOS_API_KEY', 'sk_test');
  vi.stubGlobal('fetch', workos);
  workos.mockImplementation(async () => Response.json({ email: 'Sam@example.com', first_name: 'Sam' }));
  t = convexTest(schema, modules);
  await t.run((ctx) => ctx.db.insert('users', { tokenIdentifier: 'admin', email: 'admin@example.com', role: 'admin' }));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  workos.mockReset();
});

describe('syncUser', () => {
  test('links an invite by the email WorkOS has for the account', async () => {
    const invited = await invite('sam@example.com');
    expect(await sam().query(api.users.currentUser, {})).toBeNull();
    expect(await sam().action(api.users.syncUser, {})).toBe(invited);
    expect(await sam().query(api.users.currentUser, {})).toMatchObject({ _id: invited, role: 'member' });
    expect(workos.mock.calls[0][0]).toBe('https://api.workos.com/user_management/users/user_sam');
  });

  test('says no to someone who is not invited, and lets them in once they are', async () => {
    expect(await sam().action(api.users.syncUser, {})).toBeNull();
    expect(await sam().query(api.users.currentUser, {})).toBeNull();
    expect(await people()).toHaveLength(1);
    const invited = await invite('sam@example.com');
    expect(await sam().action(api.users.syncUser, {})).toBe(invited);
  });

  test('never hands over an invite that another account already uses', async () => {
    workos.mockImplementation(async () => Response.json({ email: 'admin@example.com' }));
    expect(await sam().action(api.users.syncUser, {})).toBeNull();
  });

  test('fails instead of saying no when WorkOS has no answer, and works on the next try', async () => {
    const invited = await invite('sam@example.com');
    workos.mockImplementationOnce(async () => new Response(null, { status: 503 }));
    await expect(sam().action(api.users.syncUser, {})).rejects.toThrow('503');
    expect(await sam().action(api.users.syncUser, {})).toBe(invited);
  });

  test('gives up on a WorkOS that never answers', async () => {
    const giveUp = new AbortController();
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(giveUp.signal);
    workos.mockImplementation(
      (_url, init) =>
        new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))),
    );
    const check = sam().action(api.users.syncUser, {});
    const failed = expect(check).rejects.toThrow('too slow');
    await vi.waitFor(() => expect(workos).toHaveBeenCalled());
    giveUp.abort(new Error('too slow'));
    await failed;
  });
});

describe('grantPreviewAdmin', () => {
  test('makes only the email set for previews an admin', async () => {
    vi.stubEnv('PREVIEW_ADMIN_EMAIL', 'Sam@example.com');
    await t.mutation(internal.users.grantPreviewAdmin, {});
    workos.mockImplementationOnce(async () => Response.json({ email: 'someone@example.com' }));
    expect(
      await t.withIdentity({ tokenIdentifier: 'else', subject: 'user_else' }).action(api.users.syncUser, {}),
    ).toBeNull();
    await sam().action(api.users.syncUser, {});
    expect(await sam().query(api.users.currentUser, {})).toMatchObject({ role: 'admin' });
  });

  test('changes nothing where that email is not set, as in production', async () => {
    await t.mutation(internal.users.grantPreviewAdmin, {});
    expect(await people()).toHaveLength(1);
  });
});
