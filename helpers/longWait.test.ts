import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createLongWait } from './longWait';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('createLongWait', () => {
  test('stays quiet through a short wait, and starts again for the next one', () => {
    const wait = createLongWait(500);
    const notify = vi.fn();
    const stop = wait.subscribe(notify);
    vi.advanceTimersByTime(400);
    stop();
    vi.advanceTimersByTime(1000);
    wait.subscribe(notify);
    vi.advanceTimersByTime(400);
    expect(notify).not.toHaveBeenCalled();
    expect(wait.isLong()).toBe(false);
  });

  test('speaks up once the wait is long', () => {
    const wait = createLongWait(500);
    const notify = vi.fn();
    wait.subscribe(notify);
    vi.advanceTimersByTime(500);
    expect(notify).toHaveBeenCalledOnce();
    expect(wait.isLong()).toBe(true);
  });

  test('counts waits that follow each other as one', () => {
    const wait = createLongWait(500);
    const stopFirst = wait.subscribe(() => {});
    vi.advanceTimersByTime(300);
    stopFirst();
    const second = vi.fn();
    const stopSecond = wait.subscribe(second);
    vi.advanceTimersByTime(200);
    expect(second).toHaveBeenCalledOnce();
    // The words are up, so a third wait keeps them up.
    stopSecond();
    wait.subscribe(() => {});
    vi.advanceTimersByTime(10);
    expect(wait.isLong()).toBe(true);
  });

  test('forgets a long wait once it is over', () => {
    const wait = createLongWait(500);
    const stop = wait.subscribe(() => {});
    vi.advanceTimersByTime(600);
    stop();
    vi.advanceTimersByTime(1);
    expect(wait.isLong()).toBe(false);
  });
});
