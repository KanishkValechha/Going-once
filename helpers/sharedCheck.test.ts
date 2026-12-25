import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createSharedCheck } from './sharedCheck';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('createSharedCheck', () => {
  test('gives everyone who asks at once the same answer, and asks again next time', async () => {
    const check = createSharedCheck<string>(1000);
    const run = vi.fn(async () => 'yes');
    expect(await Promise.all([check(run), check(run)])).toEqual(['yes', 'yes']);
    expect(run).toHaveBeenCalledTimes(1);
    await check(run);
    expect(run).toHaveBeenCalledTimes(2);
  });

  test('fails when no answer comes, and the next try does not join the stuck one', async () => {
    const check = createSharedCheck<string>(1000);
    const stuck = expect(check(() => new Promise(() => {}))).rejects.toThrow('No answer in time');
    await vi.advanceTimersByTimeAsync(1000);
    await stuck;
    expect(await check(async () => 'yes')).toBe('yes');
  });

  test('passes a failure on, and can try again', async () => {
    const check = createSharedCheck<string>(1000);
    await expect(check(() => Promise.reject(new Error('down')))).rejects.toThrow('down');
    expect(await check(async () => 'yes')).toBe('yes');
  });
});
