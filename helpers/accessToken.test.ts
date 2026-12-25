import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { askForToken } from './accessToken';

const noNetwork = () => Promise.reject(new TypeError('Failed to fetch'));

describe('askForToken', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', { location: { href: 'http://localhost/admin' } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('returns the token, or null when nobody is signed in', async () => {
    expect(await askForToken(async () => 'token')).toBe('token');
    expect(await askForToken(async () => undefined)).toBe(null);
  });

  it('asks again while there is no connection', async () => {
    vi.stubGlobal('fetch', vi.fn(noNetwork));
    const ask = vi.fn<() => Promise<string>>(noNetwork);
    const token = askForToken(ask);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(ask.mock.calls.length).toBeGreaterThan(20);
    ask.mockResolvedValue('token');
    await vi.advanceTimersByTimeAsync(2000);
    expect(await token).toBe('token');
  });

  it('asks again when only that one request was lost', async () => {
    vi.stubGlobal('fetch', async () => ({ type: 'basic' }));
    const token = askForToken(vi.fn().mockImplementationOnce(noNetwork).mockResolvedValue('token'));
    await vi.advanceTimersByTimeAsync(2000);
    expect(await token).toBe('token');
  });

  it('gives up when the session has ended', async () => {
    // Without `redirect: 'manual'` the browser follows the redirect and fails, just like no connection.
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) =>
      init.redirect === 'manual' ? { type: 'opaqueredirect' } : noNetwork(),
    );
    const ask = vi.fn(noNetwork);
    await expect(askForToken(ask)).rejects.toThrow('Failed to fetch');
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('gives up in the end when only this request never gets through', async () => {
    vi.stubGlobal('fetch', async () => ({ type: 'basic' }));
    const ask = vi.fn(noNetwork);
    const token = expect(askForToken(ask)).rejects.toThrow('Failed to fetch');
    await vi.advanceTimersByTimeAsync(20_000);
    await token;
    expect(ask).toHaveBeenCalledTimes(5);
  });

  it('gives up when the server refuses', async () => {
    const ask = vi.fn(() => Promise.reject(new Error('Failed to refresh session')));
    await expect(askForToken(ask)).rejects.toThrow('Failed to refresh session');
    expect(ask).toHaveBeenCalledTimes(1);
  });
});
