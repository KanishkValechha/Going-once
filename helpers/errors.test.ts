import { ConvexError } from 'convex/values';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { toast } from 'sonner';
import { attempt, errorMessage } from './errors';

const FALLBACK = 'Could not copy. Select the UPI ID and copy it instead.';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(toast, 'error').mockReturnValue(1);
});
afterEach(() => vi.restoreAllMocks());

test('shows what the server wrote for people', () => {
  expect(errorMessage(new ConvexError('That name is taken'), FALLBACK)).toBe('That name is taken');
  expect(console.error).not.toHaveBeenCalled();
});

test.each([
  ['a crash in the browser', new TypeError("Cannot read properties of undefined (reading 'writeText')")],
  ['a blocked clipboard', new DOMException('Write permission denied.', 'NotAllowedError')],
  ['a file that did not load', new Error('Failed to load chunk /_next/static/chunks/abc.js from module 1')],
  ['a hidden server error', new Error('[CONVEX M(teams:create)] [Request ID: abc] Server Error')],
  ['a ConvexError without text', new ConvexError({ field: 'phone' })],
  ['something that is not an error', { type: 'error' }],
])('keeps %s for the console', (_, error) => {
  expect(errorMessage(error, FALLBACK)).toBe(FALLBACK);
  expect(console.error).toHaveBeenCalledWith(error);
});

test('attempt says whether it worked, and shows the fallback when it did not', async () => {
  expect(await attempt(async () => 'done', FALLBACK)).toBe(true);
  expect(toast.error).not.toHaveBeenCalled();
  // No clipboard at all throws before there is a promise to reject.
  const clipboard = undefined as unknown as Clipboard;
  expect(await attempt(() => clipboard.writeText('x'), FALLBACK)).toBe(false);
  expect(vi.mocked(toast.error).mock.calls[0][0]).toBe(FALLBACK);
});
