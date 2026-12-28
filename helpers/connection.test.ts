import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createConnectionWatch, PATIENCE_MS } from './connection';

const up = { up: true, hasBeenUp: true, hasFailed: false, waiting: 0 };
const down = { ...up, up: false };
let watch: ReturnType<typeof createConnectionWatch>;
const said = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  said.mockReset();
  watch = createConnectionWatch();
  watch.subscribe(() => said(watch.current()));
  watch.update(up, true);
});
afterEach(() => void vi.useRealTimers());

test('says nothing about a blip', () => {
  watch.update(down, true);
  vi.advanceTimersByTime(PATIENCE_MS - 1);
  watch.update(up, true);
  vi.advanceTimersByTime(60_000);
  expect(said).not.toHaveBeenCalled();
});

test('says a long drop once, however often it tries again, and stops when it is back', () => {
  watch.update(down, true);
  for (let i = 0; i < 20; i++) {
    vi.advanceTimersByTime(1000);
    watch.update({ ...down, hasFailed: true, waiting: i }, true);
  }
  expect(said.mock.calls).toEqual([['lost']]);
  watch.update(up, true);
  expect(said.mock.calls).toEqual([['lost'], [null]]);
});

test('retrying does not push the notice back', () => {
  watch.update(down, true);
  vi.advanceTimersByTime(PATIENCE_MS - 1);
  watch.update({ ...down, hasFailed: true }, true);
  vi.advanceTimersByTime(1);
  expect(watch.current()).toBe('lost');
});

test('gives a first connection longer, unless it has already failed', () => {
  const first = { ...down, hasBeenUp: false };
  watch.update(first, true);
  vi.advanceTimersByTime(PATIENCE_MS);
  expect(watch.current()).toBeNull();
  watch.update({ ...first, hasFailed: true }, true);
  vi.advanceTimersByTime(PATIENCE_MS);
  expect(watch.current()).toBe('unreached');
});

test('a tab in the background waits until someone is looking', () => {
  watch.update(down, true);
  vi.advanceTimersByTime(1000);
  watch.update(down, false);
  vi.advanceTimersByTime(600_000);
  watch.update(down, true);
  vi.advanceTimersByTime(PATIENCE_MS - 1);
  expect(watch.current()).toBeNull();
  vi.advanceTimersByTime(1);
  expect(watch.current()).toBe('lost');
});

test('a change that gets no answer is slow, and steady tapping that does is not', () => {
  for (let i = 0; i < 10; i++) {
    watch.update({ ...up, waiting: 2 }, true);
    vi.advanceTimersByTime(PATIENCE_MS - 1000);
    watch.update({ ...up, waiting: 1 }, true);
  }
  expect(said).not.toHaveBeenCalled();
  vi.advanceTimersByTime(PATIENCE_MS);
  expect(watch.current()).toBe('slow');
  // Then the socket gives up too. The words change without a gap.
  watch.update({ ...down, waiting: 1 }, true);
  expect(said.mock.calls).toEqual([['slow'], ['lost']]);
});

test('reconnecting with changes still waiting starts the count again', () => {
  watch.update({ ...down, waiting: 3 }, true);
  vi.advanceTimersByTime(PATIENCE_MS);
  watch.update({ ...up, waiting: 3 }, true);
  expect(watch.current()).toBeNull();
  vi.advanceTimersByTime(PATIENCE_MS - 1);
  watch.update(up, true);
  vi.advanceTimersByTime(60_000);
  expect(said.mock.calls).toEqual([['lost'], [null]]);
});
